// Node runtime — required for cookies() auth. maxDuration covers streaming.
export const maxDuration = 60;

import { createSupabaseServer } from "@/lib/db";
import { checkRateLimit } from "@/lib/ratelimit";
import { GenerationRequestSchema } from "@/lib/schemas";
import { detectIntent } from "@/lib/intent";
import { retrieveExamples } from "@/lib/retriever";
import { sampleBrief } from "@/lib/axes";
import { buildFullPrompt, buildFactsBlock } from "@/lib/prompt";
import { generateConversation, streamConversation } from "@/lib/llm";
import { mask } from "@/lib/mask";
import { strip } from "@/lib/strip";
import { checkDefaultFormat, checkCustomFormat } from "@/lib/format-check";
import { checkConsistency } from "@/lib/consistency";
import { runGuard, shingles } from "@/lib/guard";
import { embedText } from "@/lib/embeddings";
import { streamText } from "ai";

const MAX_ATTEMPTS = 3;

export async function POST(req: Request) {
  // ── 1. Auth ────────────────────────────────────────────────────────────────
  const supabase = await createSupabaseServer();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Rate limit ──────────────────────────────────────────────────────────
  const { success, remaining, retryAfter } = await checkRateLimit(user.id);
  if (!success) {
    return Response.json(
      { error: `Rate limit exceeded. Try again in ${retryAfter}s.` },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  // ── 3. Validate request body ───────────────────────────────────────────────
  let body: unknown;
  try { body = await req.json(); } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = GenerationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }

  const request = parsed.data;

  // ── 4. Intent detection ────────────────────────────────────────────────────
  const hasExistingConversation = request.messages.some((m) => m.role === "assistant");
  const intent = detectIntent(
    request.messages.at(-1)?.content ?? "",
    hasExistingConversation
  );

  // ── 5. Missing required fields check ──────────────────────────────────────
  if (intent === "new" && (!request.topic || !request.finalPrice || !request.days)) {
    const missing: string[] = [];
    if (!request.topic) missing.push("topic");
    if (!request.finalPrice) missing.push("final price");
    if (!request.days) missing.push("delivery timeline in days");
    return Response.json({
      type: "clarification",
      question: `To generate a conversation I need: ${missing.join(", ")}. Could you provide ${missing.length === 1 ? "it" : "them"}?`,
    });
  }

  // ── 6. Sample variety axes for blank optional fields ──────────────────────
  const seed = Date.now();
  const sampled = sampleBrief(seed);
  const topic = request.topic ?? sampled.topic;
  const buyerType = request.extras?.buyerType ?? sampled.buyerType;
  const finalPrice = request.finalPrice ?? 100;
  const buyerBudget = request.buyerBudget ?? Math.round(finalPrice * 0.7);
  const days = request.days ?? 5;

  // ── 7. Build corpus shingles for guard check ───────────────────────────────
  // Load from Supabase full_text of all 25 conversations
  const { data: corpusRows } = await supabase
    .from("conversations")
    .select("full_text");

  const corpusShingles = new Set<string>();
  for (const row of corpusRows ?? []) {
    for (const sg of shingles(row.full_text)) {
      corpusShingles.add(sg);
    }
  }

  // ── 8. Get previous example IDs for rotation ───────────────────────────────
  const { data: lastGen } = await supabase
    .from("generations")
    .select("example_ids")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  const excludeIds: string[] = lastGen?.example_ids ?? [];

  // ── 9. Retrieve examples (skip for edits) ─────────────────────────────────
  let examples: Awaited<ReturnType<typeof retrieveExamples>> = [];
  if (intent === "new") {
    try {
      examples = await retrieveExamples(topic, excludeIds);
    } catch {
      // Non-fatal: generation continues without examples
    }
  }

  // ── 10. Build facts block ──────────────────────────────────────────────────
  const facts = {
    topic,
    buyerBudget,
    finalPrice,
    deliveryDays: days,
    deliverables: [],
  };

  // ── 11. Generation loop (up to MAX_ATTEMPTS) ───────────────────────────────
  let finalText = "";
  const rejectReasons: string[] = [];

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const attemptSeed = seed + attempt;

    // Build prompt
    const prompt = intent === "edit"
      ? buildEditPrompt(request.messages, request.messages.at(-1)?.content ?? "")
      : buildFullPrompt({
          request: { ...request, topic, extras: { ...request.extras, buyerType } },
          facts,
          examples: attempt > 0 ? [] : examples, // Different (no) examples on retry
          format: request.format,
          seed: attemptSeed,
        });

    // Generate full text (non-streaming) for guard evaluation
    let generatedText: string;
    try {
      generatedText = await generateConversation(prompt);
    } catch (err) {
      return Response.json({ error: "Generation failed. Please try again." }, { status: 503 });
    }

    // Apply masker and stripper
    const rng = seededRng(attemptSeed);
    generatedText = mask(generatedText, rng);
    generatedText = strip(generatedText);

    // Format check
    const formatCheck =
      request.format === "default"
        ? checkDefaultFormat(generatedText)
        : checkCustomFormat(generatedText, request.format);

    if (!formatCheck.passed) {
      rejectReasons.push(`Format check failed (attempt ${attempt + 1})`);
      continue;
    }

    // Consistency check
    const consistencyCheck = checkConsistency(generatedText, {
      finalPrice,
      deliveryDays: days,
    });
    if (!consistencyCheck.passed) {
      rejectReasons.push(`Consistency: ${consistencyCheck.issues.join("; ")}`);
      continue;
    }

    // Uniqueness guard
    const guardResult = await runGuard(generatedText, corpusShingles);
    if (!guardResult.passed) {
      rejectReasons.push(`Guard: ${guardResult.reason}`);
      continue;
    }

    // All checks passed
    finalText = generatedText;
    break;
  }

  if (!finalText) {
    return Response.json(
      { error: "Could not generate a unique conversation after 3 attempts. Please try again.", reasons: rejectReasons },
      { status: 422 }
    );
  }

  // ── 12. Save to history ────────────────────────────────────────────────────
  const outputEmbedding = await embedText(finalText);
  await supabase.from("generations").insert({
    user_id: user.id,
    params: { topic, buyerBudget, finalPrice, days, format: request.format, extras: request.extras },
    output: finalText,
    example_ids: examples.map((e) => e.conversation_id),
    attempts: rejectReasons.length + 1,
    reject_reasons: rejectReasons,
    embedding: outputEmbedding,
  });

  // ── 13. Stream the accepted text back to the browser ──────────────────────
  // We re-stream the already-generated text as a fake stream for smooth UX
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const words = finalText.split(" ");
      for (const word of words) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: word + " " })}\n\n`));
        await new Promise((r) => setTimeout(r, 15));
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildEditPrompt(messages: Array<{ role: string; content: string }>, instruction: string): string {
  const conversation = messages
    .filter((m) => m.role === "assistant")
    .map((m) => m.content)
    .at(-1) ?? "";

  return `You are editing a Fiverr buyer-seller conversation.

The current conversation:
---
${conversation}
---

User instruction: ${instruction}

Apply the instruction to the conversation above. Keep all other content unchanged. Return the full updated conversation.`;
}

function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0; s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
