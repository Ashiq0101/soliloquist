import { embedText } from "./embeddings";
import { createSupabaseServer } from "./db";

/**
 * UNIQUENESS GUARD
 *
 * Two checks run after the full generation:
 *  1. n-gram overlap: any 8-word sequence shared with the corpus fails immediately.
 *  2. Embedding cosine: the generated text must be sufficiently different from the
 *     corpus and from earlier generations (threshold calibrated in Phase 7).
 */

const NGRAM_SIZE = 8;
const COSINE_MAX = parseFloat(process.env.COSINE_MAX ?? "0.85");

/** Generate all n-grams of size n from text. */
export function shingles(text: string, n = NGRAM_SIZE): Set<string> {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const s = new Set<string>();
  for (let i = 0; i + n <= words.length; i++) {
    s.add(words.slice(i, i + n).join(" "));
  }
  return s;
}

/** Returns true if any 8-word sequence in `output` matches any in `corpusShingles`. */
export function hasNgramOverlap(
  output: string,
  corpusShingles: Set<string>
): boolean {
  for (const sg of shingles(output)) {
    if (corpusShingles.has(sg)) return true;
  }
  return false;
}

/** Cosine similarity between two normalised vectors. */
function cosine(a: number[], b: number[]): number {
  return a.reduce((s, ai, i) => s + ai * b[i], 0);
}

/**
 * Full guard check: n-gram + embedding similarity.
 * Returns { passed, reason } where reason explains the failure if any.
 */
export async function runGuard(
  generatedText: string,
  corpusShingles: Set<string>
): Promise<{ passed: boolean; reason?: string }> {
  // Gate 1: n-gram overlap
  if (hasNgramOverlap(generatedText, corpusShingles)) {
    return {
      passed: false,
      reason: "8-word n-gram overlap detected with corpus",
    };
  }

  // Gate 2: embedding cosine similarity against corpus and recent generations
  const supabase = await createSupabaseServer();
  const outputEmbedding = await embedText(generatedText);

  // Check against all corpus chunks
  const { data: chunks } = await supabase.rpc("max_corpus_similarity", {
    query_embedding: outputEmbedding,
  });
  const maxChunkSim = (chunks as any)?.[0]?.max_similarity ?? (chunks as any)?.max_similarity ?? 0;
  if (maxChunkSim > COSINE_MAX) {
    return {
      passed: false,
      reason: `Embedding too similar to corpus (${Number(maxChunkSim).toFixed(3)} > ${COSINE_MAX})`,
    };
  }

  // Check against recent generations (last 50)
  const { data: gens } = await supabase.rpc("max_generation_similarity", {
    query_embedding: outputEmbedding,
    limit_count: 50,
  });
  const maxGenSim = (gens as any)?.[0]?.max_similarity ?? (gens as any)?.max_similarity ?? 0;
  if (maxGenSim > COSINE_MAX) {
    return {
      passed: false,
      reason: `Too similar to a recent generation (${Number(maxGenSim).toFixed(3)} > ${COSINE_MAX})`,
    };
  }

  return { passed: true };
}
