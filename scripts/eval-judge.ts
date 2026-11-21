#!/usr/bin/env tsx
/**
 * scripts/eval-judge.ts — Phase 10
 *
 * Automated evaluation using Gemini with judge.md rubric.
 * Evaluates generated conversations for:
 *   - Tone & Realism (1-5)
 *   - 11-Stage Structural Integrity (1-5)
 *   - Believable Friction & Negotiation (1-5)
 *   - Fiverr Policy & Masking Compliance (1-5)
 *   - Absence of AI Clichés (1-5)
 *
 * Run: npx tsx scripts/eval-judge.ts
 */

import fs from "fs";
import path from "path";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";

const LLM_API_KEY = process.env.LLM_API_KEY;
if (!LLM_API_KEY) {
  console.error("✗ Missing LLM_API_KEY");
  process.exit(1);
}

const google = createGoogleGenerativeAI({ apiKey: LLM_API_KEY });
const JUDGE_PROMPT_PATH = path.join(process.cwd(), "prompts", "judge.md");

interface JudgeResult {
  tone_score: number;
  structure_score: number;
  friction_score: number;
  compliance_score: number;
  humanlike_score: number;
  overall_average: number;
  passed: boolean;
  notes: string;
}

export async function judgeConversation(conversationText: string): Promise<JudgeResult> {
  const judgeRubric = fs.readFileSync(JUDGE_PROMPT_PATH, "utf-8");

  const prompt = `${judgeRubric}

## Conversation to evaluate:
---
${conversationText}
---

Remember to output ONLY valid JSON adhering strictly to the rubric output format.`;

  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    temperature: 0.1,
    prompt,
  });

  const cleaned = text.trim().replace(/^```json?\n?/, "").replace(/\n?```$/, "");
  return JSON.parse(cleaned) as JudgeResult;
}

async function runEvaluation() {
  console.log("⚖️  Running automated evaluation judge on sample outputs...\n");
  
  // We test on clean text files or recent generations if available
  const samplePath = path.join(process.cwd(), "data", "clean-txt", "01.txt");
  if (!fs.existsSync(samplePath)) {
    console.log("No generated or clean sample found at data/clean-txt/01.txt. Run Phase 1 first.");
    return;
  }

  const sample = fs.readFileSync(samplePath, "utf-8");
  console.log("Evaluating sample conversation 01.txt...");
  const result = await judgeConversation(sample);
  
  console.log("\nResults:");
  console.log(`- Tone & Realism: ${result.tone_score}/5`);
  console.log(`- Structural Integrity: ${result.structure_score}/5`);
  console.log(`- Friction & Negotiation: ${result.friction_score}/5`);
  console.log(`- Fiverr Policy Compliance: ${result.compliance_score}/5`);
  console.log(`- Human-like Quality: ${result.humanlike_score}/5`);
  console.log(`\nOverall Average: ${result.overall_average}/5 (Passed: ${result.passed ? "YES" : "NO"})`);
  console.log(`Feedback Notes: ${result.notes}\n`);
}

if (process.argv[1]?.includes("eval-judge.ts")) {
  runEvaluation().catch(console.error);
}
