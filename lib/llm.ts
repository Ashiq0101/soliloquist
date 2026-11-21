import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { streamText, generateText } from "ai";

const google = createGoogleGenerativeAI({ apiKey: process.env.LLM_API_KEY });
const LLM_MODEL = process.env.LLM_MODEL ?? "gemini-2.0-flash";

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1500;

/** Shared model options for all generation calls. */
const MODEL_OPTIONS = {
  model: google(LLM_MODEL),
  temperature: 0.9,
  topP: 0.95,
  maxTokens: 4096,
};

/**
 * streamConversation — streams a generated conversation from Gemini.
 * Returns the AI SDK StreamTextResult for use in Edge API routes.
 */
export async function streamConversation(prompt: string, seed?: number) {
  return await streamText({
    ...MODEL_OPTIONS,
    prompt,
    // Note: Gemini doesn't support explicit seed, but we vary inputs via axes
  });
}

/**
 * generateConversation — non-streaming full generation with retry/backoff.
 * Used in the guard-retry loop where we need the full text before evaluation.
 */
export async function generateConversation(
  prompt: string,
  attempt = 0
): Promise<string> {
  try {
    const { text } = await generateText({
      ...MODEL_OPTIONS,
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
    maxTokens: 512,
    prompt,
  });
  return text.trim();
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
