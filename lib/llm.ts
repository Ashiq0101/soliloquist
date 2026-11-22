import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { streamText, generateText } from "ai";

// AQ. keys require the x-goog-api-key header (new Google AI Studio format).
// The @ai-sdk/google provider handles this automatically via apiKey config.
const google = createGoogleGenerativeAI({
  apiKey: process.env.LLM_API_KEY,
  // Ensure header-based auth for AQ. key format
  headers: { "x-goog-api-key": process.env.LLM_API_KEY ?? "" },
});
// Primary model: gemini-3.8-flash. Falls back to gemini-3.1-flash-lite if 503.
const LLM_MODEL = process.env.LLM_MODEL ?? "gemini-3.8-flash";
const LLM_FALLBACK_MODEL = process.env.LLM_FALLBACK_MODEL ?? "gemini-3.1-flash-lite";

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1500;

/** Shared model options for all generation calls. */
const MODEL_OPTIONS = {
  // Use fallback model by default for reliability; primary used in retry loop
  model: google(LLM_FALLBACK_MODEL),
  temperature: 0.9,
  topP: 0.95,
  maxOutputTokens: 4096,
};

/**
 * streamConversation — streams a generated conversation from Gemini.
 * Returns the AI SDK StreamTextResult for use in Edge API routes.
 * Uses fallback model to avoid 503 on overloaded primary model.
 */
export async function streamConversation(prompt: string, seed?: number) {
  // Try primary model first; on failure the Edge route will catch and return error
  return await streamText({
    ...MODEL_OPTIONS,
    prompt,
  });
}

/**
 * generateConversation — non-streaming full generation with retry/backoff.
 * Used in the guard-retry loop where we need the full text before evaluation.
 * On 503 (model overloaded), retries with the fallback model.
 */
export async function generateConversation(
  prompt: string,
  attempt = 0
): Promise<string> {
  const modelName = attempt >= 2 ? LLM_FALLBACK_MODEL : LLM_MODEL;
  try {
    const { text } = await generateText({
      ...MODEL_OPTIONS,
      model: google(modelName),
      prompt,
    });
    return text;
  } catch (err: unknown) {
    if (attempt < MAX_RETRIES - 1) {
      const delay = BASE_DELAY_MS * Math.pow(2, attempt);
      await sleep(delay);
      return generateConversation(prompt, attempt + 1);
    }
    throw err;
  }
}

/**
 * generateShort — for quick single-turn tasks (judging, tagging, one-question).
 */
export async function generateShort(prompt: string): Promise<string> {
  const { text } = await generateText({
    model: google(LLM_MODEL),
    temperature: 0.3,
    maxOutputTokens: 512,
    prompt,
  });
  return text.trim();
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
