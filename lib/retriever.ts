import { createSupabaseServer } from "./db";
import { embedText } from "./embeddings";
import type { Stage } from "./schemas";

interface Chunk {
  id: string;
  conversation_id: string;
  stage: Stage;
  content: string;
  similarity: number;
}

interface RetrievedExample {
  conversation_id: string;
  full_text?: string;
  stage_chunks: Array<{ stage: Stage; content: string }>;
  similarity: number;
}

/**
 * Retrieves 3 diverse, relevant conversations from the corpus
 * using vector search + Maximal Marginal Relevance (MMR).
 *
 * Strategy:
 *  1. Embed the query string
 *  2. Run pgvector cosine search on chunks (top 20 hits)
 *  3. Group hits by conversation
 *  4. Apply MMR (lambda=0.6) to pick 3 that are relevant but diverse
 *  5. Exclude conversations used in the previous generation (rotation)
 */
export async function retrieveExamples(
  query: string,
  excludeIds: string[] = [],
  k = 3
): Promise<RetrievedExample[]> {
  const supabase = await createSupabaseServer();
  const queryEmbedding = await embedText(query);

  // pgvector cosine similarity search using the match_chunks RPC function
  const { data: chunks, error } = await supabase.rpc("match_chunks", {
    query_embedding: queryEmbedding,
    match_count: 25,
    exclude_ids: excludeIds,
  });

  if (error) throw new Error(`Retrieval failed: ${error.message}`);

  const hits: Chunk[] = chunks ?? [];

  // Group by conversation_id, keep only the best chunk per conversation
  const grouped = new Map<string, Chunk[]>();
  for (const hit of hits) {
    if (!grouped.has(hit.conversation_id)) grouped.set(hit.conversation_id, []);
    grouped.get(hit.conversation_id)!.push(hit);
  }

  // Collect distinct candidates ranked by their best chunk similarity
  const candidates = Array.from(grouped.entries()).map(([id, chunks]) => ({
    conversation_id: id,
    best_similarity: Math.max(...chunks.map((c) => c.similarity)),
    stage_chunks: chunks.map((c) => ({ stage: c.stage, content: c.content })),
  }));

  // MMR selection: balance relevance vs diversity (lambda = 0.6)
  const selected = mmrSelect(candidates, k, 0.6);

  // Fetch full conversation text for the highest-ranked example
  const results: RetrievedExample[] = [];
  for (let i = 0; i < selected.length; i++) {
    const candidate = selected[i];
    let full_text: string | undefined;

    if (i === 0) {
      // First example: include full conversation text for style flow
      const { data } = await supabase
        .from("conversations")
        .select("full_text")
        .eq("id", candidate.conversation_id)
        .single();
      full_text = data?.full_text;
    }

    results.push({
      conversation_id: candidate.conversation_id,
      full_text,
      stage_chunks: candidate.stage_chunks,
      similarity: candidate.best_similarity,
    });
  }

  return results;
}

/** Maximal Marginal Relevance: balance relevance vs diversity. */
function mmrSelect(
  candidates: Array<{ conversation_id: string; best_similarity: number; stage_chunks: any[] }>,
  k: number,
  lambda: number
): typeof candidates {
  if (candidates.length <= k) return candidates;

  const selected: typeof candidates = [];
  const remaining = [...candidates];

  while (selected.length < k && remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const relevance = remaining[i].best_similarity;

      // Max similarity to already-selected items (penalise redundancy)
      const maxRedundancy =
        selected.length === 0
          ? 0
          : Math.max(
              ...selected.map((s) =>
                // Simple approximation based on best_similarity difference
                1 - Math.abs(s.best_similarity - remaining[i].best_similarity)
              )
            );

      const score = lambda * relevance - (1 - lambda) * maxRedundancy;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    selected.push(remaining[bestIdx]);
    remaining.splice(bestIdx, 1);
  }

  return selected;
}
