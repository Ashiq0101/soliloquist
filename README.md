# Soliloquist

A private web app that generates brand-new, realistic Fiverr-style buyer-seller conversations from a short request, using 25 real anonymised conversations as its style knowledge base.

## What it does

1. You log in privately — only your account works.
2. You enter a topic (e.g. *WordPress booking website*), buyer budget, final price, and delivery days.
3. Click **Generate**. A complete, realistic 11-stage Fiverr conversation streams onto the screen in seconds.
4. You can follow up: *"make the buyer more hesitant"*, *"extend by 4 messages"*, *"shorten"*.
5. Download as `.txt` or `.md`. Find old conversations in the history sidebar.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 App Router + TypeScript (strict) |
| UI | Tailwind CSS + custom components |
| AI Brain | Google Gemini Flash (free tier) via Vercel AI SDK |
| Embeddings | Gemini `text-embedding-004` (768 dimensions) |
| Database | Supabase Postgres + pgvector (cosine HNSW) |
| Auth | Supabase Auth (email + password, sign-ups disabled) |
| Rate Limiting | Upstash Redis |
| Hosting | Vercel (Edge Runtime for streaming) |

---

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your keys:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
LLM_API_KEY=your-gemini-api-key
LLM_MODEL=gemini-2.0-flash
EMBED_MODEL=text-embedding-004
AUTH_SECRET=your-32-char-random-secret
UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-token
RATE_LIMIT_PER_MIN=10
COSINE_MAX=0.85
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

---

## First-Time Setup (Phases 0–4)

### Step 1 — Install tools on your PC (one time only)
```powershell
winget install oschwartz10612.Poppler
winget install UB-Mannheim.TesseractOCR
```
Verify: `pdftoppm -v` and `tesseract --version` both work.

### Step 2 — Set up Supabase database
1. Open your Supabase project → SQL Editor
2. Paste the entire contents of `supabase-schema.sql`
3. Click **Run**

### Step 3 — Run the corpus pipeline (from your PC)
```bash
# Phase 1: OCR — converts your 25 PDFs to text
npx tsx scripts/ocr.ts

# Phase 1: Parse messages from OCR output
npx tsx scripts/parse.ts

# Phase 1: Clean, anonymise, and scrub PII
npx tsx scripts/clean.ts

# Phase 2: Auto-tag stages with Gemini (then review manually!)
npx tsx scripts/tag.ts

# Phase 2: Compute style stats
npx tsx scripts/stats.ts

# Phase 4: Embed and upload to Supabase
npx tsx scripts/ingest.ts
```

### Step 4 — Deploy to Vercel
```bash
git add .
git commit -m "Initial build"
git push origin main
```
Vercel will auto-deploy on every push to `main`.

---

## Daily Use

1. Open your Vercel URL and log in.
2. Fill in Topic, Budget, Final Price, and Days.
3. Press **Generate** (or Ctrl+Enter).
4. Use the follow-up input to refine the conversation.
5. Download with **.txt** or **.md** buttons.

---

## Adding New Conversations

When you have new real Fiverr conversations to add to the knowledge base:
1. Place the new PDF in `Data/`
2. Re-run the pipeline scripts (`ocr.ts` → `parse.ts` → `clean.ts` → `tag.ts` → `ingest.ts`)
3. The new conversation is automatically included in future retrievals.

---

## Running Tests

```bash
npm test
```

Tests cover: masker, stripper, n-gram guard, format checker, consistency checker, intent detector.

---

## Project Structure

```
app/            → Next.js pages and API routes
components/     → Chat, RequestPanel, HistoryList
lib/            → Core logic (LLM, embeddings, retriever, rules, guards)
scripts/        → One-time corpus preparation and ingestion
prompts/        → System prompt and judge rubric
tests/          → Vitest unit tests
data/           → GITIGNORED (corpus stays on your PC and in Supabase)
supabase-schema.sql → Run once in Supabase SQL Editor
.env.example    → Template for environment variables
```

---

## Responsible Use

- Use generated conversations for training, testing, or simulation purposes only.
- Label generated content as synthetic. Do not present it as real client conversations.
- Review the restricted-word list (`data/mask-words.json`) periodically as platform rules change.
