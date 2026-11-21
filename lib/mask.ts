/**
 * MASKER — Live stream processor.
 *
 * Replaces Fiverr-restricted plaintext words with their hyphen-masked variants
 * exactly as real sellers do on the platform.
 * Leaves already-masked words alone.
 * Removes any real URLs, emails, and phone-like numbers.
 */

// Dictionary mined from the 25 real corpus conversations.
// Key: lowercase plain word  →  Value: accepted masked variants
const MASK_DICT: Record<string, string[]> = {
  payment: ["p-ayment", "pa-yment"],
  payments: ["p-ayments", "pa-yments"],
  pay: ["p-ay"],
  paid: ["p-aid"],
  email: ["e-mail", "em-ail"],
  emails: ["e-mails"],
  whatsapp: ["whats-app"],
  skype: ["sky-pe"],
  google: ["goo-gle", "go-ogle"],
  contact: ["co-ntact"],
  phone: ["ph-one"],
  number: ["num-ber"],
  invoice: ["inv-oice"],
  fiverr: ["fiv-err"],           // sellers sometimes mask the platform name too
};

const WORD_RE = new RegExp(
  `\\b(${Object.keys(MASK_DICT).join("|")})\\b`,
  "gi"
);

/** Choose a random variant with a seeded rng. */
function chooseVariant(word: string, rng: () => number): string {
  const opts = MASK_DICT[word.toLowerCase()];
  const chosen = opts[Math.floor(rng() * opts.length)];
  // Preserve original capitalisation
  if (word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) {
    return chosen[0].toUpperCase() + chosen.slice(1);
  }
  return chosen;
}

/**
 * mask(text, rng) — apply masking to a full text string.
 * rng: a seeded random function so variants are reproducible per generation.
 */
export function mask(text: string, rng: () => number): string {
  return text
    // Mask restricted words (skip already-masked ones by checking for existing hyphen)
    .replace(WORD_RE, (match) => {
      // If already masked (contains a hyphen), leave it
      if (match.includes("-")) return match;
      return chooseVariant(match, rng);
    })
    // Remove URLs
    .replace(/https?:\/\/\S+/gi, "[link removed]")
    // Remove email addresses
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/gi, "[removed]")
    // Remove phone-like numbers (7+ consecutive digits)
    .replace(/\b\d{7,}\b/g, "[removed]");
}

/** Export the mask dictionary for unit tests and stats. */
export { MASK_DICT };
