/**
 * Variety axes: the random inputs that make every generated conversation unique.
 * When the user leaves a field blank, the brief sampler picks a seeded random choice.
 */

export const TOPICS = [
  // Web Development
  "WordPress business website", "Shopify e-commerce store", "WooCommerce setup",
  "landing page design", "portfolio website", "real estate website", "restaurant website",
  "e-commerce product page", "blog setup", "membership site", "booking website",
  "electrician booking website", "salon booking website", "law firm website",
  "dental clinic website", "photography portfolio", "wedding photography website",
  "online coaching website", "tutoring website", "gym/fitness website",
  // Design
  "logo design", "brand identity package", "business card design",
  "social media graphics pack", "flyer and poster design", "banner design",
  "book cover design", "product label design",
  // Digital Marketing & SEO
  "SEO audit and optimisation", "Google My Business setup", "local SEO",
  "social media management", "Instagram content creation", "email marketing setup",
  // Video & Media
  "video editing", "YouTube intro animation", "product demo video",
  "podcast editing", "voiceover recording",
  // Writing
  "product descriptions", "blog article writing", "copywriting for website",
  "resume and cover letter", "pitch deck creation",
  // Technical
  "API integration", "bug fixing", "speed optimisation", "plugin customisation",
  "chatbot setup", "automation workflow"
] as const;

export const BUYER_TYPES = [
  "hesitant",
  "price-focused",
  "friendly and trusting",
  "rushed and impatient",
  "detail-oriented",
  "technically vague",
  "first-time buyer",
  "experienced buyer",
  "cautious decision-maker",
  "enthusiastic",
  "limited English speaker"
] as const;

export const FRICTIONS = [
  "mobile responsiveness issues on the booking form",
  "hero section images not loading on mobile",
  "font size inconsistency between pages",
  "CTA button alignment off on tablet",
  "contact form submissions not sending emails",
  "menu page not matching the agreed reference design",
  "logo appearing stretched on some screens",
  "slow page load speed on the homepage",
  "colour scheme slightly off from agreed brand colours",
  "gallery grid breaking on iPad view",
  "missing hover effects on navigation links",
  "social media icons linking to wrong pages"
] as const;

export const NEGOTIATION_PATHS = [
  "buyer agrees after one counter-offer",
  "buyer pushes down twice before agreeing",
  "buyer immediately accepts after seller explains value",
  "buyer haggles three times and gets a small discount",
  "buyer requests a scope reduction to fit budget"
] as const;

export const OUTCOMES = [
  { outcome: "accepted", weight: 65 },
  { outcome: "negotiated", weight: 25 },
  { outcome: "lost", weight: 7 },
  { outcome: "ghosted", weight: 3 },
] as const;

export type Outcome = (typeof OUTCOMES)[number]["outcome"];

/**
 * Brief sampler: fills in blank optional fields with seeded random choices.
 * The seed is recorded so the generation is reproducible.
 */
export function sampleBrief(seed: number): {
  topic: string;
  buyerType: string;
  friction: string;
  negotiationPath: string;
  outcome: Outcome;
} {
  const rng = seededRng(seed);
  return {
    topic: pick(TOPICS, rng),
    buyerType: pick(BUYER_TYPES, rng),
    friction: pick(FRICTIONS, rng),
    negotiationPath: pick(NEGOTIATION_PATHS, rng),
    outcome: weightedPick(OUTCOMES, rng),
  };
}

/** Simple seeded pseudo-random number generator (mulberry32). */
function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0; s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function weightedPick<T extends { outcome: Outcome; weight: number }>(
  items: readonly T[],
  rng: () => number
): Outcome {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.outcome;
  }
  return items[items.length - 1].outcome;
}
