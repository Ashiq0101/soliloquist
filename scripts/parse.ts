#!/usr/bin/env tsx
/**
 * scripts/parse.ts — Phase 1, Step 3 & 4
 *
 * Reads each data/raw-txt/XX.txt file (from OCR) and:
 *   1. Parses messages by detecting sender lines (Buyer/Seller + date/time)
 *   2. Identifies Custom Offer blocks (price/delivery/included)
 *   3. Removes Fiverr UI noise ("Type a message", "View order", etc.)
 *   4. Saves structured JSON to data/parsed/XX.json
 *
 * Run: npx tsx scripts/parse.ts
 */

import fs from "fs";
import path from "path";

const RAW_DIR = path.join(process.cwd(), "data", "raw-txt");
const PARSED_DIR = path.join(process.cwd(), "data", "parsed");

fs.mkdirSync(PARSED_DIR, { recursive: true });

// Lines to remove (Fiverr UI noise)
const NOISE_PATTERNS = [
  /^Type a message/i,
  /^Share draft/i,
  /^Create an offer/i,
  /^View order/i,
  /^Mark as delivered/i,
  /^Order requirements/i,
  /^Start order/i,
  /^Resolution Center/i,
  /^Order #\d+/i,
  /^Status:/i,
  /^Due on/i,
  /^Delivered/i,
  /^\d{1,2}:\d{2}\s*(AM|PM)$/i,
  /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}(,\s*\d{4})?$/i,
  /^Seen$/i,
  /^Sending\.\.\.$/i,
];

// Sender line patterns: "Buyer", "Seller", "Name (optional date)"
const SENDER_LINE = /^(Buyer|Seller)(\s*\(Custom Offer\))?[:：]?\s*$/i;
const CUSTOM_OFFER_LINE = /^Seller\s*[\(\[]?\s*custom\s*offer\s*[\)\]]?[:：]?\s*$/i;

export interface ParsedMessage {
  role: "Buyer" | "Seller";
  isCustomOffer: boolean;
  content: string;
}

export interface ParsedConversation {
  id: string;
  messages: ParsedMessage[];
  rawLineCount: number;
}

function isNoise(line: string): boolean {
  return NOISE_PATTERNS.some((p) => p.test(line.trim()));
}

function parseConversation(text: string, id: string): ParsedConversation {
  const lines = text.split("\n");
  const messages: ParsedMessage[] = [];
  let currentRole: "Buyer" | "Seller" | null = null;
  let isCustomOffer = false;
  let buffer: string[] = [];

  function flushBuffer() {
    if (currentRole && buffer.length > 0) {
      const content = buffer
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !isNoise(l))
        .join("\n")
        .trim();
      if (content) {
        messages.push({ role: currentRole, isCustomOffer, content });
      }
    }
    buffer = [];
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (CUSTOM_OFFER_LINE.test(line)) {
      flushBuffer();
      currentRole = "Seller";
      isCustomOffer = true;
      continue;
    }

    if (SENDER_LINE.test(line)) {
      flushBuffer();
      currentRole = line.toLowerCase().startsWith("buyer") ? "Buyer" : "Seller";
      isCustomOffer = false;
      continue;
    }

    if (currentRole !== null) {
      buffer.push(line);
    }
  }

  flushBuffer();

  return { id, messages, rawLineCount: lines.length };
}

// Process all 25 files
const files = fs.readdirSync(RAW_DIR)
  .filter((f) => f.endsWith(".txt"))
  .sort();

for (const file of files) {
  const id = file.replace(".txt", "");
  const text = fs.readFileSync(path.join(RAW_DIR, file), "utf8");
  const parsed = parseConversation(text, id);

  const outPath = path.join(PARSED_DIR, `${id}.json`);
  fs.writeFileSync(outPath, JSON.stringify(parsed, null, 2), "utf8");

  console.log(
    `✓ ${file}: ${parsed.messages.length} messages (${parsed.rawLineCount} raw lines)`
  );
}

console.log("\n✅ Parsing complete. Check data/parsed/ for results.");
console.log("   Next: run  npx tsx scripts/clean.ts  to scrub PII and fix OCR errors.");
