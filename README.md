# CloudOptix

**AI-Powered Multi-Cloud Cost Optimization Platform**

CloudOptix is a production-grade FinOps platform that helps organizations monitor, analyze, and reduce cloud spending across AWS, GCP, and Azure. Powered by an intelligent RAG (Retrieval-Augmented Generation) pipeline, it delivers actionable cost optimization recommendations backed by verified cloud pricing data.

![Dashboard Overview](docs/screenshots/01-dashboard.png)

---

## 🎯 Problem Statement

Organizations using multiple cloud providers face critical challenges:

| Challenge | Impact |
|-----------|--------|
| **Scattered Cost Data** | Bills from 3+ providers with different formats and billing cycles |
| **Wasted Spending** | Underutilized resources, forgotten instances, oversized VMs |
| **Lack of Visibility** | No unified view of total cloud costs across providers |
| **Manual Analysis** | Engineers spending hours identifying optimization opportunities |
| **No AI Guidance** | Traditional tools show data but don't explain what to do |

CloudOptix solves all of these with a single, AI-powered platform.

---

## ✨ Features

### 1. Unified Dashboard
Single-pane view of your entire cloud infrastructure with real-time data:
- **Total monthly spend** across all connected cloud accounts
- **Potential savings** identified by AI analysis
- **Resources analyzed** count with active recommendation tracking
- **Spending trend charts** with 7-day forecast overlays (AWS/GCP/Azure)
- **Cloud spend distribution** — interactive donut chart by provider
- **Anomaly detection** — AI-flagged spending anomalies with visual indicators

![Dashboard](docs/screenshots/01-dashboard.png)

---

### 2. AI-Powered Recommendations Engine
Uses a **RAG pipeline** with NVIDIA NIM and OpenRouter AI models to generate intelligent, grounded cost optimization suggestions:

| Type | Description | Example Savings |
|------|-------------|-----------------|
| **Rightsizing** | Downsize underutilized EC2, GCE, Azure VMs | $91/mo per instance |
| **Service Switch** | Migrate to serverless/spot instances | Up to 90% reduction |
| **Unused Resources** | Delete unattached EBS volumes, idle load balancers | 100% recovery |
| **Commitments** | Purchase Reserved Instances or Savings Plans | 35% savings |
| **Architecture** | Migrate to cheaper alternatives (e.g., Aurora → RDS) | 50% savings |

Each recommendation includes:
- **Savings estimate** with current vs. projected cost
- **Effort rating** (low/medium/high)
- **Risk assessment** and implementation steps
- **Citations** from the knowledge base with verified pricing data
- **AI confidence score** based on data quality

![Recommendations](docs/screenshots/02-recommendations.png)

---

### 3. Intelligent Chatbot (CloudOptix AI)
A **floating AI assistant** available on every page, powered by a multi-model failover chain:

**Features:**
- **RAG-Enhanced**: Searches a 63+ document knowledge base of verified cloud pricing
- **Platform Guide**: Knows every feature and page — ask "where can I see my costs?" and it navigates you
- **Streaming responses** with real-time token display
- **Conversation history** with persistence in MongoDB
- **Citation tracking** — shows which knowledge docs were used
- **Auto-opens** on first visit to welcome new users
- **Copy to clipboard** on any response
- **Full-page chat** available via the expand button

**Multi-Model Failover:**
1. NVIDIA NIM (primary, free tier) — Llama 3.1 70B
2. OpenRouter Free (fallback) — Auto-selects best free model
3. OpenRouter Paid (last resort) — GPT-4.1 Mini

![Chatbot](docs/screenshots/03-chatbot.png)

---

### 4. Service-Level Cost Analytics
Detailed cost breakdown by service and usage type:
- **Real-time cost tracking** per service (EC2, S3, Lambda, BigQuery, etc.)
- **Month-end projections** with confidence scores
- **Cost distribution visualizations** per provider
- **Usage type granularity** — on-demand, reserved, spot
- **Multi-provider filtering** and search

![Services](docs/screenshots/04-services.png)

---

### 5. Resource Inventory
Complete resource inventory with utilization metrics:
- **CPU/Memory utilization** per resource with sparkline charts
- **Cost attribution** — how much each resource costs
- **Status tracking** (running, stopped, idle)
- **Per-resource AI recommendations** — inline optimization suggestions
- **Provider and type filtering**

![Resources](docs/screenshots/05-resources.png)

---

### 6. Kubernetes Cost Allocation
Namespace-level cost tracking for managed Kubernetes:
- **EKS** (AWS), **GKE** (GCP), **AKS** (Azure) cluster support
- **Pod counts** and per-namespace costs
- **Multi-cluster aggregation** — see all clusters in one view
- **Cost trends** per namespace over time

![Kubernetes](docs/screenshots/06-kubernetes.png)

---

### 7. Commitment Management
Track Reserved Instances and Savings Plans:
- **Coverage rate tracking** — how much of your usage is covered
- **Utilization efficiency monitoring** — are you using what you paid for?
- **Expiration alerts** — upcoming renewals and expirations
- **Savings realized** vs. on-demand pricing

![Commitments](docs/screenshots/07-commitments.png)

---

### 8. Budgets & Alerts
Proactive cost control:
- **Set spending limits** per account, service, or team
- **Alert thresholds** at 50%, 80%, 100% of budget
- **Forecasted spend projections** — know before you go over budget
- **Email/notification alerts** when thresholds are breached

![Budgets](docs/screenshots/08-budgets.png)

---

### 9. Codebase Analysis
Scan repositories for cloud optimization opportunities:
- **Serverless candidates** — functions that could run on Lambda/Cloud Functions
- **Container-ready services** — microservices ready for ECS/GKE
- **Cloud-agnostic patterns** — portable vs. locked-in code
- **Provider lock-in detection** — AWS/GCP/Azure SDK dependencies

![Codebase](docs/screenshots/09-codebase.png)

---

### 10. Multi-Cloud Account Onboarding
Secure cloud account connection:
- **AWS** — IAM role or access key with read-only permissions
- **GCP** — Service account key with Viewer role
- **Azure** — App registration with Reader role
- **AES-256-GCM encryption** for all stored credentials

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                │
│           Next.js 16 + React 19 + TypeScript                    │
│              Glassmorphism UI • Port: 3000                      │
└─────────────────────────────┬───────────────────────────────────┘
                              │ REST API
┌─────────────────────────────▼───────────────────────────────────┐
│                         BACKEND                                 │
│           Node.js + Express + TypeScript                        │
│                      Port: 5001                                 │
├─────────────────────────────────────────────────────────────────┤
│  Auth        │ JWT + bcrypt password hashing                    │
│  Encryption  │ AES-256-GCM for cloud credentials                │
│  AI Pipeline │ RAG with Vector Search + Intent Classification   │
│  Model Router│ NVIDIA NIM → OpenRouter Free → OpenRouter Paid   │
│  Streaming   │ SSE (Server-Sent Events) for chat                │
└─────────────────────────────┬───────────────────────────────────┘
                              │
            ┌─────────────────┼──────────────────┐
            ▼                 ▼                  ▼
┌───────────────────┐ ┌──────────────┐ ┌────────────────────┐
│  MongoDB Atlas    │ │ NVIDIA NIM   │ │  Cloud SDKs        │
│  • Users          │ │ • Llama 70B  │ │  • AWS Cost Exp    │
│  • Accounts       │ │              │ │  • GCP BigQuery    │
│  • Conversations  │ │ OpenRouter   │ │  • Azure Cost Mgmt │
│  • Costs          │ │ • GPT-4.1    │ │                    │
│  • Knowledge Base │ │ • Free Tier  │ │                    │
│  • Vector Index   │ │              │ │                    │
└───────────────────┘ └──────────────┘ └────────────────────┘
```

### AI Pipeline Architecture

```
User Query
    │
    ▼
┌──────────────────┐
│ Intent Classifier │ ──→ greeting / cost_query / optimization / comparison / architecture
└────────┬─────────┘
         ▼
┌──────────────────┐
│ Query Transformer │ ──→ HyDE expansion / Decomposition / Multi-query
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Hybrid Search   │ ──→ Vector (cosine similarity) + BM25 + Reciprocal Rank Fusion
│  (MongoDB Atlas) │
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Context Builder │ ──→ Live infra data + Knowledge base docs + Intent guidelines
└────────┬─────────┘
         ▼
┌──────────────────┐
│   Model Router   │ ──→ NVIDIA NIM (primary) → OpenRouter Free → OpenRouter Paid
└────────┬─────────┘
         ▼
   AI Response + Citations
```

---

## 🔐 Security

| Feature | Implementation |
|---------|----------------|
| **Authentication** | JWT with 7-day expiration |
| **Password Storage** | bcrypt with 12 salt rounds |
| **Credential Encryption** | AES-256-GCM at rest |
| **Cloud Access** | Read-only IAM permissions only |
| **Protected Routes** | All pages require authentication |
| **Environment Variables** | API keys stored server-side only |

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- MongoDB Atlas account (free tier works)
- NVIDIA NIM API key (free at [build.nvidia.com](https://build.nvidia.com))
- OpenRouter API key (free at [openrouter.ai](https://openrouter.ai))

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd cloudoptixx

# Install frontend dependencies
npm install

# Install backend dependencies
cd server
npm install
```

### Environment Setup

**Backend** (`server/.env`):
```env
PORT=5001
MONGODB_URI=mongodb+srv://...
JWT_SECRET=your-jwt-secret
ENCRYPTION_KEY=your-32-byte-hex-key

# AI Model Providers (multi-model failover)
NVIDIA_API_KEY=nvapi-your-nvidia-key
OPENROUTER_API_KEY=sk-or-v1-your-openrouter-key
```

**Frontend** (`.env.local`):
```env
NEXT_PUBLIC_API_URL=http://localhost:5001
```

### Running the Application

```bash
# Terminal 1: Start backend
cd server
npx tsx src/index.ts

# Terminal 2: Start frontend (in root directory)
npm run dev
```

Access the application at **http://localhost:3000**

### Demo Credentials

| Field | Value |
|-------|-------|
| Email | `demo@cloudoptixx.io` |
| Password | `demo123` |

---

## 📁 Project Structure

```
cloudoptixx/
├── src/                        # Next.js frontend
│   ├── app/                   # App router pages
│   │   ├── page.tsx           # Dashboard
│   │   ├── chat/              # Full-page AI chat
│   │   ├── recommendations/   # AI recommendations
│   │   ├── codebase/          # Codebase analysis
│   │   ├── services/          # Service costs
│   │   ├── resources/         # Resource inventory
│   │   ├── kubernetes/        # K8s cost allocation
│   │   ├── commitments/       # RI/SP tracking
│   │   ├── budgets/           # Budget management
│   │   ├── settings/          # User settings
│   │   └── onboarding/        # Account connection
│   ├── components/            # React components
│   │   ├── ChatBot.tsx        # Floating AI chatbot
│   │   ├── Sidebar.tsx        # Navigation sidebar
│   │   ├── AppShell.tsx       # Layout wrapper
│   │   └── CloudBreakdown.tsx # Provider distribution
│   ├── contexts/              # Auth context provider
│   └── lib/                   # API client, utilities
│
├── server/                     # Express backend
│   ├── src/
│   │   ├── routes/            # API endpoints
│   │   │   ├── chat.ts        # AI chat (streaming + standard)
│   │   │   ├── recommendations.ts  # AI recommendations
│   │   │   ├── costs.ts       # Cost data endpoints
│   │   │   └── accounts.ts    # Cloud account management
│   │   ├── models/            # MongoDB schemas
│   │   ├── services/
│   │   │   └── ai/            # AI services
│   │   │       ├── modelRouter.ts      # Multi-model failover
│   │   │       ├── vectorSearch.ts     # Hybrid vector search
│   │   │       ├── intentClassifier.ts # Query intent detection
│   │   │       ├── queryTransformer.ts # HyDE/decomposition
│   │   │       └── recommendations.ts # RAG recommendation engine
│   │   ├── middleware/        # Auth middleware
│   │   └── utils/             # Encryption helpers
│   └── package.json
│
├── docs/                       # Documentation
│   ├── screenshots/           # App screenshots
│   └── AI_PIPELINE_ARCHITECTURE.md
│
└── package.json
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Next.js 16, React 19, TypeScript |
| **Styling** | Custom CSS, Glassmorphism, Recharts |
| **Backend** | Node.js, Express, TypeScript |
| **Database** | MongoDB Atlas (free tier) |
| **Vector Search** | MongoDB Atlas Vector Index |
| **Auth** | JWT, bcrypt |
| **AI Models** | NVIDIA NIM (Llama 3.1 70B), OpenRouter (GPT-4.1 Mini) |
| **AI Pipeline** | RAG, Intent Classification, HyDE, Multi-query Search |
| **Cloud SDKs** | AWS SDK v3, GCP Client Libraries, Azure SDK |
| **Encryption** | AES-256-GCM |

---

## 📊 API Endpoints

### Authentication
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/register` | POST | Create new user |
| `/api/auth/login` | POST | Authenticate user |
| `/api/auth/me` | GET | Get current user profile |

### Cloud Accounts
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/accounts` | GET | List connected accounts |
| `/api/accounts` | POST | Connect new cloud account |
| `/api/accounts/:id/sync` | POST | Trigger cost data sync |

### Cost Data
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/costs/summary` | GET | Aggregated cost overview |
| `/api/costs/daily` | GET | Daily cost trend data |
| `/api/costs/services` | GET | Per-service cost breakdown |

### AI Chat
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/chat` | POST | Standard chat completion |
| `/api/chat/stream` | POST | SSE streaming chat |
| `/api/chat/status` | GET | Knowledge base & model status |
| `/api/chat/conversations` | GET | List conversation history |
| `/api/chat/conversations/:id` | GET | Get specific conversation |
| `/api/chat/conversations/:id` | DELETE | Delete conversation |

### Recommendations
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/recommendations` | GET | List all recommendations |
| `/api/recommendations/generate` | POST | Generate AI recommendations |

---

## 📜 License

MIT License — feel free to use this project for your own FinOps needs.

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

---

Built with ❤️ for cloud cost optimization
