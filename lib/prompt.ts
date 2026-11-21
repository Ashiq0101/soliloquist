import fs from "fs";
import path from "path";
import type { GenerationRequest, FactsBlock } from "./schemas";

/**
 * PROMPT BUILDER — Assembles the full prompt sent to Gemini.
 *
 * Sections:
 *  1. System prompt template (from prompts/system.md)
 *  2. Facts block: pinned numbers that must stay consistent
 *  3. Retrieved style examples (style only — not to be copied)
 *  4. User request fields
 */

/** Load the system prompt template from disk (cached after first read). */
let _systemPrompt: string | null = null;
function getSystemPrompt(): string {
  if (!_systemPrompt) {
    _systemPrompt = fs.readFileSync(
      path.join(process.cwd(), "prompts", "system.md"),
      "utf-8"
    );
  }
  return _systemPrompt;
}

/** Build the {{facts}} block injected into the prompt. */
export function buildFactsBlock(facts: FactsBlock): string {
  return [
    "## PINNED FACTS (must remain consistent throughout the entire conversation)",
    `- Topic: ${facts.topic}`,
    `- Buyer's initial budget: $${facts.buyerBudget} USD`,
    `- Agreed final price: $${facts.finalPrice} USD`,
    `- Delivery timeline: ${facts.deliveryDays} days`,
    facts.deliverables.length
      ? `- Core deliverables: ${facts.deliverables.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Format retrieved examples into a style-only context block. */
export function buildExamplesBlock(
  examples: Array<{ conversation_id: string; full_text?: string; stage_chunks: Array<{ stage: string; content: string }> }>
): string {
  if (examples.length === 0) return "";

  const parts: string[] = ["## STYLE EXAMPLES (learn tone and flow — never copy)"];

  for (let i = 0; i < examples.length; i++) {
    const ex = examples[i];
    parts.push(`\n### Example ${i + 1}`);
    if (i === 0 && ex.full_text) {
      // First example: show the full conversation for pacing/flow
      parts.push(ex.full_text.slice(0, 3000)); // Token budget cap
    } else {
      // Others: show only relevant stage excerpts
      for (const chunk of ex.stage_chunks.slice(0, 3)) {
        parts.push(`[${chunk.stage}]\n${chunk.content.slice(0, 500)}`);
      }
    }
  }

  return parts.join("\n");
}

/** Build the user request section. */
export function buildUserPrompt(request: GenerationRequest, seed: number): string {
  const lines: string[] = ["## GENERATION REQUEST"];

  if (request.topic) lines.push(`Topic: ${request.topic}`);
  if (request.buyerBudget) lines.push(`Buyer's initial budget: $${request.buyerBudget} USD`);
  if (request.finalPrice) lines.push(`Agreed final price: $${request.finalPrice} USD`);
  if (request.days) lines.push(`Delivery: ${request.days} days`);
  if (request.extras?.buyerType) lines.push(`Buyer type: ${request.extras.buyerType}`);
  if (request.extras?.buyerPersonality) lines.push(`Buyer personality: ${request.extras.buyerPersonality}`);
  if (request.extras?.sellerStyle) lines.push(`Seller style: ${request.extras.sellerStyle}`);
  if (request.extras?.length) lines.push(`Conversation length: ${request.extras.length}`);
  if (request.extras?.extraNotes) lines.push(`Additional notes: ${request.extras.extraNotes}`);

  lines.push(`\nSeed: ${seed} (for reproducibility)`);
  lines.push(
    "\nGenerate a complete, authentic Fiverr buyer-seller conversation following all 11 stages. The conversation must be entirely new — no sentence from the style examples may be reused."
  );

  return lines.join("\n");
}

/** Assemble the full prompt to send to Gemini. */
export function buildFullPrompt(options: {
  request: GenerationRequest;
  facts: FactsBlock;
  examples: Array<{ conversation_id: string; full_text?: string; stage_chunks: Array<{ stage: string; content: string }> }>;
  format: string;
  seed: number;
}): string {
  const { request, facts, examples, format, seed } = options;

  let prompt = getSystemPrompt();

  // Inject facts block
  prompt = prompt.replace("{{facts}}", buildFactsBlock(facts));

  // Inject examples
  prompt = prompt.replace("{{retrieved_examples}}", buildExamplesBlock(examples));

  // Inject user request
  let userSection = buildUserPrompt(request, seed);
  if (format !== "default") {
    userSection += `\n\n## OUTPUT FORMAT (follow strictly)\n${format.slice(0, 2000)}`;
  }
  prompt = prompt.replace("{{user_prompt}}", userSection);

  return prompt;
}
