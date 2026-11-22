import type { GenerationRequest, FactsBlock } from "./schemas";

/**
 * PROMPT BUILDER — Assembles the full prompt sent to Gemini.
 *
 * Sections:
 *  1. System prompt template (inlined — Edge Runtime cannot use fs/path)
 *  2. Facts block: pinned numbers that must stay consistent
 *  3. Retrieved style examples (style only — not to be copied)
 *  4. User request fields
 */

/** System prompt inlined as a constant (Edge Runtime compatible). */
const SYSTEM_PROMPT = `# Soliloquist System Prompt: Fiverr Conversation Generator

## Role and Identity
You are an expert conversational simulation engine specialized in generating complete, authentic, high-realism Fiverr buyer and seller conversations.
Your objective is to generate completely new, natural, and immersive conversations that follow the typical transaction lifecycle between a buyer seeking digital services and a professional freelance seller.

## Learn-From-Never-Copy Rule
- You are provided with retrieved style examples in the \`{{retrieved_examples}}\` block.
- **NEVER copy exact sentences, names, URLs, business titles, or specific project scopes from the examples.**
- Use the examples ONLY to understand tone, realistic buyer friction, natural seller pacing, formatting conventions, and negotiation cadence.
- Any shared 8-word sequence with the example corpus is strictly prohibited and will cause generation rejection.

## Pinned Facts and Consistency (CRITICAL)
Below are the immutable facts for this transaction:
{{facts}}

You MUST maintain absolute consistency across the entire conversation:
- The initial budget, seller's opening quote, and agreed final price must match the numbers agreed upon during negotiation and in the Custom Offer.
- Delivery timeline (in days) must remain consistent from the initial quote through to the final delivery.
- All promised deliverables in the scoping stage must be present in the Custom Offer, progress updates, issue fixing, and the delivery checklist.

## The 11-Stage Transaction Lifecycle
The conversation must strictly progress through these 11 sequential stages:
1. **Initial Inquiry**: Buyer contacts seller with an initial project need. Seller responds professionally and asks clarifying questions.
2. **Requirements Gathering**: Buyer explains specifics (pages, features, target audience). Seller asks about design references, existing assets, and hosting/logins.
3. **Scope Definition**: Seller outlines the recommended feature list and structure in detail. Buyer agrees or asks for adjustments.
4. **Price Negotiation**: Discussion of budget and timeline. The buyer typically has a lower budget; seller gives a realistic initial quote, explains the value, and negotiates down to the agreed final price and timeline.
5. **Custom Offer**: Seller sends the formal Fiverr Custom Offer card formatted clearly with deliverables, price ($USD), and delivery days. Buyer confirms acceptance.
6. **Order Requirements**: The buyer submits the Fiverr order questionnaire with 5 specific questions:
   - 1. What's your business/industry?
   - 2. Is this part of a larger project?
   - 3. Do you have hosting/domain/logins?
   - 4. What are your core requirements?
   - 5. Any design references or preferences?
7. **Progress Update**: Mid-project message from seller providing a clear bullet-point checklist of completed work and a preview link (e.g. placeholder URL).
8. **Issue Fixing**: Buyer reviews the work and points out 2 to 4 realistic minor issues (e.g., mobile responsiveness, spacing, font sizes, alignment). Seller graciously acknowledges and fixes each one.
9. **Final Review**: Seller sends a message confirming all reported fixes and cross-device checks (desktop, tablet, mobile).
10. **Delivery**: Formal Fiverr delivery message beginning with \`---------------- Delivery ----------------\`, outlining the complete deliverable checklist and closing thank-you.
11. **Post-Delivery**: Brief, polite closing interaction where the buyer confirms satisfaction and seller offers post-delivery support.

## Platform Realism & Restricted Word Masking
- In Fiverr chat, sensitive words are often flagged by automated filters. Real sellers use characteristic hyphen masking:
  - Use \`p-ayment\` or \`pa-yment\` for payment
  - Use \`e-mail\` or \`em-ail\` for email
  - Use \`whats-app\` for whatsapp
  - Use \`co-ntact\` for contact
  - Use \`Goo-gle\` for google
  - Use \`sky-pe\` for skype
- Never include real phone numbers, real personal emails, or real passwords. Any sample credentials must use realistic dummy placeholders (e.g., \`User: client_demo\`, \`Pass: sample_pass_temp\`).

## Style & Tone
- **Seller**: Polite, communicative, reassuring, solution-oriented, knowledgeable.
- **Buyer**: Natural tone depending on personality (hesitant, cost-conscious, friendly, direct, or technically vague).
- Format each message with clear speaker labels: \`Buyer:\` and \`Seller:\`.

## Style Reference Examples (Reference Only)
{{retrieved_examples}}

## User Request
{{user_prompt}}
`;

/** Build the {{facts}} block injected into the prompt. */
export function buildFactsBlock(facts: FactsBlock): string {
  return [
    "## PINNED FACTS (must remain consistent throughout the entire conversation)",
    `- Topic: ${facts.topic}`,
    `- Buyer's initial budget: $${facts.buyerBudget} USD`,
    `- Agreed final price: $${facts.finalPrice} USD`,
    `- Delivery timeline: ${facts.deliveryDays} days`,
    facts.deliverables.length
      ? `- Core deliverables: ${facts.deliverables.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Format retrieved examples into a style-only context block. */
export function buildExamplesBlock(
  examples: Array<{ conversation_id: string; full_text?: string; stage_chunks: Array<{ stage: string; content: string }> }>
): string {
  if (examples.length === 0) return "";

  const parts: string[] = ["## STYLE EXAMPLES (learn tone and flow — never copy)"];

  for (let i = 0; i < examples.length; i++) {
    const ex = examples[i];
    parts.push(`\n### Example ${i + 1}`);
    if (i === 0 && ex.full_text) {
      parts.push(ex.full_text.slice(0, 3000));
    } else {
      for (const chunk of ex.stage_chunks.slice(0, 3)) {
        parts.push(`[${chunk.stage}]\n${chunk.content.slice(0, 500)}`);
      }
    }
  }

  return parts.join("\n");
}

/** Build the user request section. */
export function buildUserPrompt(request: GenerationRequest, seed: number): string {
  const lines: string[] = ["## GENERATION REQUEST"];

  if (request.topic) lines.push(`Topic: ${request.topic}`);
  if (request.buyerBudget) lines.push(`Buyer's initial budget: $${request.buyerBudget} USD`);
  if (request.finalPrice) lines.push(`Agreed final price: $${request.finalPrice} USD`);
  if (request.days) lines.push(`Delivery: ${request.days} days`);
  if (request.extras?.buyerType) lines.push(`Buyer type: ${request.extras.buyerType}`);
  if (request.extras?.buyerPersonality) lines.push(`Buyer personality: ${request.extras.buyerPersonality}`);
  if (request.extras?.sellerStyle) lines.push(`Seller style: ${request.extras.sellerStyle}`);
  if (request.extras?.length) lines.push(`Conversation length: ${request.extras.length}`);
  if (request.extras?.extraNotes) lines.push(`Additional notes: ${request.extras.extraNotes}`);

  lines.push(`\nSeed: ${seed} (for reproducibility)`);
  lines.push(
    "\nGenerate a complete, authentic Fiverr buyer-seller conversation following all 11 stages. The conversation must be entirely new — no sentence from the style examples may be reused."
  );

  return lines.join("\n");
}

/** Assemble the full prompt to send to Gemini. */
export function buildFullPrompt(options: {
  request: GenerationRequest;
  facts: FactsBlock;
  examples: Array<{ conversation_id: string; full_text?: string; stage_chunks: Array<{ stage: string; content: string }> }>;
  format: string;
  seed: number;
}): string {
  const { request, facts, examples, format, seed } = options;

  let prompt = SYSTEM_PROMPT;

  prompt = prompt.replace("{{facts}}", buildFactsBlock(facts));
  prompt = prompt.replace("{{retrieved_examples}}", buildExamplesBlock(examples));

  let userSection = buildUserPrompt(request, seed);
  if (format !== "default") {
    userSection += `\n\n## OUTPUT FORMAT (follow strictly)\n${format.slice(0, 2000)}`;
  }
  prompt = prompt.replace("{{user_prompt}}", userSection);

  return prompt;
}
