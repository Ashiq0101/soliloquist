import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed } from "ai";

const KEY = process.env.LLM_API_KEY ?? "";
const google = createGoogleGenerativeAI({
  apiKey: KEY,
  headers: { "x-goog-api-key": KEY },
});
const EMBED_MODEL = process.env.EMBED_MODEL ?? "gemini-embedding-001";

/**
 * Embeds a single string into a 3072-dimension normalised vector using Gemini.
 * Used for both corpus ingestion and query embedding during retrieval.
 */
export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: google.textEmbeddingModel(EMBED_MODEL),
    value: text,
  });
  return normalise(embedding);
}

/**
 * Embeds multiple strings in parallel (rate-limited to 10 at a time
 * to stay within the Gemini free-tier 1500 req/day limit).
 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  const CHUNK_SIZE = 10;
  for (let i = 0; i < texts.length; i += CHUNK_SIZE) {
    const slice = texts.slice(i, i + CHUNK_SIZE);
    const batch = await Promise.all(slice.map(embedText));
    results.push(...batch);
    if (i + CHUNK_SIZE < texts.length) {
      await sleep(500); // Rate-limit delay
    }
  }
  return results;
}

/** Normalise a vector to unit length (L2 norm). */
function normalise(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  if (norm === 0) return v;
  return v.map((x) => x / norm);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
