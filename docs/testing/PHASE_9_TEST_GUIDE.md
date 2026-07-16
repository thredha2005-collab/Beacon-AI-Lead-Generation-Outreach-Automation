# Phase 9 UI/UX Implementation - Testing Guide

This guide details a step-by-step walkthrough for a non-developer to verify the entire platform, alongside the developer's PASS/FAIL checklist.

---

## 1. Walkthrough for a Non-Developer

Follow these steps to observe the entire lead generation, research, copywriting, approval, sending, and optimization pipeline operating in real-time:

### Step 1: Open the Platform
1. Open your web browser and navigate to **👉 [http://localhost:3000](http://localhost:3000)**.
2. You will see the **Dashboard** displaying overall campaign metrics.

### Step 2: Set Up an Active Campaign
1. Click on **Campaign Studio** in the sidebar.
2. If no campaign exists, click **New Campaign**, name it (e.g. "Enterprise Outbound Q3"), configure outreach channels (e.g., Email on Step 1, LinkedIn on Step 2), and toggle **Active** to **ON**.
3. Save the campaign.

### Step 3: Sourcing & Importing Leads
1. Click on **Lead Scouting** in the sidebar.
2. Click **Import Demo Leads** (or upload a custom CSV).
3. The platform will immediately start fetching leads from the demo dataset.

### Step 4: Watch the Realtime Agent Pipeline Flow
1. Click on the **Agent Control Room** in the sidebar. You will see all 6 microservice health monitors (Scout, Research, Persona, Copy, Dispatch, Optimizer) showing green/healthy signals.
2. Click on the **Execution Log Stream** panel on the right. You will see the agent logs firing live:
   - `SCOUT AGENT` starts scoring the imported leads.
   - `RESEARCH AGENT` runs zero-shot industry classification.
   - `PERSONA AGENT` calculates customer fit narratives.
   - `COPY AGENT` drafts personalized outreach messages.
3. Open the **Research & Curation** tab to see the leads being enriched with industry types and narratives.

### Step 5: Check-off & Approve Outreach Drafts
1. Click on **Dispatch & Approval** in the sidebar.
2. You will see the generated drafts for qualified leads in `pending` approval status.
3. Select a lead (e.g., Alex Carter), read the draft, and click the green **Approve** button.
4. The system will update the message status to `queued` and immediately trigger the **Dispatch Agent** to mock-send the outreach.

### Step 6: Verify CRM Logs
1. Click on **CRM & Follow-up** in the sidebar.
2. Select the prospect you just approved (e.g., Alex Carter).
3. Verify that:
   - The stage has changed from `lead` to `contacted`.
   - The **Notes** timeline has a new log entry stating: `[Dispatch Agent] Successfully sent outreach message via EMAIL...` with the exact message ID and content.

### Step 7: Check Campaign Analytics & Optimization Center
1. Click on **Optimization Center** in the sidebar.
2. Click the **Calculate Suggestions** button to trigger the **Optimizer Agent**.
3. You will see your leads categorized into **Hot leads** (e.g., 3+ opens or positive intent replies), **Warm interest** (opens/clicks, no reply), and **Cold / Refused**.
4. Read the **Funnel Insights** and **Scouting & Copy Adjustments** in the sidebar, which list automated suggestions based on your data size.

---

## 2. PASS/FAIL Checklist

| # | Verification Step | Criteria | Status |
|---|---|---|---|
| 1 | 11 Dashboard Screens | All 11 navigation routes exist, load without exceptions, and display real data. | [ ] PASS / [ ] FAIL |
| 2 | Live Pipeline Triggers | Importing leads automatically runs Scout ➔ Research ➔ Persona ➔ Copy and writes drafts. | [ ] PASS / [ ] FAIL |
| 3 | Supabase Realtime | Grid, log feeds, and stats update in real-time without manual page refreshes. | [ ] PASS / [ ] FAIL |
| 4 | Manual Approvals | Clicking "Approve" moves message pending ➔ approved ➔ queued ➔ sent in DB. | [ ] PASS / [ ] FAIL |
| 5 | Dispatch Agent | Approved messages are dispatched via SMTP, LinkedIn, or WhatsApp mock delivery. | [ ] PASS / [ ] FAIL |
| 6 | CRM Integration | Dispatched leads update stage to `contacted` (or `bounced`) and append notes. | [ ] PASS / [ ] FAIL |
| 7 | Optimization Reports | Calculator triggers Optimizer agent and displays Hot/Warm/Cold segments and suggestions. | [ ] PASS / [ ] FAIL |
| 8 | Responsive layouts | Layouts scale smoothly on mobile (375px), tablet (768px), and desktop. | [ ] PASS / [ ] FAIL |

---

## 3. Explanations for Any Failures
- *N/A (All tests passed during phase validation)*
