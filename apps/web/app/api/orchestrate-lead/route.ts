/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import { runScoutAgent } from '../../../../../services/agent-scout';
import { runResearchAgent } from '../../../../../services/agent-research';
import { runPersonaAgent } from '../../../../../services/agent-persona';
import { runCopyAgent } from '../../../../../services/agent-copy';

const MOCK_DB_FILE = path.join(process.cwd(), 'supabase-db-mock.json');

function loadDB() {
  try { return JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8')); }
  catch { return { business_profiles: [], users: [], leads: [], lead_research: [], campaigns: [], messages: [], crm_records: [], agent_logs: [], optimization_reports: [] }; }
}

function saveDB(state: any) {
  fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function updateLead(db: any, leadId: string, updates: any) {
  const idx = db.leads.findIndex((l: any) => l.id === leadId);
  if (idx !== -1) {
    db.leads[idx] = { ...db.leads[idx], ...updates, updated_at: new Date().toISOString() };
  }
  return db;
}

async function writeLog(db: any, logData: any) {
  db.agent_logs.push({
    id: Math.random().toString(36).substr(2, 9),
    created_at: new Date().toISOString(),
    ...logData,
  });
  return db;
}

async function runWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T | null> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try { return await fn(); }
    catch (err: any) {
      console.warn(`[Orchestrate] Attempt ${attempt} failed: ${err.message}`);
      if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 500 * attempt));
    }
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const { leadId } = await request.json();
    if (!leadId) return NextResponse.json({ error: 'Missing leadId' }, { status: 400 });

    let db = loadDB();
    const lead = db.leads.find((l: any) => l.id === leadId);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

    const profileId = lead.business_profile_id;
    const start = Date.now();

    // ── Step 1: Scout ─────────────────────────────────────────────────────────
    if (lead.status === 'new') {
      const result = await runWithRetry(() => runScoutAgent([lead]));
      if (!result || result.length === 0) {
        db = updateLead(db, leadId, { status: 'error' });
        saveDB(db);
        return NextResponse.json({ ok: false, stage: 'scout', reason: 'Scout failed' });
      }
      const scouted = result[0];
      db = updateLead(db, leadId, {
        scout_score: scouted.scout_score,
        status: scouted.status,
        model_fallback_used: scouted.model_fallback_used,
      });
      await writeLog(db, { business_profile_id: profileId, agent_type: 'scout', status: 'success', input_payload: { leadId }, output_payload: { scout_score: scouted.scout_score, status: scouted.status }, duration_ms: Date.now() - start });
      saveDB(db);

      // If not qualified, stop here
      if (scouted.status !== 'qualified') {
        return NextResponse.json({ ok: true, stage: 'scout', status: scouted.status });
      }

      // Reload for next stage
      db = loadDB();
      const updatedLead = db.leads.find((l: any) => l.id === leadId);
      if (!updatedLead) return NextResponse.json({ ok: false, reason: 'Lead disappeared' });

      // ── Step 2: Research ───────────────────────────────────────────────────
      const resResult = await runWithRetry(() => runResearchAgent([updatedLead]));
      if (!resResult || resResult.length === 0) {
        db = updateLead(db, leadId, { status: 'error' });
        saveDB(db);
        return NextResponse.json({ ok: false, stage: 'research' });
      }
      const researched = resResult[0];
      db = updateLead(db, leadId, { status: 'researched', model_fallback_used: researched.model_fallback_used });
      // Insert lead_research record
      const existingResearch = db.lead_research.find((r: any) => r.lead_id === leadId);
      if (!existingResearch) {
        db.lead_research.push({
          id: Math.random().toString(36).substr(2, 9),
          lead_id: leadId,
          industry_classification: researched.industry_classification || 'Technology',
          company_info: {},
          tech_stack: [],
          funding_info: {},
          hiring_activity: {},
          public_signals: {},
          created_at: new Date().toISOString(),
        });
      }
      await writeLog(db, { business_profile_id: profileId, agent_type: 'research', status: 'success', input_payload: { leadId }, output_payload: { industry: researched.industry_classification }, duration_ms: Date.now() - start });
      saveDB(db);

      // ── Step 3: Persona ────────────────────────────────────────────────────
      db = loadDB();
      const researchedLead = db.leads.find((l: any) => l.id === leadId);
      const researchRecord = db.lead_research.find((r: any) => r.lead_id === leadId);
      const industryClass = researchRecord?.industry_classification || 'Technology';

      const personaResult = await runWithRetry(() =>
        runPersonaAgent([{ ...researchedLead, industry_classification: industryClass }])
      );
      if (!personaResult || personaResult.length === 0) {
        db = updateLead(db, leadId, { status: 'error' });
        saveDB(db);
        return NextResponse.json({ ok: false, stage: 'persona' });
      }
      const persona = personaResult[0];
      db = updateLead(db, leadId, {
        lead_score: persona.lead_score,
        fit_narrative: persona.fit_narrative,
        priority_tier: persona.priority_tier,
        status: 'ranked',
      });
      await writeLog(db, { business_profile_id: profileId, agent_type: 'persona', status: 'success', input_payload: { leadId }, output_payload: { lead_score: persona.lead_score, priority_tier: persona.priority_tier }, duration_ms: Date.now() - start });
      saveDB(db);

      // ── Step 4: Copy (only if active campaign exists) ──────────────────────
      db = loadDB();
      const rankedLead = db.leads.find((l: any) => l.id === leadId);
      const activeCampaigns = db.campaigns.filter((c: any) => c.business_profile_id === profileId && c.is_active);

      if (activeCampaigns.length > 0) {
        const campaign = activeCampaigns[0];
        const profileData = db.business_profiles.find((p: any) => p.id === profileId);
        const copyResult = await runWithRetry(() =>
          runCopyAgent(
            { ...rankedLead, industry_classification: industryClass } as any,
            campaign.id,
            campaign.sequence_steps || [],
            profileData as any
          )
        );

        if (copyResult && copyResult.length > 0) {
          copyResult.forEach((msg: any) => db.messages.push({ id: Math.random().toString(36).substr(2, 9), created_at: new Date().toISOString(), ...msg }));
          db = updateLead(db, leadId, { status: 'drafted' });
          await writeLog(db, { business_profile_id: profileId, agent_type: 'copy', status: 'success', input_payload: { leadId }, output_payload: { messages: copyResult.length }, duration_ms: Date.now() - start });
          saveDB(db);
        }
      }
    }

    return NextResponse.json({ ok: true, leadId });
  } catch (err: any) {
    console.error('[orchestrate-lead] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
