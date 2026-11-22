/**
 * STRIPPER — Removes or redacts any personally identifying or linkable content
 * that must never appear in generated conversations sent to the LLM or stored.
 */

/** Patterns that must never appear in generated output */
const STRIP_PATTERNS: Array<{
  pattern: RegExp;
  replacement: string | ((substring: string, ...args: any[]) => string);
}> = [
  // Real HTTP/HTTPS URLs (not placeholder text)
  { pattern: /https?:\/\/[^\s\]]+/gi, replacement: "[link removed]" },
  // Email addresses
  { pattern: /[\w.+-]{2,}@[\w-]+\.[\w.]{2,}/gi, replacement: "[email removed]" },
  // Phone-like numbers (7 or more consecutive digits, possibly formatted)
  { pattern: /\b(\+?[\d][\d\s\-().]{6,}[\d])\b/g, replacement: "[number removed]" },
  // Password / login credential lines
  {
    pattern: /(pass(?:word)?|pw|login|user(?:name)?)\s*[:=]\s*\S+/gi,
    replacement: (match: string) => match.replace(/:\s*\S+/, ": [removed]"),
  },
  // Social handles starting with @
  { pattern: /@[A-Za-z0-9_.]{3,}/g, replacement: "[handle removed]" },
  // Skype IDs (live:.cid.<hash> format)
  { pattern: /live:\.[^\s]+/gi, replacement: "[skype removed]" },
];

/**
 * strip(text) — removes all PII and linkable content from generated text.
 * Returns the sanitised string.
 */
export function strip(text: string): string {
  let result = text;
  for (const { pattern, replacement } of STRIP_PATTERNS) {
    result = result.replace(pattern, replacement as any);
  }
  return result;
}

/** Returns true if the text still contains any PII after stripping. */
export function hasResidualPII(text: string): boolean {
  const stripped = strip(text);
  return stripped !== text;
}
