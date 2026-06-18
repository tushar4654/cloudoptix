# CloudOptixx AI Pipeline — Architecture Document

## Overview

CloudOptixx uses a **Production-Grade Hybrid RAG (Retrieval-Augmented Generation)** pipeline to power its AI assistant and recommendation engine. This pipeline combines semantic search, keyword matching, intelligent query processing, multi-model failover, and a persistent memory layer to provide accurate cloud cost optimization suggestions grounded in verified pricing data.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND (Next.js)                             │
│                                                                             │
│   Dashboard  │  AI Assistant (Chat)  │  Recommendations  │  Kubernetes      │
│              │  - SSE Streaming      │  - 8 categories   │  - Pod costs     │
│              │  - Citation badges    │  - Quick wins      │  - Namespaces    │
│              │  - Conversation mgmt  │  - Savings math    │  - Clusters      │
└──────────────┼───────────────────────┼───────────────────┼──────────────────┘
               │                       │                   │
               ▼                       ▼                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         API LAYER (Express.js, Port 5001)                    │
│                                                                             │
│   /api/auth      /api/chat       /api/recommendations   /api/kubernetes     │
│   /api/costs     /api/chat/stream /api/chat/status       /api/accounts      │
└───────────────────────────┬─────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AI PIPELINE (6-Stage)                                │
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  ┌──────────────┐  │
│  │ 1. CLASSIFY   │→│ 2. TRANSFORM │→│ 3. HYBRID      │→│ 4. RERANK    │  │
│  │              │  │              │  │    SEARCH      │  │              │  │
│  │ Intent       │  │ HyDE         │  │ Vector + BM25  │  │ Cross-Encoder│  │
│  │ Classifier   │  │ Decompose    │  │ RRF Fusion     │  │ LLM Scoring  │  │
│  │ (7 intents)  │  │ Expand       │  │                │  │              │  │
│  └──────────────┘  └──────────────┘  └───────────────┘  └──────┬───────┘  │
│                                                                  │         │
│                                                                  ▼         │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ 5. GENERATE — Multi-Model Router (4-provider failover)              │ │
│  │    NVIDIA NIM → Groq → OpenRouter Free → OpenRouter Paid            │ │
│  │    System prompt + Live data + Memory + KB context → Response       │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ 6. MEMORY — Extract facts → Store in MongoDB → Recall next session  │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ CACHING: L1 Embeddings (30min) → L2 Search (5min) → L3 Response (10m)│ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────┬─────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    DATA LAYER (MongoDB Atlas M0)                             │
│                                                                             │
│   knowledgedocuments (63 docs)         users              conversations     │
│   ├─ Vector Search Index (1536-dim)    cloudaccounts      costdata          │
│   ├─ Full-Text Search Index (BM25)     recommendations    usermemories      │
│   └─ Compound indexes (provider+cat)                                        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Pipeline Stages in Detail

### Stage 1: Intent Classification
**File:** `server/src/services/ai/intentClassifier.ts`

Classifies user queries into 7 categories to route through the optimal sub-pipeline:

| Intent | Example | Route |
|--------|---------|-------|
| `cost_query` | "How much am I spending on RDS?" | HyDE → Hybrid Search → Cost Context |
| `optimization` | "Reduce my EC2 costs" | HyDE → Hybrid Search → Cost Context |
| `comparison` | "Compare S3 vs GCS pricing" | Query Decomposition → Multi-Query Search |
| `architecture` | "Should I use Lambda or ECS?" | Query Expansion → Hybrid Search |
| `general_cloud` | "What is a Reserved Instance?" | Query Expansion → Hybrid Search |
| `greeting` | "Hello" | Direct LLM (no RAG) |
| `off_topic` | "What's the weather?" | Direct LLM (redirect) |

**Approach:** Fast rule-based matching first (regex patterns, ~1ms), falls back to LLM classification for ambiguous queries (~500ms).

### Stage 2: Query Transformation
**File:** `server/src/services/ai/queryTransformer.ts`

Three strategies based on intent:

1. **HyDE (Hypothetical Document Embeddings)**: For `cost_query` and `optimization` intents. Generates a hypothetical 150-200 word answer using GPT-4.1-mini, then embeds THAT document for vector search. This bridges the semantic gap between short questions and long knowledge documents.

2. **Query Decomposition**: For `comparison` intents. Breaks "Compare S3 vs GCS" into `["AWS S3 storage pricing", "GCP Cloud Storage pricing"]` and searches each independently.

3. **Query Expansion**: For `architecture` and `general_cloud` intents. Adds domain-specific synonyms (e.g., "kubernetes" → also search "pod rightsizing autoscaling").

### Stage 3: Hybrid Search
**File:** `server/src/services/ai/vectorSearch.ts`

Combines two search methods and merges results:

- **Vector Search**: MongoDB Atlas `$vectorSearch` (cosine similarity on 1536-dim embeddings). Falls back to in-app cosine similarity if Atlas index unavailable.
- **Full-Text Search**: MongoDB Atlas `$search` (BM25/Lucene scoring on `title` + `content` fields). Catches exact-match queries that vector search misses (e.g., "EC2 t3.medium price").
- **Reciprocal Rank Fusion (RRF)**: Merges both ranked lists using `score = Σ 1/(k + rank)` where `k=60`. Documents appearing in both lists get boosted scores.

### Stage 4: Cross-Encoder Reranking
**File:** `server/src/services/ai/reranker.ts`

Takes top-20 hybrid results and reranks them by relevance using GPT-4.1-mini as a cross-encoder. The model scores each document 0-10 against the query. Returns top-5 most relevant documents.

**Fallback:** If API unavailable, uses original hybrid search ranking.

### Stage 5: Generation (Multi-Model Router)
**File:** `server/src/services/ai/modelRouter.ts`

Uses a 4-provider failover chain with automatic health tracking:

| Priority | Provider | Model | Speed | Cost |
|----------|----------|-------|-------|------|
| 1st | NVIDIA NIM | `meta/llama-3.1-70b-instruct` | ~200 tok/s | Free (40 RPM) |
| 2nd | Groq | `llama-3.3-70b-versatile` | ~500 tok/s | Free (30 RPM) |
| 3rd | OpenRouter Auto | Best free model | Variable | Free |
| 4th | OpenRouter Paid | `openai/gpt-4.1-mini` | ~100 tok/s | $0.40/1M |

Each provider has health tracking (failure count + 60s cooldown). Unhealthy providers are skipped. The router is completely transparent — the user never sees which model answered.

**File:** `server/src/routes/chat.ts`

Builds an intent-optimized system prompt with:
- Live infrastructure cost data (filtered by detected services)
- Reranked knowledge base context (with source citations)
- User memory context (preferences, budget, infrastructure facts from past conversations)
- Intent-specific response guidelines
- Platform navigation guide

Supports both standard JSON responses and SSE streaming.

### Stage 6: Memory Extraction
**File:** `server/src/services/ai/memoryService.ts`

After each conversation turn, the system asynchronously (non-blocking):
1. Analyzes the user message + AI response for extractable facts
2. Categories facts as: preference, infrastructure, budget, behavior, context
3. Stores them in the `UserMemory` MongoDB collection
4. Deduplicates against existing memories (substring matching)
5. Enforces a 50-memory-per-user limit (LRU eviction)
6. Auto-expires unused memories after 90 days (TTL index)

Before each new chat, memories are retrieved and injected into the system prompt.

---

## Knowledge Base

### Current State
- **63 documents** covering AWS (29), GCP (9), Azure (8), General (17)
- **Categories:** Pricing (44), Best Practice (15), Architecture (2), Benchmark (2)
- **Embedding Model:** OpenAI `text-embedding-3-small` (1536 dimensions)
- **Auto-sync:** New documents from codebase are detected and embedded on server startup
- **Admin API:** `POST /api/admin/kb/add`, `GET /api/admin/kb/list`, `DELETE /api/admin/kb/:id`

### Document Schema
```typescript
{
  category: 'pricing' | 'best-practice' | 'architecture' | 'benchmark',
  provider: 'aws' | 'gcp' | 'azure' | 'general',
  title: string,      // e.g., "AWS EC2 T3 Instance Pricing (us-east-1)"
  content: string,    // Detailed pricing data, benchmarks, best practices
  metadata: {
    service?: string,  // e.g., "EC2", "S3", "Cloud SQL"
    region?: string,   // e.g., "us-east-1"
    lastUpdated: Date,
    source: string,    // e.g., "AWS Pricing API"
  },
  embedding: number[], // 1536-dim vector (select: false by default)
}
```

### Search Indexes (MongoDB Atlas)
1. **`knowledge_vector_index`** — HNSW vector search on `embedding` field with filters on `provider`, `category`, `metadata.service`
2. **`knowledge_text_index`** — BM25 full-text search on `title` + `content` fields

---

## Caching Architecture

| Layer | What | TTL | Max Entries | Hit Rate |
|-------|------|-----|-------------|----------|
| L1 | Embedding vectors | 30 min | 1000 | ~90% |
| L2 | Hybrid search results | 5 min | 500 | ~60% |
| L3 | Full LLM responses | 10 min | 500 | ~30% |

All caches are in-memory `Map` with LRU eviction. No external cache service needed at current scale.

---

## API Endpoints

### Chat
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/chat` | Standard RAG chat (JSON response) |
| `POST` | `/api/chat/stream` | SSE streaming RAG chat |
| `GET` | `/api/chat/status` | Pipeline health & KB stats |
| `GET` | `/api/chat/conversations` | List user conversations |
| `GET` | `/api/chat/conversations/:id` | Get conversation detail |
| `DELETE` | `/api/chat/conversations/:id` | Delete conversation |

### Chat Response Format
```json
{
  "reply": "Your top 3 expensive services are...",
  "citations": ["AWS RDS MySQL Pricing", "AWS EC2 T3 Pricing"],
  "conversationId": "...",
  "pipeline": {
    "intent": "cost_query",
    "strategy": "hyde",
    "docsRetrieved": 4,
    "searchTimeMs": 3200
  }
}
```

### SSE Stream Events
```
data: {"type":"retrieval","intent":"cost_query","strategy":"hyde","docsRetrieved":4,"searchTimeMs":3200}
data: {"type":"citations","citations":["AWS RDS MySQL Pricing",...]}
data: {"type":"token","content":"Your "}
data: {"type":"token","content":"top "}
...
data: {"type":"done","conversationId":"...","pipeline":{...}}
```

---

## External Dependencies

| Service | Purpose | Env Variable | Cost |
|---------|---------|-------------|------|
| MongoDB Atlas (M0) | Database + Vector/Text Search + Memory | `MONGODB_URI` | Free |
| NVIDIA NIM | LLM (Llama 3.1 70B) — Primary | `NVIDIA_API_KEY` | Free |
| Groq | LLM (Llama 3.3 70B) — Ultra-fast fallback | `GROQ_API_KEY` | Free |
| OpenRouter Free | LLM Auto-router — Free fallback | `OPENROUTER_API_KEY` | Free |
| OpenRouter Paid | LLM (GPT-4.1-mini) — Last resort | `OPENROUTER_API_KEY` | ~$0.40/1M tokens |
| OpenAI (via OpenRouter) | Embeddings (text-embedding-3-small) | Same key | ~$0.02/1M tokens |

---

## Environment Variables

```env
MONGODB_URI=mongodb+srv://...
OPENROUTER_API_KEY=sk-or-v1-...
NVIDIA_API_KEY=nvapi-...
GROQ_API_KEY=gsk_...
JWT_SECRET=<random-string>
PORT=5001
FRONTEND_URL=http://localhost:3000
```

---

## Running Locally

```bash
# Backend
cd server
npm install
npx tsx src/scripts/seedKnowledgeBase.ts  # Seed knowledge base
npx tsx src/scripts/createSearchIndexes.ts # Create Atlas search indexes
npx tsx src/index.ts                       # Start server

# Frontend
cd ..
npm install
npm run dev
```

---

## Recommendation Engine Verification

All AI-generated recommendations pass through a verification step:

| Check | Description | Action on Failure |
|-------|-------------|-------------------|
| Savings ≤ Cost | Can't save more than you spend | Auto-fix to 30% savings |
| Projected ≥ 0 | Cost can't be negative | Auto-fix to 70% of current |
| Math Check | savings% matches savings/cost | Auto-correct percentage |
| Confidence ≥ 30 | Reject low-confidence | Reject recommendation |
| Positive Savings | Must identify actual savings | Reject recommendation |

## Future Enhancements (Planned)

1. **Infracost Integration** — Replace hardcoded pricing with real-time data from Infracost Cloud Pricing API (GraphQL)
2. **AWS Documentation MCP Server** — Integrate `awslabs.aws-documentation-mcp-server` for live AWS docs search
3. **Knowledge Ingestion API** — Admin endpoint to add/update/delete KB documents without code changes ✅ DONE
4. **Feedback Loop** — 👍/👎 on responses to identify retrieval failures
5. **Cohere Rerank API** — Upgrade from LLM-based to dedicated cross-encoder for better precision
6. **Memory Layer** — Cross-session personalization ✅ DONE
