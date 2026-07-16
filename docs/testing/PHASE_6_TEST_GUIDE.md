# Phase 6 Copy Agent - Testing Guide

This guide covers step-by-step verification instructions and a PASS/FAIL checklist for the Copy Agent implementation.

## Overview
The **Copy Agent** processes qualified and ranked leads to automatically generate tailored outreach messages (e.g. Email, LinkedIn, WhatsApp) based on the business profile context (tone of voice, offer description) and campaign sequence steps.

---

## 1. Standalone Verification
Run the standalone test harness to verify lead generation and outreach message drafting.

### Step 1: Run the Standalone Script
Run the copy agent test command in the project root:
```bash
npm run test:copy
```

### Step 2: Validate Outputs
Verify that:
- It processes the fallback dataset, qualifying and ranking leads.
- It prints drafts for the first 3 qualified leads.
- Drafts include Email, LinkedIn, and WhatsApp channels in `TEMPLATE` mode by default.
- Details such as company size, industry classification, role, and custom offer description are dynamically injected.

---

## 2. Backend Orchestration Verification
Validate the automated database-driven orchestration flow.

### Step 1: Run the Backend Pipeline
Execute the following command to test full database trigger simulation:
```bash
npm run test:backend
```

### Step 2: Validate Results
Verify that:
- Profile and Campaign tables are populated.
- 25 leads are successfully sourced.
- Orchestration runs successfully across all active agents:
  `Scout` -> `Research` -> `Persona` -> `Copy`
- Output shows:
  - **Status**: Transitioned to `drafted` for qualified leads.
  - **Drafts Gen**: `2` drafts created per lead.
  - **Gen Mode**: `template`.
- Execution Statistics (agent_logs) show successful runs for `COPY` agent.

---

## 3. PASS/FAIL Checklist

| # | Verification Step | Criteria | Status |
|---|---|---|---|
| 1 | Standalone execution | `npm run test:copy` finishes successfully with zero compilation/runtime errors. | [ ] PASS / [ ] FAIL |
| 2 | Dynamic fields insertion | The generated drafts reference real prospect names, company names, job titles, and industry classifications. | [ ] PASS / [ ] FAIL |
| 3 | Multi-channel support | Messages are successfully generated for Email, LinkedIn, and WhatsApp channels. | [ ] PASS / [ ] FAIL |
| 4 | DB Orchestration Trigger | Qualifying a lead automatically triggers Copy agent and updates lead status to `drafted` in database. | [ ] PASS / [ ] FAIL |
| 5 | Agent logs writing | Agent log entry is created with status `success` and correct duration/payload details. | [ ] PASS / [ ] FAIL |
| 6 | LLM Mode Switch | Setting `USE_LLM_COPY=true` successfully invokes the LLM path (Mistral-7B) with prompt structure. | [ ] PASS / [ ] FAIL |

---

## 4. Troubleshooting
- **Node.js script execution error**: If Windows PowerShell blocks running `.ps1` files, prepend command with `cmd.exe /c` (e.g. `cmd.exe /c "npm run test:copy"`).
- **Hugging Face API Offline**: If API Inference fails or is rate-limited, the agent falls back to high-quality local templates gracefully.
