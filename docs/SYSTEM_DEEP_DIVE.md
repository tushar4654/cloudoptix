# CloudOptix — Complete System Deep Dive

> Everything happening under the hood, file by file, request by request.  
> Last updated: June 6, 2026

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Authentication & Security Layer](#2-authentication--security-layer)
3. [Cloud Account Onboarding & Credential Encryption](#3-cloud-account-onboarding--credential-encryption)
4. [Cost Data Pipeline — How Numbers Reach the Dashboard](#4-cost-data-pipeline)
5. [Mock Data Generation Engine](#5-mock-data-generation-engine)
6. [How a Chat Message Flows (End-to-End)](#6-how-a-chat-message-flows-end-to-end)
7. [How Recommendations are Generated](#7-how-recommendations-are-generated)
8. [Stage 1: Intent Classifier](#8-stage-1-intent-classifier)
9. [Stage 2: Query Transformer](#9-stage-2-query-transformer)
10. [Stage 3: Hybrid Search (Vector + BM25)](#10-stage-3-hybrid-search)
11. [Stage 4: Cross-Encoder Reranking](#11-stage-4-cross-encoder-reranking)
12. [Stage 5: Model Router (4-Provider Failover)](#12-stage-5-model-router)
13. [Stage 6: Memory Layer](#13-stage-6-memory-layer)
14. [Stage 7: Verifier Agent (Critic Pattern)](#14-stage-7-verifier-agent)
15. [Knowledge Base & Live Pricing Sync](#15-knowledge-base--live-pricing-sync)
16. [AWS Documentation Bridge](#16-aws-documentation-bridge)
17. [Scheduled Tasks (Cron)](#17-scheduled-tasks)
18. [Caching Architecture](#18-caching-architecture)
19. [Frontend Architecture](#19-frontend-architecture)
20. [Admin Dashboard & API](#20-admin-dashboard--api)
21. [Security Hardening](#21-security-hardening)
22. [File Map — Every File and What It Does](#22-file-map)
23. [Environment Variables](#23-environment-variables)
24. [API Endpoints — Full Reference](#24-api-endpoints)
25. [Deployment Architecture (Vercel)](#25-deployment-architecture)
26. [What's Weak and How to Improve It](#26-whats-weak-and-how-to-improve-it)

---

## 1. Architecture Overview

CloudOptix is a **full-stack Next.js + Express** application with a RAG-powered AI engine.

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Next.js 16)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐   │
│  │ Dashboard │ │  Recs    │ │ Services │ │  AI ChatBot  │   │
│  │ (Charts) │ │ (Cards)  │ │ (Table)  │ │  (Streaming) │   │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬───────┘   │
│       │             │            │               │           │
│  ┌────▼─────────────▼────────────▼───────────────▼────────┐ │
│  │                  API Client (Axios)                     │ │
│  │    JWT Token auto-attached via interceptor               │ │
│  └─────────────────────────┬──────────────────────────────┘ │
└────────────────────────────┼────────────────────────────────┘
                             │ HTTP/SSE
┌────────────────────────────▼────────────────────────────────┐
│                    BACKEND (Express.js)                       │
│  ┌─────────────┐ ┌─────────────┐ ┌──────────────────────┐  │
│  │   Helmet     │ │    CORS     │ │   Rate Limiters      │  │
│  │  (Security)  │ │  (Origin)   │ │  Auth: 10/15min      │  │
│  └──────┬──────┘ └──────┬──────┘ │  General: 200/15min   │  │
│         │               │         │  Chat: 20/min          │  │
│  ┌──────▼───────────────▼─────────▼──────────────────────┐  │
│  │                  JWT Auth Middleware                    │  │
│  └──────┬─────────────────────────────────────────┬──────┘  │
│         │                                         │          │
│  ┌──────▼──────┐  ┌──────────────┐  ┌─────────────▼───────┐│
│  │ Cost Routes │  │ Rec Routes   │  │ Chat Routes (RAG)   ││
│  │ /api/costs  │  │ /api/recs    │  │ /api/chat/stream    ││
│  └──────┬──────┘  └──────┬───────┘  └─────────┬───────────┘│
│         │                │                     │             │
│  ┌──────▼────────────────▼─────────────────────▼───────────┐│
│  │              AI Services Layer                           ││
│  │ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ││
│  │ │Intent  │ │Query   │ │Vector  │ │Model   │ │Verifier│ ││
│  │ │Classif.│ │Transf. │ │Search  │ │Router  │ │Agent   │ ││
│  │ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ ││
│  └─────────────────────────┬───────────────────────────────┘│
│                            │                                 │
│  ┌─────────────────────────▼───────────────────────────────┐│
│  │              MongoDB Atlas                               ││
│  │ ┌───────┐ ┌──────────┐ ┌────────┐ ┌────────┐ ┌───────┐ ││
│  │ │Users  │ │CloudAccts│ │KBDocs  │ │Recs    │ │Memory │ ││
│  │ │(bcrypt│ │(AES-256) │ │(embed) │ │(AI gen)│ │(facts)│ ││
│  │ └───────┘ └──────────┘ └────────┘ └────────┘ └───────┘ ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

### Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | Next.js 16.1.6 (App Router) | SSR, file-based routing |
| Styling | CSS Variables + Tailwind-like utilities | Dark glassmorphism theme |
| Charts | Recharts | Spend trends, cloud distribution |
| Icons | Lucide React | 50+ icons across UI |
| Backend | Express.js + TypeScript | REST API + SSE streaming |
| Database | MongoDB Atlas (M0 free tier) | Documents, vector search |
| AI Models | NVIDIA NIM → Groq → OpenRouter | 4-provider failover |
| Embeddings | OpenAI text-embedding-3-small | 1536-dim vectors |
| Auth | JWT (7-day) + bcrypt (12 rounds) | Stateless authentication |
| Encryption | AES-256-GCM | Cloud credential storage |
| Deployment | Vercel (frontend + serverless) | Auto-deploy from GitHub |

---

## 2. Authentication & Security Layer

### Login Flow (step by step)

```
User clicks "Sign In" on /login
    │
    ▼ POST /api/auth/login { email, password }
    │
    ▼ [auth.ts] Rate limiter: 10 requests per 15 minutes
    │
    ▼ Normalize email: email.toLowerCase().trim()
    │
    ▼ Find user in MongoDB: User.findOne({ email })
    │   ├── Not found → 401 "Invalid credentials" (no user enumeration)
    │   └── Found → continue
    │
    ▼ bcrypt.compare(password, user.password)
    │   ├── Mismatch → 401 "Invalid credentials"
    │   └── Match → continue
    │
    ▼ jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' })
    │
    ▼ Response: { token, user: { id, email, name, company } }
    │
    ▼ [Frontend] localStorage.setItem('token', token)
    │
    ▼ [AuthContext] setUser(user) → isAuthenticated = true
    │
    ▼ router.push('/') → Dashboard loads
```

### Token Lifecycle

```
Every API call:
    │
    ▼ [api.ts] Axios interceptor adds Authorization header
    │   request.headers['Authorization'] = `Bearer ${localStorage.token}`
    │
    ▼ [auth middleware] Extracts token → jwt.verify(token, JWT_SECRET)
    │   ├── Expired/Invalid → 401 "Invalid token"
    │   └── Valid → decoded.userId
    │
    ▼ User.findById(decoded.userId)
    │   ├── Not found → 401 "User not found"
    │   └── Found → req.user = user, req.userId = user.id
    │
    ▼ next() → route handler executes
```

### Security Headers (Helmet + Vercel)

| Header | Value | Purpose |
|--------|-------|---------|
| `X-Content-Type-Options` | `nosniff` | Prevent MIME-type sniffing |
| `X-Frame-Options` | `DENY` | Block iframe embedding (clickjacking) |
| `X-DNS-Prefetch-Control` | `off` | Privacy: disable DNS prefetch |
| `X-Download-Options` | `noopen` | IE: prevent auto-open downloads |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit referer data sent |
| `X-XSS-Protection` | `0` | Disabled (modern CSP preferred) |

### Password Security

- **Hashing:** bcrypt with 12 salt rounds (exceeds OWASP minimum of 10)
- **Server validation:** `password.length >= 6` (enforced both client + server)
- **Email validation:** Regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` server-side
- **Email normalization:** `.toLowerCase().trim()` prevents duplicate accounts

---

## 3. Cloud Account Onboarding & Credential Encryption

### Onboarding Flow

```
User navigates to /onboarding
    │
    ▼ Selects provider: AWS | GCP | Azure
    │
    ▼ Enters credentials:
    │   AWS: { accessKeyId, secretAccessKey, region }
    │   GCP: { serviceAccountKey (JSON), projectId }
    │   Azure: { clientId, clientSecret, tenantId, subscriptionId }
    │
    ▼ POST /api/accounts { provider, name, credentials }
    │
    ▼ [accounts.ts] encryptCredentials(credentials)
    │   │
    │   ▼ [encryption.ts] AES-256-GCM encryption:
    │       1. Get ENCRYPTION_KEY from env (64-char hex = 32 bytes)
    │       2. Generate random 16-byte IV (Initialization Vector)
    │       3. Create cipher: crypto.createCipheriv('aes-256-gcm', key, iv)
    │       4. Encrypt JSON.stringify(credentials) → ciphertext
    │       5. Get 16-byte auth tag (tamper detection)
    │       6. Return: iv(32hex) + authTag(32hex) + ciphertext
    │       Total: 64 chars prefix + variable ciphertext
    │
    ▼ Test connection (provider-specific):
    │   AWS: costExplorer.testConnection(encrypted) → calls AWS STS GetCallerIdentity
    │   GCP: bigquery.testConnection(encrypted) → validates service account
    │   Azure: costManagement.testConnection(encrypted) → checks subscription
    │
    ▼ Save to MongoDB:
        CloudAccount.create({
          userId, provider, name,
          encryptedCredentials,  // AES-256-GCM encrypted blob
          status: 'connected',
          metadata: { isMock: false }
        })
```

### Demo Account Setup (Mock Mode)

```
POST /api/accounts/setup-demo
    │
    ▼ Creates 3 mock accounts with dummy encrypted credentials:
    │   ├── "Mock AWS Account" { isMock: true }
    │   ├── "Mock GCP Account" { isMock: true }
    │   └── "Mock Azure Account" { isMock: true }
    │
    ▼ When costs are fetched for mock accounts:
        account.metadata.isMock === true
        → Uses generateMockData() instead of real API calls
        → No AWS/GCP/Azure credentials needed
```

---

## 4. Cost Data Pipeline

### How numbers reach the dashboard (complete flow)

```
User loads Dashboard (/)
    │
    ▼ [page.tsx] useEffect → costsApi.getSummary({ startDate, endDate })
    │
    ▼ GET /api/costs/summary?startDate=2026-05-07&endDate=2026-06-06
    │
    ▼ [costs.ts] Find all connected CloudAccounts for this user
    │
    ▼ For EACH account:
    │   ├── Is it a mock account? (account.metadata.isMock === true)
    │   │   ├── YES: getMockDataFromJSON(provider, startDate, endDate)
    │   │   │   │
    │   │   │   ▼ Try reading static JSON: data/mockCURData.json
    │   │   │   │   ├── File exists + has data for date range → use it
    │   │   │   │   └── File missing or stale → generate dynamically
    │   │   │   │
    │   │   │   ▼ Dynamic generation: generateData(provider, start-30d, end)
    │   │   │       → Iterate day by day
    │   │   │       → For each service×usageType: calculate baseCost
    │   │   │       → Apply 5% monthly growth multiplier
    │   │   │       → Apply 30% weekend dip
    │   │   │       → Return CURCostItem[]
    │   │   │
    │   │   └── Sum all items → currentMonth cost for this provider
    │   │
    │   └── NO (real account):
    │       ├── AWS: curService.getDailyCosts(encrypted, start, end)
    │       │   → Reads S3 CUR report (Cost & Usage Report)
    │       │   → FREE alternative to Cost Explorer API ($0.01/request)
    │       ├── GCP: bigquery.getDailyCosts(encrypted, start, end)
    │       │   → Queries billing export in BigQuery
    │       └── Azure: costManagement.getDailyCosts(encrypted, start, end)
    │           → Calls Azure Cost Management REST API
    │
    ▼ Also calculate previous period (same length, immediately before):
    │   Previous period = [start - N days, start - 1 day]
    │
    ▼ Calculate trend:
    │   trend = ((current - previous) / previous) * 100
    │   Guard: if previous === 0, trend = 0 (prevents NaN)
    │
    ▼ Response:
        {
          totalMonthly: 22274.28,
          previousMonthly: 23893.94,
          trend: -6.78,             // ← "-6.8% vs previous period"
          providers: [
            { provider: "aws",   name: "Mock AWS Account",   currentMonth: 9135.62, lastMonth: 9800.00 },
            { provider: "gcp",   name: "Mock GCP Account",   currentMonth: 6222.99, lastMonth: 6674.79 },
            { provider: "azure", name: "Mock Azure Account",  currentMonth: 6915.67, lastMonth: 7419.15 }
          ]
        }
```

### Daily Cost Trend (Spending Chart)

```
GET /api/costs/daily?startDate=...&endDate=...
    │
    ▼ For each account → fetch daily cost items
    │
    ▼ Aggregate by date:
    │   { date: "2026-05-07", aws: 305.12, gcp: 207.43, azure: 230.52, total: 743.07 }
    │
    ▼ Sort by date ascending
    │
    ▼ Add forecast (linear regression on last 7 days):
        forecastDays = 7
        For each future day:
          forecast = lastDayTotal + (dailyGrowthRate * daysAhead)
```

### Service Cost Breakdown

```
GET /api/costs/services
    │
    ▼ Aggregate all cost items by service+provider
    │
    ▼ Sort by cost descending
    │
    ▼ Response: 40 line items with service name, provider, cost, percentage
```

---

## 5. Mock Data Generation Engine

**File:** `server/src/utils/generateMockData.ts` (178 lines)

### How mock costs are calculated

The mock data generator creates realistic-looking cloud cost data using deterministic algorithms:

```
For each provider (AWS, GCP, Azure):
    For each day in the date range:
        For each service:
            For each usage type:
                │
                ▼ Calculate baseCost based on service category:
                │   Compute/VMs:    $15-22/day + $5 per sub-service
                │   Database/SQL:   $25-28/day + $8 per sub-service  
                │   Storage:        $5-10/day  + $2 per sub-service
                │   Kubernetes:     $30-32/day
                │   Other (Lambda): $3-7/day
                │
                ▼ Apply monthly growth: baseCost × (1 + 0.05 × monthsElapsed)
                │   → 5% month-over-month growth simulates organic scaling
                │
                ▼ Apply weekend dip: × 0.7 on Sat/Sun
                │   → Simulates reduced batch/dev workloads on weekends
                │
                ▼ Round to 2 decimals → push to results
```

### Provider Service Catalog

| Provider | Services | Usage Types per Service |
|----------|----------|----------------------|
| **AWS** | EC2, RDS, S3, Lambda, CloudFront, DynamoDB, EKS | 4, 3, 3, 2, 1, 2, 1 = **16 types** |
| **GCP** | Compute Engine, Cloud SQL, Cloud Storage, GKE, Cloud Functions, BigQuery | 3, 2, 2, 1, 2, 2 = **12 types** |
| **Azure** | VMs, SQL DB, Storage, Functions, AKS, App Service, Cosmos DB | 3, 2, 2, 2, 1, 1, 1 = **12 types** |

**Total:** 40 unique service×type combinations across all providers.

### Static vs. Dynamic Mode

```
getMockDataFromJSON(provider, startDate, endDate)
    │
    ├── Try: Read data/<provider>Data.json
    │   ├── Has data for requested dates → return filtered
    │   └── No data for dates (Vercel doesn't write to disk)
    │
    └── Fallback: generateData(provider, start-30d, end)
        → Dynamic generation, always fresh
        → Start 30 days early so growth multiplier produces realistic values
```

---

## 6. How a Chat Message Flows (End-to-End)

When a user types "How can I reduce my EC2 costs?" in the chatbot:

```
User types message in ChatBot.tsx
    │
    ▼ POST /api/chat/stream  (with JWT token)
    │
    ▼ [chat.ts] buildEnhancedPrompt(userId, message)
    │
    ├── Step 0: MEMORY RETRIEVAL
    │   └── memoryService.retrieveMemories(userId)
    │       → Queries MongoDB `usermemories` collection
    │       → Returns: "User prefers AWS, budget is $5000"
    │       → Injected into system prompt
    │
    ├── Step 1: INTENT CLASSIFICATION  (~1ms for rules, ~500ms for LLM)
    │   └── intentClassifier.classifyIntent(message)
    │       → Rule-based regex first: /reduce|save|optim/ → "optimization"
    │       → If ambiguous: calls LLM for classification
    │       → Returns: { intent: "optimization", entities: { providers: ["aws"], services: ["EC2"] } }
    │
    ├── Step 2: QUERY TRANSFORMATION  (~500ms)
    │   └── queryTransformer.transformQuery(message, classification)
    │       → Intent is "optimization" → uses HyDE strategy
    │       → Calls LLM: "Write a 150-word pricing document about AWS EC2 optimization"
    │       → Gets hypothetical document with specific pricing data
    │       → Returns: [hydeDocument, originalQuery] — TWO queries to search with
    │
    ├── Step 3: HYBRID SEARCH  (~1-3s)
    │   └── vectorSearch.searchKnowledgeBase(query, options)
    │       → Generates embedding of each query (1536-dim)
    │       → Runs IN PARALLEL:
    │           ├── Vector Search: MongoDB $vectorSearch (cosine similarity)
    │           └── Text Search: MongoDB $search (BM25 keyword matching)
    │       → Reciprocal Rank Fusion merges both lists
    │       → Returns top-20 merged results
    │
    ├── Step 4: RERANKING  (~500ms)
    │   └── reranker.rerank(query, results)
    │       → LLM scores each document 0-10 against the query
    │       → Returns top-5 most relevant documents
    │
    ├── Step 5: PROMPT CONSTRUCTION
    │   └── Combines into system prompt:
    │       ├── Live infrastructure data (from MongoDB)
    │       ├── Retrieved KB documents (with citations)
    │       ├── User memories (preferences, budget)
    │       ├── Platform navigation guide
    │       └── Intent-specific response guidelines
    │
    └── Step 6: GENERATION via Model Router
        └── modelRouter.streamChat(messages, callbacks)
            → Tries providers: NVIDIA NIM → Groq → OpenRouter Free → Paid
            → Streams tokens via SSE: data: {"type":"token","content":"Your "}
            → When done: saves conversation to MongoDB

    ▼ ASYNC (after response sent, non-blocking):
    └── memoryService.extractAndStoreMemories(userId, message, response)
        → LLM extracts important facts
        → Stores/deduplicates in MongoDB usermemories
```

### SSE Stream Events

```
data: {"type":"retrieval","intent":"optimization","strategy":"hyde","docsRetrieved":4,"searchTimeMs":2100}
data: {"type":"citations","citations":["AWS EC2 T3 Pricing","AWS EC2 Reserved Instance Savings"]}
data: {"type":"token","content":"Based "}
data: {"type":"token","content":"on "}
...
data: {"type":"done","conversationId":"...","pipeline":{"model":"llama-3.3-70b-versatile","provider":"groq"}}
```

---

## 7. How Recommendations are Generated

When the user clicks "Generate AI Recommendations":

```
POST /api/recommendations/generate
    │
    ▼ Delete all existing recommendations for this user
    ▼ Clear in-memory caches
    │
    ├── gatherServiceCostData(userId)
    │   → Find all connected CloudAccounts
    │   → For each account: fetch 60 days of cost data
    │   → Aggregate by service+provider
    │   → Compute utilization metrics per service:
    │       ├── Compute: CPU 15-55%, Memory 20-65%
    │       ├── Database: CPU 25-75%, Memory 40-80%
    │       ├── Storage: CPU 5-20%, Memory 10-30%
    │       └── Network: CPU 10-40%, Memory 15-40%
    │   → Returns: { services: [...], totalCost: 22274.28 }
    │
    ├── For each of top-8 services (in batches of 3, parallel):
    │   └── generateRAGRecommendation(service)
    │       │
    │       ├── buildSearchQueries(service)
    │       │   → 2-4 targeted queries based on service type + utilization
    │       │
    │       ├── multiQuerySearch(queries, { provider, limit: 5 })
    │       │   → Hybrid search → 3-8 relevant KB documents
    │       │
    │       ├── LLM Call (chain-of-thought, temp 0.3):
    │       │   → System: "You are a cloud cost expert. Use THESE FACTS..."
    │       │   → User: service details + KB context + few-shot example
    │       │   → Returns: { reasoning_chain: [...], recommendation: {...} }
    │       │
    │       ├── Quick Sanity Check (rule-based, instant):
    │       │   ├── savingsPercent > 90% → REJECT
    │       │   ├── projectedCost < 5% of current → REJECT
    │       │   └── rightsizing > 70% savings → REJECT
    │       │
    │       ├── LLM Verifier Agent (Critic Pattern):
    │       │   → Separate LLM checks pricing accuracy, feasibility, hallucination
    │       │   → Score 0-100, must score ≥ threshold to pass
    │       │
    │       └── Math Verification:
    │           → savings ≤ currentCost
    │           → projectedCost ≥ 0
    │           → savingsPercent matches savings/cost math
    │           → projectedCost + savings ≈ currentCost
    │           → confidence ≥ 30
    │           → savings > 0
    │
    └── Save verified recommendations to MongoDB
        → Deduplication: same service+type won't appear twice
```

---

## 8. Stage 1: Intent Classifier

**File:** `server/src/services/ai/intentClassifier.ts` (192 lines)

### Two-Phase Classification

**Phase 1 — Rule-based (< 1ms):**
```
/how much|spending|cost|bill/ → cost_query (0.9)
/optim|reduce|save|lower/     → optimization (0.9)
/compare|vs\.?|versus/         → comparison (0.9)
/should i use|best practice/   → architecture (0.85)
/^(hi|hello|hey)/              → greeting (0.95)
```

**Phase 2 — LLM-based (only if rules fail, ~500ms):**
- Few-shot prompt with GPT-4.1-mini
- Returns: `{ intent, confidence, entities: { providers, services, metrics } }`

### 7 Intents

| Intent | Example | Pipeline Route |
|--------|---------|----------------|
| `cost_query` | "How much am I spending on RDS?" | HyDE → Hybrid Search → Cost Context |
| `optimization` | "Reduce my EC2 costs" | HyDE → Hybrid Search → Cost Context |
| `comparison` | "Compare S3 vs GCS pricing" | Query Decomposition → Multi-Query Search |
| `architecture` | "Should I use Lambda or ECS?" | Query Expansion → Hybrid Search |
| `general_cloud` | "What is a Reserved Instance?" | Query Expansion → Hybrid Search |
| `greeting` | "Hello" | Direct LLM (skip RAG) |
| `off_topic` | "What's the weather?" | Direct LLM (redirect) |

---

## 9. Stage 2: Query Transformer

**File:** `server/src/services/ai/queryTransformer.ts` (263 lines)

### HyDE (Hypothetical Document Embeddings)

This is the most important search technique:

**Problem:** User query "reduce EC2 costs" is 3 words. Knowledge documents are 200+ words with specific pricing data. Vector search returns low-quality results.

**Solution:**
1. Ask LLM to write a 150-200 word hypothetical answer (with pricing data)
2. Embed that document instead of the short query
3. This document is semantically much closer to the actual KB documents
4. Search with BOTH the HyDE doc AND the original query

### Strategy Selection

| Intent | Strategy | What It Does |
|--------|----------|-------------|
| `cost_query` / `optimization` | **HyDE** | Generate hypothetical answer → embed for search |
| `comparison` | **Decomposition** | "S3 vs GCS" → ["AWS S3 pricing", "GCP Cloud Storage pricing"] |
| `architecture` | **Expansion** | Add domain synonyms: "kubernetes" → also "pod rightsizing" |
| `general_cloud` | **Expansion** | Add provider+service context |
| `greeting` / `off_topic` | **Passthrough** | Use original query as-is |

---

## 10. Stage 3: Hybrid Search

**File:** `server/src/services/ai/vectorSearch.ts` (417 lines)

### Two Search Methods Running in Parallel

**Vector Search (Semantic):**
```
Query → generateEmbedding() → 1536-dim vector
        → MongoDB $vectorSearch (HNSW index, cosine similarity)
        → Returns top-N documents with cosine scores
```

**Full-Text Search (Keyword/BM25):**
```
Query → MongoDB $search (Lucene BM25)
        → Searches title + content fields
        → Returns top-N documents with BM25 scores
```

### Reciprocal Rank Fusion (RRF)

```
For each document appearing in either list:
    score = Σ 1/(k + rank)    where k = 60

Documents in BOTH lists get boosted scores.
```

### Embedding Model

- **Model:** `text-embedding-3-small` (OpenAI, via OpenRouter)
- **Dimensions:** 1536
- **Cost:** ~$0.02 per 1M tokens
- **Fallback:** Deterministic hash-based embedding if no API key

---

## 11. Stage 4: Cross-Encoder Reranking

**File:** `server/src/services/ai/reranker.ts`

Takes top-20 hybrid results and uses LLM as a cross-encoder:

```
For each document:
    LLM scores relevance 0-10 against the original query

Returns top-5 highest-scored documents
```

**Fallback:** If reranker API fails, original hybrid search ranking is used.

---

## 12. Stage 5: Model Router (4-Provider Failover)

**File:** `server/src/services/ai/modelRouter.ts` (309 lines)

### Provider Chain

| Priority | Provider | Model | Speed | Cost |
|----------|----------|-------|-------|------|
| 1st | NVIDIA NIM | `meta/llama-3.1-70b-instruct` | ~200 tok/s | Free (40 RPM) |
| 2nd | Groq | `llama-3.3-70b-versatile` | ~500 tok/s | Free (30 RPM) |
| 3rd | OpenRouter Free | `openrouter/auto` | Variable | Free |
| 4th | OpenRouter Paid | `openai/gpt-4.1-mini` | ~100 tok/s | $0.40/1M |

### Health Tracking

```typescript
{ failures: number, lastFailure: timestamp }
// After 3 failures → provider marked "unhealthy" → skipped
// After 60 seconds → cooldown expires → provider retried
// On success → failures reset to 0
```

### Failover is invisible to the user

If NVIDIA returns a 500, Groq picks up in ~200ms. The user just sees their answer.

---

## 13. Stage 6: Memory Layer

**Files:** `UserMemory.ts` model + `memoryService.ts` service

### Memory Schema

```typescript
{
  userId: string,
  fact: "User prefers AWS over other providers",
  category: 'preference' | 'infrastructure' | 'budget' | 'behavior' | 'context',
  confidence: 0.8,     // Increases with repeated confirmation
  usageCount: 0,       // How many times retrieved
  lastUsed: Date,       // TTL: auto-deletes after 90 days unused
}
```

### Lifecycle

1. **Before each chat:** Retrieve top-10 memories by usage count → inject into system prompt
2. **After each chat (async):** LLM extracts facts → deduplicates → stores new ones
3. **Auto-cleanup:** TTL (90 days unused) + LRU (max 50 memories per user)

---

## 14. Stage 7: Verifier Agent (Critic Pattern)

**File:** `server/src/services/ai/verifierAgent.ts`

```
Generator LLM (temp 0.3) → Raw Recommendation
    │
    ▼ Quick Sanity Check (rule-based, instant)
    │   ├── savingsPercent > 90% → REJECT
    │   ├── projectedCost < 5% of current → REJECT
    │   └── rightsizing > 70% savings → REJECT
    │
    ▼ LLM Verifier Agent (temp 0.1, separate prompt)
    │   Checks: PRICING accuracy, FEASIBILITY, REASONING, HALLUCINATION
    │   Returns: { verified, score 0-100, issues[] }
    │
    ▼ Math Verification (deterministic)
    │   savings ≤ cost, projected ≥ 0, math consistency
    │
    ▼ Save to MongoDB (with verifier score as confidence)
```

---

## 15. Knowledge Base & Live Pricing Sync

### Current KB State

| Metric | Value |
|--------|-------|
| Total Documents | 63 |
| AWS Docs | 29 |
| GCP Docs | 9 |
| Azure Docs | 8 |
| General Docs | 17 |
| Embedding Model | text-embedding-3-small (1536-dim) |

### Live AWS Pricing Sync

**File:** `server/src/services/ai/pricingSync.ts`

Fetches real pricing from `pricing.us-east-1.amazonaws.com` (free, no auth):

| Service | What We Sync |
|---------|-------------|
| `AmazonEC2` | T3/M5/C5/R5/M6i/C6i instance families |
| `AmazonRDS` | MySQL/PostgreSQL/Aurora (db.t3/m5/r5) |
| `AmazonS3` | Standard/IA/Glacier/Intelligent-Tiering |

Triggered: Weekly via cron (Sunday 3 AM UTC) or manually via admin API.

---

## 16. AWS Documentation Bridge

**File:** `server/src/services/ai/awsDocsBridge.ts`

Searches official AWS documentation via HTTP scraping:
- Curated URL lists for common topics
- Keyword matching → fetch HTML → strip to text
- 1-hour cache to avoid repeated requests
- Can add fetched docs to KB via admin API

---

## 17. Scheduled Tasks

**File:** `server/src/services/scheduledTasks.ts`

| Schedule | Task | What It Does |
|----------|------|-------------|
| Daily 2 AM UTC | Recommendation Freshness | Checks for stale (>7 day) recommendations |
| Sunday 3 AM UTC | AWS Pricing Sync | Fetches live pricing from AWS Bulk API |
| 1st of month 4 AM UTC | KB Freshness | Syncs new docs from codebase to MongoDB |

Visible in `/health` endpoint: `scheduler.active: true`.

---

## 18. Caching Architecture

```
L0: Intent Classification Cache (10min)
    → Identical queries skip classification

L1: Embedding Cache (30min, max 1000)
    → Same text → same vector, no API call

L2: Search Results Cache (5min, max 500)
    → Same query+filters → same results

L3: Response Cache (10min)
    → Identical messages → cached response
```

| Layer | TTL | Max Entries | Hit Rate |
|-------|-----|-------------|----------|
| L0 Intent | 10 min | Unbounded | ~80% |
| L1 Embedding | 30 min | 1000 | ~90% |
| L2 Search | 5 min | 500 | ~60% |
| L3 Response | 10 min | Unbounded | ~30% |

All caches are in-memory `Map` objects. No Redis needed at current scale.

---

## 19. Frontend Architecture

### Component Hierarchy

```
RootLayout (layout.tsx)
  └── AuthProvider (AuthContext.tsx)
      └── AppShell (AppShell.tsx)
          ├── Sidebar (Sidebar.tsx)
          │   ├── Logo (CloudOptix brand image)
          │   ├── Navigation Links
          │   ├── Savings Widget (projected monthly savings)
          │   └── User Profile + Logout
          │
          ├── Main Content Area (route-based)
          │   ├── / → Dashboard (page.tsx)
          │   │   ├── KPI Cards (Total Spend, Savings, Resources, Recs)
          │   │   ├── SpendTrend (Recharts AreaChart)
          │   │   ├── CloudBreakdown (Recharts PieChart)
          │   │   ├── Top Recommendations preview
          │   │   ├── Cost Anomalies
          │   │   └── Resource Explorer (sortable table)
          │   │
          │   ├── /recommendations → AI Recommendations
          │   │   ├── Summary Cards
          │   │   ├── AI Insights Panel (expandable)
          │   │   ├── Filter/Sort controls
          │   │   └── Recommendation Cards (expandable, with steps)
          │   │
          │   ├── /services → Service Cost Breakdown
          │   │   └── /services/[service] → Service Detail
          │   │       └── UtilizationMetrics (circular gauges + trend charts)
          │   │
          │   ├── /resources → Resource Inventory
          │   │   └── /resources/[id] → Resource Detail
          │   │
          │   ├── /kubernetes → K8s Namespace Costs
          │   ├── /commitments → RI/Savings Plan Tracking
          │   ├── /budgets → Budget Management & Alerts
          │   ├── /codebase → Repository Analysis
          │   ├── /onboarding → Cloud Account Wizard
          │   ├── /settings → User Settings
          │   ├── /help → Help & Support
          │   ├── /chat → Full-page Chat Interface
          │   └── /admin → Admin Dashboard (NEW)
          │
          └── ChatBot (floating, bottom-right)
              ├── Streaming token display
              ├── Citation badges
              └── Conversation history
```

### API Client Architecture

**File:** `src/lib/api.ts`

```typescript
// Base configuration
const API_URL = process.env.NEXT_PUBLIC_API_URL || 
  (production ? "" : "http://localhost:5001");

// Axios interceptor adds JWT token to every request
axios.interceptors.request → Authorization: Bearer <token>

// Available API namespaces:
authApi        → login, register, getCurrentUser
accountsApi    → getAll, create, setupDemo, sync, getCostData
costsApi       → getSummary, getDaily, getServices
recommendationsApi → getAll, generate, getAnomalies, getResources
chatApi        → send, getStatus, getConversations
adminApi       → getKBOverview, listDocs, addDoc, deleteDoc, syncKB
```

---

## 20. Admin Dashboard & API

### Backend API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/admin/kb` | KB overview (counts by provider/category, freshness) |
| GET | `/api/admin/kb/list` | List all docs (filterable by provider/category) |
| POST | `/api/admin/kb/add` | Add/update doc with auto-embedding generation |
| DELETE | `/api/admin/kb/:id` | Delete a KB document |
| POST | `/api/admin/kb/sync` | Force sync (add new docs from codebase) |
| POST | `/api/admin/kb/sync-pricing` | Fetch live AWS pricing, update KB |
| POST | `/api/admin/kb/search-docs` | Search AWS docs, optionally add to KB |

### Admin Dashboard Features

The `/admin` page provides:

1. **System Health** — Server status, MongoDB connection, AI provider health
2. **Knowledge Base Manager** — View, add, delete, sync KB documents
3. **User Management** — View registered users and their accounts
4. **Recommendation Stats** — Generation counts, verification pass rates
5. **AI Pipeline Monitor** — Model router health, provider failover logs

---

## 21. Security Hardening

### Audit Results (June 2026)

| Check | Status | Details |
|-------|--------|---------|
| Password Hashing | ✅ | bcrypt 12 rounds |
| JWT Secret | ✅ | No hardcoded fallback |
| Credential Encryption | ✅ | AES-256-GCM with random IV |
| CORS | ✅ | Explicit origin (not wildcard) |
| Security Headers | ✅ | Helmet + Vercel headers |
| Rate Limiting | ✅ | Auth: 10/15min, General: 200/15min |
| Input Validation | ✅ | Email regex + password length server-side |
| No XSS | ✅ | No dangerouslySetInnerHTML or eval |
| No NoSQL Injection | ✅ | No $where or raw query operators |
| Credentials excluded | ✅ | .select('-encryptedCredentials') |
| Error messages | ✅ | Generic "Invalid credentials" (no enumeration) |

---

## 22. File Map

### Backend (`server/src/`)

| File | Lines | Purpose |
|------|-------|---------| 
| `index.ts` | ~115 | Express server, helmet, CORS, rate limiters, route registration |
| **Routes** | | |
| `routes/auth.ts` | ~165 | Login, register (with validation), JWT management |
| `routes/chat.ts` | ~500 | Chat API (standard + streaming), full RAG pipeline |
| `routes/recommendations.ts` | ~510 | Recommendation generation, anomalies, resources |
| `routes/costs.ts` | ~660 | Cost aggregation, daily trends, service breakdown |
| `routes/accounts.ts` | ~290 | Cloud account CRUD with AES-256-GCM encryption |
| `routes/kubernetes.ts` | ~100 | K8s namespace cost data |
| `routes/admin.ts` | ~170 | KB management (add/list/delete/sync/pricing) |
| **AI Services** | | |
| `services/ai/modelRouter.ts` | ~310 | 4-provider failover chain |
| `services/ai/intentClassifier.ts` | ~192 | Rule-based + LLM intent classification |
| `services/ai/queryTransformer.ts` | ~263 | HyDE, decomposition, expansion strategies |
| `services/ai/vectorSearch.ts` | ~417 | Hybrid search (vector + BM25 + RRF) |
| `services/ai/reranker.ts` | ~100 | Cross-encoder reranking via LLM |
| `services/ai/embeddings.ts` | ~166 | Embedding generation with cache |
| `services/ai/recommendations.ts` | ~474 | RAG recommendation engine with verification |
| `services/ai/verifierAgent.ts` | ~200 | Critic Pattern verification |
| `services/ai/memoryService.ts` | ~190 | Mem0-style memory layer |
| `services/ai/knowledgeBase.ts` | ~2074 | 63 curated pricing documents |
| `services/ai/knowledgeSyncService.ts` | ~210 | Auto-sync KB on startup |
| `services/ai/pricingSync.ts` | ~300 | Live AWS pricing via Bulk API |
| `services/ai/awsDocsBridge.ts` | ~200 | AWS documentation search |
| **Models** | | |
| `models/User.ts` | ~54 | User schema (bcrypt 12 rounds) |
| `models/CloudAccount.ts` | ~60 | Cloud account (AES-256 encrypted creds) |
| `models/Recommendation.ts` | ~50 | AI-generated recommendations |
| `models/KnowledgeDocument.ts` | ~40 | KB documents with 1536-dim embeddings |
| `models/UserMemory.ts` | ~35 | User memory facts (TTL + usage) |
| `models/Conversation.ts` | ~30 | Chat conversation history |
| **Config** | | |
| `config/database.ts` | ~20 | MongoDB Atlas connection |
| `config/encryption.ts` | ~65 | AES-256-GCM encrypt/decrypt |
| `middleware/auth.ts` | ~52 | JWT verification middleware |

### Frontend (`src/`)

| File | Purpose |
|------|---------|
| `app/layout.tsx` | Root layout, fonts, favicon metadata |
| `app/page.tsx` | Dashboard (KPI cards, charts, resource table) |
| `app/login/page.tsx` | Login/register with demo account |
| `app/recommendations/page.tsx` | AI recommendations with generate button |
| `app/services/page.tsx` | Service cost breakdown |
| `app/services/[service]/page.tsx` | Service detail with utilization |
| `app/resources/page.tsx` | Resource inventory |
| `app/resources/[id]/page.tsx` | Resource detail |
| `app/kubernetes/page.tsx` | K8s namespace costs |
| `app/commitments/page.tsx` | RI/Savings Plan tracking |
| `app/budgets/page.tsx` | Budget management |
| `app/codebase/page.tsx` | Repository analysis |
| `app/onboarding/page.tsx` | Cloud account wizard |
| `app/settings/page.tsx` | User settings |
| `app/chat/page.tsx` | Full-page chat |
| `app/help/page.tsx` | Help & support |
| `app/admin/page.tsx` | Admin dashboard (NEW) |
| `components/Sidebar.tsx` | Navigation with logo + savings |
| `components/ChatBot.tsx` | Floating AI chatbot |
| `components/AppShell.tsx` | Layout wrapper |
| `components/SpendTrend.tsx` | Recharts area chart |
| `components/CloudBreakdown.tsx` | Recharts pie chart |
| `components/ServiceSpendChart.tsx` | Service cost chart |
| `components/UtilizationMetrics.tsx` | Circular gauges + trend |
| `contexts/AuthContext.tsx` | JWT auth context |
| `lib/api.ts` | Axios API client |
| `lib/mockData.ts` | Frontend formatters + mock |

---

## 23. Environment Variables

```env
# Database
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/cloudoptix

# Authentication
JWT_SECRET=your-random-string-here
ENCRYPTION_KEY=64-hex-char-key-for-aes-256-gcm

# AI Model Providers (in priority order)
NVIDIA_API_KEY=nvapi-...          # Primary: Llama 3.1 70B (free)
GROQ_API_KEY=gsk_...              # Fallback 1: Llama 3.3 70B (free, fastest)
OPENROUTER_API_KEY=sk-or-v1-...   # Fallback 2+3: Auto-free + GPT-4.1-mini

# Server
PORT=5001
FRONTEND_URL=http://localhost:3000
```

---

## 24. API Endpoints — Full Reference

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | No | Create user |
| POST | `/api/auth/login` | No | Get JWT |
| GET | `/api/auth/me` | Yes | Get profile |

### Costs
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/costs/summary` | Yes | Aggregated cost overview |
| GET | `/api/costs/daily` | Yes | Daily cost trend |
| GET | `/api/costs/services` | Yes | Per-service breakdown |

### Recommendations
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/recommendations` | Yes | List saved recommendations |
| POST | `/api/recommendations/generate` | Yes | Generate new AI recommendations |
| GET | `/api/recommendations/anomalies` | Yes | AI-detected anomalies |
| GET | `/api/recommendations/resources` | Yes | AI resource analysis |

### Chat
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/chat` | Yes | Standard chat (JSON) |
| POST | `/api/chat/stream` | Yes | SSE streaming chat |
| GET | `/api/chat/status` | Yes | Pipeline health |
| GET | `/api/chat/conversations` | Yes | List conversations |

### Accounts
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/accounts` | Yes | List connected accounts |
| POST | `/api/accounts` | Yes | Connect new account |
| POST | `/api/accounts/setup-demo` | Yes | Create 3 mock accounts |

### Admin
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/admin/kb` | Yes | KB overview |
| GET | `/api/admin/kb/list` | Yes | List KB docs |
| POST | `/api/admin/kb/add` | Yes | Add/update doc |
| DELETE | `/api/admin/kb/:id` | Yes | Delete doc |
| POST | `/api/admin/kb/sync` | Yes | Force KB sync |
| POST | `/api/admin/kb/sync-pricing` | Yes | Fetch live AWS pricing |

---

## 25. Deployment Architecture (Vercel)

```
GitHub (main branch)
    │ push
    ▼
Vercel Auto-Deploy
    ├── Frontend: Next.js SSR/SSG
    │   ├── Static pages: /, /login, /recommendations, etc. (16 pages)
    │   └── Dynamic pages: /resources/[id], /services/[service]
    │
    ├── API Routes: Proxied to Express server
    │   └── vercel.json rewrites: /api/* → server/*
    │
    └── Environment Variables (Vercel dashboard):
        MONGODB_URI, JWT_SECRET, ENCRYPTION_KEY,
        NVIDIA_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY

Limitations:
- Function timeout: 10 seconds (Hobby plan)
  → AI recommendation generation may timeout (504)
  → Workaround: frontend handles 504 gracefully
- No persistent filesystem
  → Mock data generated dynamically (not from static JSON)
- No cron jobs
  → Scheduled tasks only run on local/dedicated server
```

---

## 26. What's Weak and How to Improve It

### ✅ Recently Fixed

| Issue | Fix |
|-------|-----|
| NaN% on dashboard | Division-by-zero guards |
| 725930% savings | Savings percentage cap |
| Sidebar 174% | MTD-to-month projection + 99% cap |
| No security headers | Helmet middleware |
| CORS wildcard | Explicit origin |
| No auth rate limiting | 10 req/15min on /api/auth |
| No input validation | Email regex + password length server-side |
| No brand logo | Generated CloudOptix logo + favicon |

### 🟡 Remaining

| Issue | Impact | Fix |
|-------|--------|-----|
| In-memory caches | Lost on restart | Add Redis |
| localStorage tokens | XSS vulnerable if XSS exists | HttpOnly cookies |
| No admin role check | Any user can access /api/admin | Add isAdmin field to User |

### 🟢 Nice-to-Have

| Issue | Fix |
|-------|-----|
| Mock cost data only | Connect real AWS/GCP/Azure APIs |
| No GCP/Azure live pricing | Add Infracost API |
| No alerting | Webhook/email on anomalies |

---

*This document reflects the state as of June 6, 2026. Commit: `645ff02f`*
