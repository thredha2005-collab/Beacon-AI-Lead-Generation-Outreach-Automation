# Phase 7 Dispatch Agent - Testing Guide

This guide covers step-by-step verification instructions and a PASS/FAIL checklist for the Dispatch Agent implementation.

## Overview
The **Dispatch Agent** is responsible for executing and delivering manual user-approved outreach messages across multiple delivery channels: SMTP (Email), LinkedIn API, and WhatsApp Business API. It handles rate limiting, tracks bounces, updates CRM record stages/notes, and transitions lead statuses to final terminal states.

---

## 1. Standalone Verification
Run the standalone test harness to verify the mock delivery network APIs, rate-limiting, and error/bounce tracking.

### Step 1: Run the Standalone Script
Run the dispatch agent test command in the project root:
```bash
npm run test:dispatch
```

### Step 2: Validate Outputs
Verify that:
- It processes the mock leads, runs them through the Scout -> Research -> Persona -> Copy pipeline, and sets their initial approval status to `approved`.
- It executes the queue of messages sequentially with rate limiting delays.
- Standard outreach channels (Email, LinkedIn, WhatsApp) deliver successfully and return unique remote message IDs.
- Email addresses containing `bounce` result in a `BOUNCED` status with an SMTP 550 reject message.
- Email addresses containing `fail` result in a `FAILED` status with an SMTP 554 connection failure message.
- A final CLI result summary table is printed showing each recipient name, contact info, delivery channel, sending timestamp, and message ID or error message.

---

## 2. Backend Orchestration & Database Integration
Validate the automated database-driven manual approval and dispatch flow.

### Step 1: Run the Backend Pipeline
Execute the following command to test full monorepo database trigger simulation:
```bash
npm run test:backend
```

### Step 2: Validate Results
Verify that:
- Sourced leads go through the full agent pipeline (`Scout` -> `Research` -> `Persona` -> `Copy`).
- Once leads are in `drafted` status, the test harness simulates manual user approval for all drafted messages.
- Approving messages triggers the Dispatch Agent to execute delivery.
- The lead statuses transition from `drafted` -> `approved` -> `sent` (or `error` if a message bounces/fails).
- Output tables show:
  - **Status**: Transitioned to `sent` or `error` for qualified leads.
  - **Drafts Gen**: `2` drafts created and sent per lead.
- The Execution Statistics table (agent_logs) shows successful runs for the `DISPATCH` agent.
- A CRM record exists for each processed lead, with stages updated to `contacted` (or `bounced`) and notes containing message details.

---

## 3. PASS/FAIL Checklist

| # | Verification Step | Criteria | Status |
|---|---|---|---|
| 1 | Standalone execution | `npm run test:dispatch` finishes successfully with zero compilation/runtime errors. | [ ] PASS / [ ] FAIL |
| 2 | Channel delivery simulation | Messages are successfully routed through SMTP, LinkedIn, and WhatsApp delivery providers. | [ ] PASS / [ ] FAIL |
| 3 | Sending rate limits | Delays are introduced between message dispatches to simulate anti-spam rate limiting. | [ ] PASS / [ ] FAIL |
| 4 | Bounce & failure tracking | Bounces and transmission failures are correctly tracked based on contact keywords or random rates. | [ ] PASS / [ ] FAIL |
| 5 | DB Orchestration Trigger | Approving a message updates its database state and automatically triggers the Dispatch Agent. | [ ] PASS / [ ] FAIL |
| 6 | Lead status transitions | Leads transition to `sent` once all approved messages are delivered, or `error` if messages bounce/fail. | [ ] PASS / [ ] FAIL |
| 7 | CRM integration | CRM records are updated with stage `contacted` / `bounced` and detailed delivery notes. | [ ] PASS / [ ] FAIL |
| 8 | Agent logs writing | Agent log entry is created for `dispatch` with status `success`/`error`, input payload, and sending duration. | [ ] PASS / [ ] FAIL |

---

## 4. Troubleshooting
- **Node.js script execution error**: If Windows PowerShell blocks running `.ps1` files, prepend command with `cmd.exe /c` (e.g. `cmd.exe /c "npm run test:dispatch"`).
- **TypeScript Compilation Mismatch**: Ensure root `tsconfig.json` has `DOM` and `ESNext` library declarations. Run `npm run test:dispatch` to force compilation check.
