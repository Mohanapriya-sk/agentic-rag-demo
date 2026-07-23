# HealthNudge — AI-Powered Therapeutic Nudge System

An end-to-end platform that translates wearable health metrics into personalized, evidence-based behavioral nudges using Agentic RAG (Retrieval-Augmented Generation) and LLM reasoning.

---

## Overview

HealthNudge monitors simulated patient health data (blood pressure, heart rate, SpO₂, steps, sleep) and generates short, clinically-structured behavioral nudges tailored to each patient's personality profile, barriers, and goals.

The system is built around a multi-tier Agentic RAG pipeline:
1. **Multi-Query Decomposition** — breaks the clinical question into sub-problems
2. **Parallel Hop Retrieval** — resolves each sub-problem against a Pinecone vector store of peer-reviewed medical literature
3. **Tiered Synthesis** — a high-capability reasoning model assembles the sub-answers into a final nudge, applying per-patient voice configuration

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend API | FastAPI (Python) |
| Frontend | React 19 + Material UI |
| Database | Oracle Autonomous DB (wallet-authenticated) |
| Vector Store | Pinecone |
| LLM | OpenAI GPT-4o / GPT-4o-mini |
| RAG Orchestration | LangChain |
| Tracing | LangSmith |
| Deployment | Gunicorn + uvicorn (Passenger WSGI) |

---

## Project Structure

```
emulator/
├── agentapi/               # FastAPI backend
│   ├── main.py             # All API endpoints
│   ├── rag_py.py           # Core Agentic RAG pipeline (Multi-Hop)
│   ├── rag_py_agentic.py   # Advanced agentic routing layer
│   ├── rag_py_combined.py  # Combined Aria + Rex soul RAG
│   ├── rag_py_split.py     # Prompt-specific split RAG
│   ├── models.py           # SQLAlchemy models
│   ├── schemas.py          # Pydantic schemas
│   ├── database.py         # DB engine setup
│   ├── cron_tasks.py       # Scheduled health-data generation
│   ├── migrations/         # SQL migration scripts
│   ├── data/               # Local JSON knowledge base
│   ├── requirements.txt
│   └── .env.example        # ← copy to .env and fill in secrets
│
└── agent/                  # React frontend
    ├── src/
    │   ├── App.js
    │   ├── config.js       # Backend URL (from REACT_APP_BACKEND_API env var)
    │   ├── pages/          # Dashboard, AgentList, NudgePage, SettingsPage …
    │   ├── components/
    │   └── context/
    ├── package.json
    └── .env.example        # ← copy to .env and set REACT_APP_BACKEND_API
```

---

## Key Features

- **Multi-Hop Agentic RAG** — parallel sub-query resolution over peer-reviewed hypertension literature
- **Personality-Aware Nudges** — Big Five (OCEAN) personality scoring drives tone, cadence, and intervention style
- **Agent Emulator** — simulates realistic daily health-data streams (BP, HR, SpO₂, steps, sleep) for synthetic patients
- **Nudge Audit Trail** — every generated nudge is stored with full prompt, sub-questions, sub-answers, and behavior tag for evaluation
- **Behavior Rotation Enforcement** — prevents the same intervention category from repeating across consecutive nudges
- **Settings CRUD** — clinician-configurable normal ranges for all metrics per age group
- **JWT Auth** — stateless token-based login (12-hour expiry)

---

## Setup

### 1. Backend

```bash
cd agentapi
cp .env.example .env
# Edit .env and fill in all required keys (OpenAI, Pinecone, Oracle DB, JWT secret)

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Oracle Wallet** — place your Oracle Cloud wallet files in `agentapi/Wallet_AGENTDB/` (not committed to git).

### 2. Frontend

```bash
cd agent
cp .env.example .env
# Edit .env — set REACT_APP_BACKEND_API to your backend URL

npm install
npm start
```

---

## Environment Variables

### Backend (`agentapi/.env`)

| Variable | Description |
|---|---|
| `OPENAI_API_KEY` | OpenAI API key |
| `PINECONE_KEY` | JSON string: `{"api_key": "...", "index_name": "..."}` |
| `LANGCHAIN_API_KEY` | LangSmith API key (optional, for tracing) |
| `LANGCHAIN_PROJECT` | LangSmith project name |
| `DB_USER` | Oracle DB username |
| `DB_PASSWORD` | Oracle DB password |
| `DB_DSN` | Oracle DSN / service name |
| `DB_WALLET_PATH` | Path to Oracle wallet directory |
| `DB_WALLET_PASSWORD` | Oracle wallet password |
| `SECRET_KEY` | JWT signing secret (use a long random string) |
| `FOLDER_PATH` | Absolute path to `agentapi/data/` directory |

### Frontend (`agent/.env`)

| Variable | Description |
|---|---|
| `REACT_APP_BACKEND_API` | Backend base URL, e.g. `http://localhost:8000` |

---

## Architecture — RAG Pipeline

```
Patient Query + Health Data
        │
        ▼
 Multi-Query Decomposition (gpt-4o-mini)
        │
        ▼
 Parallel Sub-Query Retrieval ──→ Pinecone Vector Store
 (concurrent.futures ThreadPool)         │
        │                         Medical Literature
        ▼                         (peer-reviewed papers)
 Sub-Answer Synthesis (gpt-4o-mini)
        │
        ▼
 Final Nudge Synthesis (gpt-4o / gpt-5.x)
 + Personality Voice Layer
 + Behavior Rotation Check
        │
        ▼
 Therapeutic Nudge → Patient + Audit Log
```

---

## Database Schema (Oracle)

Key tables:
- `AGENTS` — patient profiles (age, gender, activity level)
- `AGENT_HEART_RATE` / `AGENT_BP` / `AGENT_SPO2` / `AGENT_STEPS` / `AGENT_SLEEP` — metric time-series
- `AGENT_NUDGE_AUDIT` — nudge history with full prompt, sub-questions, behavior tag
- `AGENT_ONBOARDING` — personality questionnaire responses (OCEAN scoring)
- `AGENT_HEART_RATE_RANGES` / `AGENT_BP_RANGES` / etc. — configurable clinical normal ranges

---

## Notes for Reviewers

- All API keys and database credentials are loaded from `.env` — never committed to git (see `.gitignore`)
- The Oracle wallet directory (`Wallet_AGENTDB/`) is gitignored — required for cloud DB TLS auth
- `agentapi/data/` JSON files (patient health data) are gitignored as they may contain synthetic PII
- Doc-generation scripts (`generate_*.py`) produce Word documents for internal reporting and are not part of the API
