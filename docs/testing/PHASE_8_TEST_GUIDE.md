# Phase 8 Optimizer Agent - Testing Guide

This guide covers step-by-step verification instructions and a PASS/FAIL checklist for the Optimizer Agent implementation.

## Overview
The **Optimizer Agent** is responsible for evaluating outreach campaign metrics, performing sentiment/intent classification on prospect replies, classifying leads into `Hot`, `Warm`, and `Cold` categories, and generating performance insights and scoring weight adjustments. It enforces a safety threshold of ~30 contacted leads to prevent overfitting weight adjustments to small samples.

---

## 1. Standalone Verification
Run the standalone test harness to verify the classification rules, sentiment check, and the sample size threshold logic.

### Step 1: Run the Standalone Script
Run the optimizer agent test command in the project root:
```bash
npm run test:optimizer
```

### Step 2: Validate Scenario 1 (n = 5 Leads)
Verify that:
- The 5 test leads are classified exactly per Section 15.4 rules:
  - **Alice Smith** (Logistics Pro, 3 opens) => `HOT`
  - **Bob Jones** (Cyber Shield, positive reply requesting call) => `HOT`
  - **Charlie Brown** (Edu Learn, 1 open, 1 click, no reply) => `WARM`
  - **Diana Prince** (Law Partners, negative reply "do not email") => `COLD`
  - **Evan Wright** (Health Corp, zero engagement) => `COLD`
- Weight-adjustment suggestions are suppressed with a `[WEIGHT ADJUSTMENTS SUPPRESSED]` warning log because the sample size is under the 30-leads limit.

### Step 3: Validate Scenario 2 (n = 35 Leads)
Verify that:
- 35 leads are processed concurrently.
- Insights reflect overall funnel conversion rates (e.g. Hot/Warm/Cold ratio).
- Weight-adjustment suggestions are successfully generated (proposing adjustments for Logistics, Biotech, and Marketing based on conversion rates).
- The generated report is successfully saved to the mock database.

---

## 2. PASS/FAIL Checklist

| # | Verification Step | Criteria | Status |
|---|---|---|---|
| 1 | Standalone Execution | `npm run test:optimizer` compiles and finishes successfully with zero warnings/errors. | [ ] PASS / [ ] FAIL |
| 2 | Hot Lead Classification | Leads with 3+ opens, positive replies, or meeting requests are classified as `HOT`. | [ ] PASS / [ ] FAIL |
| 3 | Warm Lead Classification | Leads with opens/clicks but no replies are classified as `WARM`. | [ ] PASS / [ ] FAIL |
| 4 | Cold Lead Classification | Leads with no engagement or negative replies are classified as `COLD`. | [ ] PASS / [ ] FAIL |
| 5 | Small Sample Suppression | Weight adjustments are suppressed with a clear warning when contacted leads < 30. | [ ] PASS / [ ] FAIL |
| 6 | Large Sample Activation | Weight-adjustment proposals are generated when contacted leads >= 30. | [ ] PASS / [ ] FAIL |
| 7 | Intent & Sentiment Check | Hugging Face / Rule-based classifier detects positive replies and meeting slots. | [ ] PASS / [ ] FAIL |
| 8 | DB Integration | Report is successfully written to the `optimization_reports` table in the mock database. | [ ] PASS / [ ] FAIL |

---

## 3. Troubleshooting
- **Node.js script execution error**: If Windows PowerShell blocks running `.ps1` files, prepend command with `cmd.exe /c` (e.g. `cmd.exe /c "npm run test:optimizer"`).
- **Hugging Face API Offline**: If the sentiment classification API is offline or slow, the agent falls back to local regex keywords safely.
