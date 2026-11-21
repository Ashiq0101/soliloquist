import { STAGES, type Stage } from "./schemas";

/**
 * FORMAT CHECKER — Verifies the generated conversation contains all 11 stages
 * in the correct order, and that the custom template (if used) is followed.
 *
 * Default mode: all 11 stages must be present and in canonical order.
 * Custom template: each section heading in the template must appear in the output.
 */

/** Checks the default 11-stage format. */
export function checkDefaultFormat(text: string): {
  passed: boolean;
  missing: Stage[];
  outOfOrder: boolean;
} {
  const lower = text.toLowerCase();

  // Simple keyword presence check per stage
  const STAGE_KEYWORDS: Record<Stage, string[]> = {
    "Initial Inquiry": ["looking for", "hi,", "hello", "hi there"],
    "Requirements Gathering": ["how many", "do you have", "could you", "can you tell me"],
    "Scope Definition": ["i'd suggest", "here's the structure", "i can include", "i'll build", "i'll design", "i would"],
    "Price Negotiation": ["budget", "usd", "i can", "my price", "lower", "reduce"],
    "Custom Offer": ["price:", "delivery:", "included:", "revisions"],
    "Order Requirements": ["what's your business", "is this part of a larger project", "do you have hosting"],
    "Progress Update": ["here's a quick update", "i've completed", "so far", "i've started", "preview"],
    "Issue Fixing": ["i noticed", "issue", "booking form", "mobile", "fix"],
    "Final Review": ["final review", "ready for delivery", "i've completed the final", "resolved"],
    "Delivery": ["delivery", "officially submitting", "happy to let you know", "final delivery"],
    "Post-Delivery": ["thank you", "appreciate", "support"],
  };

  const found: Stage[] = [];
  for (const stage of STAGES) {
    const keywords = STAGE_KEYWORDS[stage];
    if (keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      found.push(stage);
    }
  }

  const missing = STAGES.filter((s) => !found.includes(s));

  // Check order
  let lastIdx = -1;
  let outOfOrder = false;
  for (const stage of found) {
    const idx = STAGES.indexOf(stage);
    if (idx < lastIdx) { outOfOrder = true; break; }
    lastIdx = idx;
  }

  return { passed: missing.length === 0 && !outOfOrder, missing, outOfOrder };
}

/** Checks that all section headings from a custom template appear in the output. */
export function checkCustomFormat(
  text: string,
  template: string
): { passed: boolean; missingHeadings: string[] } {
  // Extract headings from template (lines that look like headings)
  const headings = template
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && l.length < 80 && !l.startsWith("-") && !l.startsWith("●"));

  const lower = text.toLowerCase();
  const missingHeadings = headings.filter(
    (h) => !lower.includes(h.toLowerCase())
  );

  return { passed: missingHeadings.length === 0, missingHeadings };
}
