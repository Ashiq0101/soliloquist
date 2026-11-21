import { describe, it, expect } from "vitest";
import { mask, MASK_DICT } from "../lib/mask";
import { strip } from "../lib/strip";
import { shingles, hasNgramOverlap } from "../lib/guard";
import { checkDefaultFormat } from "../lib/format-check";
import { checkConsistency } from "../lib/consistency";
import { detectIntent } from "../lib/intent";

// --- Deterministic RNG for tests ---
function deterministicRng(): () => number {
  let seed = 42;
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

// ════════════════════════════════════════════════════════════
// MASKER TESTS
// ════════════════════════════════════════════════════════════
describe("lib/mask.ts", () => {
  it("masks 'payment' into a hyphenated variant", () => {
    const result = mask("Please send payment via transfer.", deterministicRng());
    expect(result).toMatch(/p[a-]+-?[a-]?yment|pa-yment|p-ayment/i);
    expect(result).not.toContain("payment");
  });

  it("preserves capitalisation when masking", () => {
    const result = mask("Payment is due today.", deterministicRng());
    // Capital P must be preserved in first letter of masked variant
    expect(result.charAt(0)).toEqual(result.charAt(0).toUpperCase());
  });

  it("does not double-mask already-masked words", () => {
    const alreadyMasked = "Send p-ayment now.";
    const result = mask(alreadyMasked, deterministicRng());
    expect(result).toBe(alreadyMasked);
  });

  it("masks 'email' correctly", () => {
    const result = mask("Send me an email please.", deterministicRng());
    expect(result).toMatch(/em?-?ail/i);
  });

  it("removes URLs from text", () => {
    const result = mask("Visit https://example.com for details.", deterministicRng());
    expect(result).not.toContain("https://");
    expect(result).toContain("[link removed]");
  });

  it("removes email addresses", () => {
    const result = mask("Contact me at hello@example.com.", deterministicRng());
    expect(result).not.toContain("@example.com");
    expect(result).toContain("[removed]");
  });

  it("removes phone-like numbers", () => {
    const result = mask("Call 1234567890 for help.", deterministicRng());
    expect(result).not.toContain("1234567890");
    expect(result).toContain("[removed]");
  });

  it("covers all words in MASK_DICT", () => {
    const rng = deterministicRng();
    for (const word of Object.keys(MASK_DICT)) {
      const result = mask(`Testing ${word} here.`, rng);
      expect(result).not.toContain(` ${word} `);
    }
  });
});

// ════════════════════════════════════════════════════════════
// STRIPPER TESTS
// ════════════════════════════════════════════════════════════
describe("lib/strip.ts", () => {
  it("removes URLs", () => {
    const result = strip("Visit https://example.com today.");
    expect(result).not.toContain("https://");
  });

  it("removes email addresses", () => {
    const result = strip("Email me at test@domain.com");
    expect(result).not.toContain("@domain.com");
  });

  it("removes password-like lines", () => {
    const result = strip("Password: mysecretpass123");
    expect(result).not.toContain("mysecretpass123");
  });

  it("removes social @handles", () => {
    const result = strip("Contact me @myhandle123");
    expect(result).not.toContain("@myhandle123");
  });
});

// ════════════════════════════════════════════════════════════
// GUARD TESTS
// ════════════════════════════════════════════════════════════
describe("lib/guard.ts", () => {
  it("generates correct n-grams from text", () => {
    const text = "one two three four five six seven eight nine ten";
    const grams = shingles(text, 8);
    expect(grams.size).toBeGreaterThan(0);
    expect(grams.has("one two three four five six seven eight")).toBe(true);
    expect(grams.has("two three four five six seven eight nine")).toBe(true);
  });

  it("detects n-gram overlap correctly", () => {
    const corpus = shingles("the quick brown fox jumped over the lazy dog near the stream", 8);
    const output = "and then the quick brown fox jumped over the lazy dog";
    expect(hasNgramOverlap(output, corpus)).toBe(true);
  });

  it("passes when no n-gram overlap exists", () => {
    const corpus = shingles("alpha beta gamma delta epsilon zeta eta theta iota kappa", 8);
    const output = "completely different set of words no overlap at all here yes";
    expect(hasNgramOverlap(output, corpus)).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════
// FORMAT CHECK TESTS
// ════════════════════════════════════════════════════════════
describe("lib/format-check.ts", () => {
  it("passes on a conversation containing all stage keywords", () => {
    const fullConversation = `
      Hi, I'm looking for someone to help me.
      How many pages do you need? Do you have a logo?
      I'd suggest the following structure for your project.
      My budget is 80. I could start with 150 USD.
      Price: $110 USD Delivery: 7 days Included: homepage revisions
      What's your business? Is this part of a larger project?
      Here's a quick update. So far I've completed the main sections.
      I noticed the booking form has a mobile issue. Got it, I'll fix that.
      Final review completed. I've completed the final adjustments.
      Delivery: I'm officially submitting the project for final delivery.
      Thank you for the opportunity. I appreciate working with you.
    `;
    const result = checkDefaultFormat(fullConversation);
    expect(result.passed).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════
// CONSISTENCY TESTS
// ════════════════════════════════════════════════════════════
describe("lib/consistency.ts", () => {
  it("passes when price and days are present and match", () => {
    const text = "We agreed on $110 USD for a 7 days delivery period. Final price $110.";
    const result = checkConsistency(text, { finalPrice: 110, deliveryDays: 7 });
    expect(result.passed).toBe(true);
  });

  it("fails when final price is missing", () => {
    const text = "Great, delivery in 5 days. The cost will be $80 USD.";
    const result = checkConsistency(text, { finalPrice: 110, deliveryDays: 5 });
    expect(result.passed).toBe(false);
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it("fails when delivery days are missing", () => {
    const text = "Final price is $110 USD. We will get it done very quickly.";
    const result = checkConsistency(text, { finalPrice: 110, deliveryDays: 7 });
    expect(result.passed).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════
// INTENT DETECTOR TESTS
// ════════════════════════════════════════════════════════════
describe("lib/intent.ts", () => {
  it("detects 'new' intent when no existing conversation", () => {
    expect(detectIntent("Topic: WordPress website", false)).toBe("new");
    expect(detectIntent("Generate a new conversation", false)).toBe("new");
  });

  it("detects 'edit' intent when conversation exists and edit keywords present", () => {
    expect(detectIntent("make the buyer more hesitant", true)).toBe("edit");
    expect(detectIntent("shorten it by 5 messages", true)).toBe("edit");
    expect(detectIntent("change the tone", true)).toBe("edit");
  });

  it("defaults to 'edit' when conversation exists and no trigger matched", () => {
    expect(detectIntent("ok looks good", true)).toBe("edit");
  });
});
