#!/usr/bin/env tsx
/**
 * scripts/ingest.ts — Phase 4
 *
 * Ingestion pipeline:
 *  1. Reads all clean text files from data/clean-txt/ (or data/raw-txt/)
 *  2. Reads metadata sidecars from data/meta/
 *  3. Reads tagged stages from data/tagged/
 *  4. Groups messages into stage chunks
 *  5. Computes normalized 3072-dim embeddings for each chunk using Gemini
 *  6. Upserts conversations and chunks into Supabase pgvector database
 *
 * Run: npx tsx scripts/ingest.ts
 */

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { embed } from "ai";
import { SidecarMetadataSchema, type Stage } from "../lib/schemas";

// Environment validation
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const LLM_API_KEY = process.env.LLM_API_KEY;
const EMBED_MODEL = process.env.EMBED_MODEL ?? "text-embedding-004";

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error("✗ Error: Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment");
  process.exit(1);
}

if (!LLM_API_KEY) {
  console.error("✗ Error: Missing LLM_API_KEY in environment");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const google = createGoogleGenerativeAI({ apiKey: LLM_API_KEY });

const CLEAN_DIR = path.join(process.cwd(), "data", "clean-txt");
const META_DIR = path.join(process.cwd(), "data", "meta");
const TAGGED_DIR = path.join(process.cwd(), "data", "tagged");

interface TaggedMessage {
  role: "Buyer" | "Seller";
  isCustomOffer: boolean;
  content: string;
  stage: Stage;
  index: number;
}

interface TaggedConversation {
  id: string;
  messages: TaggedMessage[];
}

/** Embed a string and return normalised vector. */
async function embedChunk(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: google.textEmbeddingModel(EMBED_MODEL),
    value: text,
  });
  const norm = Math.sqrt(embedding.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? embedding : embedding.map((x) => x / norm);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runIngestion() {
  console.log("🚀 Starting Supabase Knowledge Base Ingestion...\n");

  if (!fs.existsSync(CLEAN_DIR) || !fs.existsSync(TAGGED_DIR)) {
    console.error("✗ Missing data directories. Please ensure Phases 1 & 2 have run.");
    process.exit(1);
  }

  const files = fs.readdirSync(TAGGED_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  console.log(`Found ${files.length} conversations to ingest.`);

  for (const file of files) {
    const id = file.replace(".json", "");
    const cleanTxtPath = path.join(CLEAN_DIR, `${id}.txt`);
    const metaPath = path.join(META_DIR, `${id}.json`);

    if (!fs.existsSync(cleanTxtPath)) {
      console.warn(`⚠ Missing clean text for ${id}, skipping...`);
      continue;
    }

    const fullText = fs.readFileSync(cleanTxtPath, "utf-8");
    const tagged: TaggedConversation = JSON.parse(
      fs.readFileSync(path.join(TAGGED_DIR, file), "utf-8")
    );

    // Load or generate fallback metadata sidecar
    let metadata: typeof SidecarMetadataSchema._output = {
      topic: "General Freelance Service",
      category: "Digital Services",
      buyer_budget: 80,
      final_price: 100,
      delivery_days: 5,
      buyer_type: "standard",
      outcome: "accepted",
      number_of_stages: 11,
    };

    if (fs.existsSync(metaPath)) {
      try {
        const metaJson = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
        const parsedMeta = SidecarMetadataSchema.safeParse(metaJson);
        if (parsedMeta.success) {
          metadata = parsedMeta.data;
        }
      } catch (err) {
        console.warn(`  ⚠ Invalid metadata JSON in ${id}.json, using defaults`);
      }
    }

    // 1. Upsert conversation
    console.log(`\nProcessing conversation [${id}] — "${metadata.topic}"`);
    const { error: convError } = await supabase.from("conversations").upsert({
      id,
      topic: metadata.topic,
      category: metadata.category,
      buyer_budget: metadata.buyer_budget,
      final_price: metadata.final_price,
      delivery_days: metadata.delivery_days,
      buyer_type: metadata.buyer_type,
      outcome: metadata.outcome,
      full_text: fullText,
    });

    if (convError) {
      console.error(`  ✗ Failed to upsert conversation ${id}:`, convError.message);
      continue;
    }
    console.log(`  ✓ Upserted conversation record`);

    // 2. Group messages by stage to create stage chunks
    const stageGroups = new Map<Stage, string[]>();
    for (const msg of tagged.messages) {
      const stage = msg.stage;
      if (!stageGroups.has(stage)) stageGroups.set(stage, []);
      const prefix = msg.isCustomOffer ? "Seller (Custom Offer):" : `${msg.role}:`;
      stageGroups.get(stage)!.push(`${prefix} ${msg.content}`);
    }

    // Delete old chunks for this conversation
    await supabase.from("chunks").delete().eq("conversation_id", id);

    let position = 0;
    for (const [stage, msgList] of stageGroups.entries()) {
      const chunkContent = msgList.join("\n\n");
      try {
        const embedding = await embedChunk(chunkContent);

        const { error: chunkError } = await supabase.from("chunks").insert({
          conversation_id: id,
          stage,
          position: position++,
          content: chunkContent,
          embedding,
        });

        if (chunkError) {
          console.error(`  ✗ Failed to insert chunk [${stage}]:`, chunkError.message);
        } else {
          console.log(`  ✓ Inserted chunk [${stage}]`);
        }

        // Rate-limit to stay well within Gemini's free tier quotas
        await sleep(400);
      } catch (embErr: any) {
        console.error(`  ✗ Embedding failed for chunk [${stage}]:`, embErr.message);
      }
    }
  }

  console.log("\n🎉 Ingestion finished! Knowledge base is ready in Supabase.");
}

runIngestion().catch((e) => {
  console.error("Fatal ingestion error:", e);
  process.exit(1);
});
