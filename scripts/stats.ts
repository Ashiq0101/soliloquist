#!/usr/bin/env tsx
/**
 * scripts/stats.ts — Phase 2, Step 4
 *
 * Computes style statistics from the cleaned conversations:
 *   - Average message length per role (buyer/seller)
 *   - Emoji rate per role
 *   - Question rate per role
 *   - Most common masked words
 *
 * Saves to data/stats.json — used later during evaluation (Phase 10).
 *
 * Run: npx tsx scripts/stats.ts
 */

import fs from "fs";
import path from "path";
import type { TaggedConversation } from "./tag";

const TAGGED_DIR = path.join(process.cwd(), "data", "tagged");
const STATS_PATH = path.join(process.cwd(), "data", "stats.json");

const EMOJI_RE = /\p{Emoji}/gu;
const QUESTION_RE = /\?/g;
const MASKED_WORD_RE = /\b\w+-\w+\b/g; // hyphenated tokens like p-ayment

interface RoleStats {
  totalMessages: number;
  avgLength: number;
  emojiRate: number;      // emojis per message
  questionRate: number;   // questions per message
}

interface Stats {
  computed_at: string;
  buyer: RoleStats;
  seller: RoleStats;
  common_masked_words: string[];
}

const buyerLengths: number[] = [];
const sellerLengths: number[] = [];
const buyerEmojis: number[] = [];
const sellerEmojis: number[] = [];
const buyerQuestions: number[] = [];
const sellerQuestions: number[] = [];
const maskedWords: Record<string, number> = {};

const files = fs.readdirSync(TAGGED_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

for (const file of files) {
  const { messages }: TaggedConversation = JSON.parse(
    fs.readFileSync(path.join(TAGGED_DIR, file), "utf8")
  );

  for (const msg of messages) {
    const isBuyer = msg.role === "Buyer";
    const len = msg.content.length;
    const emojis = (msg.content.match(EMOJI_RE) ?? []).length;
    const questions = (msg.content.match(QUESTION_RE) ?? []).length;
    const masked = msg.content.match(MASKED_WORD_RE) ?? [];

    if (isBuyer) {
      buyerLengths.push(len);
      buyerEmojis.push(emojis);
      buyerQuestions.push(questions);
    } else {
      sellerLengths.push(len);
      sellerEmojis.push(emojis);
      sellerQuestions.push(questions);
    }

    for (const w of masked) {
      maskedWords[w.toLowerCase()] = (maskedWords[w.toLowerCase()] ?? 0) + 1;
    }
  }
}

function avg(arr: number[]): number {
  if (!arr.length) return 0;
  return Math.round(arr.reduce((s, x) => s + x, 0) / arr.length);
}

const stats: Stats = {
  computed_at: new Date().toISOString(),
  buyer: {
    totalMessages: buyerLengths.length,
    avgLength: avg(buyerLengths),
    emojiRate: avg(buyerEmojis),
    questionRate: avg(buyerQuestions),
  },
  seller: {
    totalMessages: sellerLengths.length,
    avgLength: avg(sellerLengths),
    emojiRate: avg(sellerEmojis),
    questionRate: avg(sellerQuestions),
  },
  common_masked_words: Object.entries(maskedWords)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([w]) => w),
};

fs.writeFileSync(STATS_PATH, JSON.stringify(stats, null, 2), "utf8");

console.log("✅ Style stats saved to data/stats.json");
console.log(`   Buyer: ${stats.buyer.totalMessages} messages, avg ${stats.buyer.avgLength} chars`);
console.log(`   Seller: ${stats.seller.totalMessages} messages, avg ${stats.seller.avgLength} chars`);
console.log(`   Top masked words: ${stats.common_masked_words.slice(0, 5).join(", ")}`);
console.log("\n   Next: run  npx tsx scripts/ingest.ts  to load data into Supabase.");
