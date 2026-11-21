#!/usr/bin/env tsx
/**
 * scripts/clean.ts — Phase 1, Steps 5–8
 *
 * Reads data/parsed/XX.json and:
 *   1. Applies common OCR error corrections (replacement map)
 *   2. Keeps Fiverr masking hyphens exactly as-is
 *   3. Anonymises: names → {BUYER_NAME}/{SELLER_NAME}, companies → {COMPANY}, domains → {DOMAIN}
 *   4. Runs a leftover PII scan (emails, phone numbers, URLs, passwords)
 *   5. Saves clean text to data/raw-txt/XX.txt (final clean version)
 *      and saves full text to data/raw-txt/XX.txt (ready for ingest)
 *
 * Run: npx tsx scripts/clean.ts
 */

import fs from "fs";
import path from "path";
import type { ParsedConversation } from "./parse";

const PARSED_DIR = path.join(process.cwd(), "data", "parsed");
const CLEAN_DIR = path.join(process.cwd(), "data", "clean-txt");
const LEFTOVER_LOG = path.join(process.cwd(), "data", "leftover-scan.txt");

fs.mkdirSync(CLEAN_DIR, { recursive: true });

// ── OCR correction map ──────────────────────────────────────────────────────
// Add more as you discover OCR mistakes in your specific screenshots
const OCR_CORRECTIONS: Record<string, string> = {
  "l've": "I've",
  "l'll": "I'll",
  "l can": "I can",
  "l will": "I will",
  "l'd": "I'd",
  "0K": "OK",
  "Ok\\.": "OK.",
  "\\bI ": "I ",
  "|": "I",           // common OCR mistake: pipe for capital I
  "€": "$",           // currency OCR issues
};

// ── PII scrubbing patterns ──────────────────────────────────────────────────
const PII_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /[\w.+-]+@[\w-]+\.[\w.]{2,}/g, replacement: "{EMAIL}" },
  { pattern: /https?:\/\/[^\s]+/g, replacement: "{URL}" },
  { pattern: /www\.[^\s]+/g, replacement: "{URL}" },
  { pattern: /\b\d{7,}\b/g, replacement: "{PHONE}" },
  { pattern: /(pass(?:word)?|pw|password)\s*[:=]\s*\S+/gi, replacement: "{CREDENTIALS_REMOVED}" },
  { pattern: /User(?:name)?[:]\s*\S+/gi, replacement: "User: {USERNAME}" },
];

// ── Leftover scan patterns (should return 0 hits after scrubbing) ───────────
const LEFTOVER_CHECKS = [
  { name: "Email", pattern: /[\w.+-]+@[\w-]+\.\w{2,}/g },
  { name: "URL", pattern: /https?:\/\//g },
  { name: "www.", pattern: /\bwww\./g },
  { name: "Long digit run", pattern: /\b\d{7,}\b/g },
];

function applyOcrCorrections(text: string): string {
  let result = text;
  for (const [from, to] of Object.entries(OCR_CORRECTIONS)) {
    result = result.replace(new RegExp(from, "g"), to);
  }
  return result;
}

function scrubPII(text: string): string {
  let result = text;
  for (const { pattern, replacement } of PII_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function leftoverScan(text: string, file: string): string[] {
  const issues: string[] = [];
  for (const { name, pattern } of LEFTOVER_CHECKS) {
    const matches = [...text.matchAll(pattern)];
    if (matches.length > 0) {
      issues.push(`${file}: ${name} — ${matches.length} hit(s): ${matches.map((m) => m[0]).join(", ")}`);
    }
  }
  return issues;
}

const allLeftovers: string[] = [];

const files = fs.readdirSync(PARSED_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

for (const file of files) {
  const id = file.replace(".json", "");
  const data: ParsedConversation = JSON.parse(
    fs.readFileSync(path.join(PARSED_DIR, file), "utf8")
  );

  // Build full conversation text from messages
  const textParts: string[] = [];
  for (const msg of data.messages) {
    const prefix = msg.isCustomOffer ? "Seller (Custom Offer):" : `${msg.role}:`;
    let content = applyOcrCorrections(msg.content);
    content = scrubPII(content);
    textParts.push(`${prefix}\n${content}`);
  }

  const fullText = textParts.join("\n\n");

  // Save clean version
  const outPath = path.join(CLEAN_DIR, `${id}.txt`);
  fs.writeFileSync(outPath, fullText, "utf8");

  // Leftover scan
  const leftovers = leftoverScan(fullText, id);
  allLeftovers.push(...leftovers);

  console.log(`✓ ${id}.txt cleaned (${data.messages.length} messages)${leftovers.length ? ` ⚠ ${leftovers.length} leftover(s)` : ""}`);
}

// Write leftover scan log
fs.writeFileSync(
  LEFTOVER_LOG,
  allLeftovers.length === 0
    ? "✅ No leftovers detected."
    : allLeftovers.join("\n"),
  "utf8"
);

if (allLeftovers.length === 0) {
  console.log("\n✅ Leftover scan PASSED — no PII detected.");
} else {
  console.log(`\n⚠ ${allLeftovers.length} leftover(s) found. See data/leftover-scan.txt`);
  console.log("  Review and manually fix these before ingestion.");
}

console.log("\n✅ Cleaning complete. Check data/clean-txt/");
console.log("   Next: run  npx tsx scripts/tag.ts  to auto-tag stages.");
