# Beacon — AI-Powered Lead Generation & Outreach Automation Platform

## Project Overview
Beacon is an enterprise-grade AI-powered lead generation and outreach automation platform. This repository contains the monorepo scaffold, local agent services, and database schemas.

## Monorepo Structure

```text
/beacon
  /apps
    /web                  → Next.js 15 App Router Frontend
      /lib/services       → Platform DB CRUD & Orchestration Logic
      /lib/supabase       → client.ts, server.ts, mock-client.ts, and database mocks
  /services
    /agent-scout          → Lead Scouting Agent (Embeddings matching)
    /agent-research       → Lead Researching Agent (Zero-shot classification)
    /agent-persona        → Persona Modeling Agent (Structured Fit Scoring)
    /agent-copy           → Copywriting & Personalization Agent (Outreach Drafts)
  /supabase               → Local Supabase instance configuration (Migrations & Seeds)
```

## Backend Services & API Architecture (Phase 3 Choice)
As per Phase 3 architectural guidelines, we have implemented the database query operations, business logs, and trigger handoffs in a unified, typed **Next.js Route Handlers Calling a Shared Service Layer** situated at [platform-service.ts](file:///C:/Users/Thredha/beacon/apps/web/lib/services/platform-service.ts). This pattern keeps the endpoints thin and allows test runners, Edge Functions, and frontend components to call the same database logic natively.

### Simulated Row-Level Security (RLS) & Local Mock Client
To ensure the backend pipeline and harnesses can run immediately out of the box with zero external configuration or running Docker containers, we built a fully-typed `MockSupabaseClient` in [mock-client.ts](file:///C:/Users/Thredha/beacon/apps/web/lib/supabase/mock-client.ts). It:
1. Simulates table data operations using a local JSON database file (`supabase-db-mock.json`).
2. Enforces **Row-Level Security (RLS)** by filtering all query operations according to the active user's active business profile.
3. Automatically switches to the real Supabase container instances if they are active and online in the environment.

---

## Running Backend CLI Harnesses

### 1. Run Complete Event Orchestration (Hugging Face Demo Data Sourcing)
Imports SaaS companies from Hugging Face, runs the Scout → Research → Persona → Copy orchestration chain, and saves records:
```bash
npm run test:backend
```

### 2. Run Complete Event Orchestration (Custom CSV User Upload)
Processes leads from the custom CSV file through the database orchestration pipeline:
```bash
npm run test:backend:upload
```

### 3. Run Row-Level Security (RLS) Isolation Test
Proves database partitioning by verifying that users logged under Profile B cannot access leads belonging to Profile A:
```bash
npm run test:rls
```

### 4. Run Realtime Event Listener
Listens to live database inserts and updates as they happen on `leads`, `messages`, and `agent_logs` tables:
```bash
npm run listen:realtime
```

---

## Getting Started

### Prerequisites
- Node.js >= 20
- Supabase CLI / Docker (Optional - Mock client operates instantly if offline)

### Installation
Run `npm install` in the root folder to install dependencies for all workspaces:
```bash
npm install
```

### Running Locally
To start the Next.js development server:
```bash
npm run dev
```

### Testing
To run Vitest unit and integration tests:
```bash
npm test
```
