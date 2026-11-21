-- ============================================================
-- Soliloquist: Supabase Database Schema
-- Run this ONCE in the Supabase SQL Editor
-- (Dashboard → SQL Editor → New query → paste → Run)
-- ============================================================

-- Enable pgvector extension (required for vector columns)
create extension if not exists vector;

-- ============================================================
-- TABLE 1: conversations
-- Stores the full text and metadata of each of the 25 corpus conversations.
-- ============================================================
create table if not exists conversations (
  id              text primary key,          -- e.g. "01", "02", ... "25"
  topic           text not null,
  category        text,
  buyer_budget    int,
  final_price     int,
  delivery_days   int,
  buyer_type      text,
  outcome         text,                       -- accepted | negotiated | lost | ghosted
  full_text       text not null
);

-- ============================================================
-- TABLE 2: chunks
-- Stores stage-level chunks of each conversation with embeddings.
-- Used for vector similarity search during retrieval.
-- ============================================================
create table if not exists chunks (
  id                uuid primary key default gen_random_uuid(),
  conversation_id   text references conversations(id) on delete cascade,
  stage             text not null,            -- one of the 11 stage names
  position          int  not null,            -- order inside the conversation
  content           text not null,
  embedding         vector(3072)               -- must match the Gemini embed model dimensions
);

-- Index removed: HNSW max is 2000 dims, our model uses 3072.
-- For 25 corpus conversations (~200 chunks), sequential scan is instant.
-- Add an IVFFlat index later if corpus grows beyond 10,000 rows.

-- ============================================================
-- TABLE 3: generations
-- Stores every AI-generated conversation with its parameters.
-- Used for history, rotation, and uniqueness checking.
-- ============================================================
create table if not exists generations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id),
  params          jsonb,                      -- topic, prices, days, format, extras
  output          text,                       -- the full generated conversation text
  example_ids     text[],                     -- corpus IDs used as examples (for rotation)
  attempts        int,                        -- how many tries before passing guards
  reject_reasons  jsonb,                      -- why each failed attempt was rejected
  embedding       vector(3072),               -- for uniqueness check vs. earlier generations
  created_at      timestamptz default now()
);

-- Row Level Security: users can only see their own generations
alter table generations enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'generations'
      and policyname = 'own_rows'
  ) then
    execute 'create policy own_rows on generations using (user_id = auth.uid())';
  end if;
end
$$;

-- ============================================================
-- RPC 1: match_chunks
-- Called by lib/retriever.ts for vector similarity search.
-- ============================================================
create or replace function match_chunks(
  query_embedding  vector(3072),
  match_count      int     default 25,
  exclude_ids      text[]  default '{}'
)
returns table (
  id               uuid,
  conversation_id  text,
  stage            text,
  content          text,
  similarity       float
)
language sql stable
as $$
  select
    c.id,
    c.conversation_id,
    c.stage,
    c.content,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  where
    c.conversation_id <> all(exclude_ids)
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ============================================================
-- RPC 2: max_corpus_similarity
-- Called by lib/guard.ts to check if output is too close to corpus.
-- ============================================================
create or replace function max_corpus_similarity(
  query_embedding vector(3072)
)
returns table (max_similarity float)
language sql stable
as $$
  select max(1 - (embedding <=> query_embedding)) as max_similarity
  from chunks;
$$;

-- ============================================================
-- RPC 3: max_generation_similarity
-- Called by lib/guard.ts to check if output is too close to recent generations.
-- ============================================================
create or replace function max_generation_similarity(
  query_embedding  vector(3072),
  limit_count      int default 50
)
returns table (max_similarity float)
language sql stable
as $$
  select max(1 - (embedding <=> query_embedding)) as max_similarity
  from (
    select embedding
    from generations
    where embedding is not null
    order by created_at desc
    limit limit_count
  ) recent;
$$;
