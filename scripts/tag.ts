#!/usr/bin/env tsx
/**
 * scripts/tag.ts — Phase 2, Step 2
 *
 * Uses Gemini to auto-tag each message/block with one of the 11 stages.
 * Saves tagged output to data/tagged/XX.json.
 * You must review and correct these tags by hand before ingestion.
 *
 * Run: npx tsx scripts/tag.ts
 */

import fs from "fs";
import path from "path";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";
import type { ParsedConversation, ParsedMessage } from "./parse";
import { STAGES, type Stage } from "../lib/schemas";

const CLEAN_DIR = path.join(process.cwd(), "data", "clean-txt");
const PARSED_DIR = path.join(process.cwd(), "data", "parsed");
const TAGGED_DIR = path.join(process.cwd(), "data", "tagged");

fs.mkdirSync(TAGGED_DIR, { recursive: true });

const google = createGoogleGenerativeAI({ apiKey: process.env.LLM_API_KEY });

async function tagConversation(parsed: ParsedConversation): Promise<Stage[]> {
  const messageTexts = parsed.messages
    .map((m, i) => `[${i}] ${m.role}: ${m.content.slice(0, 200)}`)
    .join("\n");

  const prompt = `You are labelling segments of a Fiverr buyer-seller conversation with one of these 11 stage names:
${STAGES.join(", ")}

Conversation (messages indexed 0 to ${parsed.messages.length - 1}):
${messageTexts}

For each message index from 0 to ${parsed.messages.length - 1}, output EXACTLY one stage name from the list.
Respond ONLY with a JSON array of ${parsed.messages.length} stage names, like:
["Initial Inquiry", "Initial Inquiry", "Requirements Gathering", ...]

No explanations. Only valid stage names from the list above.`;

  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    temperature: 0.1,
    prompt,
  });

  try {
    const cleaned = text.trim().replace(/^```json?\n?/, "").replace(/\n?```$/, "");
    const tags: string[] = JSON.parse(cleaned);
    return tags.map((t) =>
      STAGES.includes(t as Stage) ? (t as Stage) : "Initial Inquiry"
    );
  } catch {
    // Fallback: assign stages sequentially
    return parsed.messages.map((_, i) => {
      const idx = Math.min(i, STAGES.length - 1);
      return STAGES[idx];
    });
  }
}

export interface TaggedMessage extends ParsedMessage {
  stage: Stage;
  index: number;
}

export interface TaggedConversation {
  id: string;
  messages: TaggedMessage[];
}

const files = fs.readdirSync(PARSED_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

for (const file of files) {
  const id = file.replace(".json", "");
  const parsed: ParsedConversation = JSON.parse(
    fs.readFileSync(path.join(PARSED_DIR, file), "utf8")
  );

  console.log(`🏷 Tagging ${id}...`);

  let tags: Stage[];
  try {
    tags = await tagConversation(parsed);
  } catch (err) {
    console.error(`  ✗ Tagging failed for ${id}:`, err);
    continue;
  }

  const taggedMessages: TaggedMessage[] = parsed.messages.map((msg, i) => ({
    ...msg,
    stage: tags[i] ?? "Initial Inquiry",
    index: i,
  }));

  const output: TaggedConversation = { id, messages: taggedMessages };
  fs.writeFileSync(
    path.join(TAGGED_DIR, `${id}.json`),
    JSON.stringify(output, null, 2),
    "utf8"
  );

  // Rate limit: Gemini free tier
  await new Promise((r) => setTimeout(r, 1500));

  console.log(`  ✓ Tagged ${taggedMessages.length} messages`);
}

console.log("\n✅ Tagging complete.");
console.log("   ⚠ IMPORTANT: Review all files in data/tagged/ and correct wrong stage labels.");
console.log("   Next: run  npx tsx scripts/stats.ts  to compute style stats.");
