/* eslint-disable @typescript-eslint/no-explicit-any */
import { createBrowserClient } from '../supabase/client';
import { resolveDataSource } from '../../../../services/shared/data-source';
import { runScoutAgent } from '../../../../services/agent-scout';
import { runResearchAgent } from '../../../../services/agent-research';
import { runPersonaAgent } from '../../../../services/agent-persona';
import { runCopyAgent } from '../../../../services/agent-copy';
import { runDispatchAgent } from '../../../../services/agent-dispatch';
import { runOptimizerAgent } from '../../../../services/agent-optimizer';

// ==========================================
// 1. BUSINESS PROFILES
// ==========================================

export async function createBusinessProfile(data: {
  name: string;
  website?: string;
  offer_description: string;
  tone_of_voice: string;
  audience_filter?: any;
}) {
  const supabase = createBrowserClient();
  const { data: profile, error } = await supabase
    .from('business_profiles')
    .insert({
      name: data.name,
      website: data.website,
      offer_description: data.offer_description,
      tone_of_voice: data.tone_of_voice,
      audience_filter: data.audience_filter || {},
    })
    .select()
    .single();

  if (error) throw error;
  return profile;
}

export async function updateBusinessProfile(
  id: string,
  data: Partial<{
    name: string;
    website: string;
    offer_description: string;
    tone_of_voice: string;
    audience_filter: any;
  }>
) {
  const supabase = createBrowserClient();
  const { data: profile, error } = await supabase
    .from('business_profiles')
    .update(data)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return profile;
}

export async function getActiveBusinessProfile(userId: string) {
  const supabase = createBrowserClient();
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('active_business_profile_id')
    .eq('id', userId)
    .maybeSingle();

  if (userError) throw userError;
  if (!user || !user.active_business_profile_id) return null;

  const { data: profile, error: profileError } = await supabase
    .from('business_profiles')
    .select('*')
    .eq('id', user.active_business_profile_id)
    .maybeSingle();

  if (profileError) throw profileError;
  return profile;
}

export async function switchActiveBusinessProfile(userId: string, profileId: string) {
  const supabase = createBrowserClient();
  const { data: user, error } = await supabase
    .from('users')
    .update({ active_business_profile_id: profileId })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return user;
}

// ==========================================
// 2. LEADS
// ==========================================

export async function importLeads(profileId: string, filePath?: string) {
  console.log(`[SERVICE] ImportLeads: Sourcing leads for business profile ${profileId}...`);
  const userFileProvided = !!filePath;
  const dataSource = resolveDataSource(userFileProvided, filePath);
  
  const rawLeads = await dataSource.getLeads();
  if (rawLeads.length === 0) {
    return [];
  }

  const supabase = createBrowserClient();
  const importedLeads: any[] = [];

  for (const raw of rawLeads) {
    try {
      const { data: lead, error } = await supabase
        .from('leads')
        .insert({
          business_profile_id: profileId,
          name: raw.name,
          job_title: raw.job_title,
          company_name: raw.company_name,
          industry: raw.industry,
          location: raw.location,
          company_size: raw.company_size,
          description: raw.description,
          email: raw.email,
          phone: raw.phone,
          linkedin_url: raw.linkedin_url,
          funding_stage: raw.funding_stage,
          raw_extra: raw.raw_extra || {},
          data_origin: raw.data_origin,
          status: 'new',
        })
        .select()
        .single();

      if (error) {
        console.warn(`[WARNING] Skipping lead ${raw.email}: ${error.message}`);
        continue;
      }

      if (lead) {
        importedLeads.push(lead);
        // Fire orchestration trigger chain asynchronously
        triggerLeadOrchestration(lead.id).catch((err) => {
          console.error(`[ERROR] Trigger failed for Lead ${lead.id}: ${err.message}`);
        });
      }
    } catch (err: any) {
      console.warn(`[WARNING] Skipping lead ${raw.email} due to error: ${err.message}`);
    }
  }

  return importedLeads;
}

export async function createLead(leadData: any) {
  const supabase = createBrowserClient();
  const { data: lead, error } = await supabase
    .from('leads')
    .insert(leadData)
    .select()
    .single();

  if (error) throw error;
  
  // Initiate orchestration
  triggerLeadOrchestration(lead.id).catch((err) => {
    console.error(`[ERROR] Orchestration trigger failed for Lead ${lead.id}: ${err.message}`);
  });
  
  return lead;
}

export async function updateLead(leadId: string, leadData: any) {
  const supabase = createBrowserClient();
  const { data: lead, error } = await supabase
    .from('leads')
    .update(leadData)
    .eq('id', leadId)
    .select()
    .single();

  if (error) throw error;
  return lead;
}

export async function deleteLead(leadId: string) {
  const supabase = createBrowserClient();
  const { data: lead, error } = await supabase
    .from('leads')
    .delete()
    .eq('id', leadId)
    .select();

  if (error) throw error;
  return lead;
}

export async function listLeads(profileId: string, filters?: { status?: string; scoreMin?: number }) {
  const supabase = createBrowserClient();
  let query = supabase.from('leads').select('*').eq('business_profile_id', profileId);

  if (filters?.status) {
    query = query.eq('status', filters.status);
  }
  if (filters?.scoreMin !== undefined) {
    query = query.filter('lead_score', 'gte', filters.scoreMin);
  }

  const { data: leads, error } = await query;
  if (error) throw error;
  return leads;
}

// ==========================================
// 3. LEAD RESEARCH (read-only)
// ==========================================

export async function getResearchByLead(leadId: string) {
  const supabase = createBrowserClient();
  const { data: research, error } = await supabase
    .from('lead_research')
    .select('*')
    .eq('lead_id', leadId)
    .maybeSingle();

  if (error) throw error;
  return research;
}

// ==========================================
// 4. CAMPAIGNS
// ==========================================

export async function createCampaign(data: {
  business_profile_id: string;
  name: string;
  sequence_steps: any[];
  is_active?: boolean;
}) {
  const supabase = createBrowserClient();
  const { data: campaign, error } = await supabase
    .from('campaigns')
    .insert({
      business_profile_id: data.business_profile_id,
      name: data.name,
      sequence_steps: data.sequence_steps,
      is_active: data.is_active || false,
    })
    .select()
    .single();

  if (error) throw error;
  return campaign;
}

export async function saveCampaignDraft(campaignId: string, data: any) {
  const supabase = createBrowserClient();
  const { data: campaign, error } = await supabase
    .from('campaigns')
    .update(data)
    .eq('id', campaignId)
    .select()
    .single();

  if (error) throw error;
  return campaign;
}

export async function scheduleCampaign(campaignId: string) {
  const supabase = createBrowserClient();
  const { data: campaign, error } = await supabase
    .from('campaigns')
    .update({ is_active: true })
    .eq('id', campaignId)
    .select()
    .single();

  if (error) throw error;
  return campaign;
}

export async function listCampaigns(profileId: string) {
  const supabase = createBrowserClient();
  const { data: campaigns, error } = await supabase
    .from('campaigns')
    .select('*')
    .eq('business_profile_id', profileId);

  if (error) throw error;
  return campaigns;
}

// ==========================================
// 5. MESSAGES
// ==========================================

export async function listMessagesByCampaign(campaignId: string) {
  const supabase = createBrowserClient();
  const { data: messages, error } = await supabase
    .from('messages')
    .select('*')
    .eq('campaign_id', campaignId);

  if (error) throw error;
  return messages;
}

export async function listMessagesPendingApproval(profileId: string) {
  const supabase = createBrowserClient();
  const { data: leads } = await supabase
    .from('leads')
    .select('id')
    .eq('business_profile_id', profileId);
    
  if (!leads || leads.length === 0) return [];
  const leadIds = leads.map((l: any) => l.id);

  const { data: messages, error } = await supabase
    .from('messages')
    .select('*')
    .eq('approval_status', 'pending')
    .filter('lead_id', 'in', `(${leadIds.join(',')})`);

  if (error) throw error;
  return messages;
}

export async function updateMessageApprovalStatus(
  messageId: string,
  status: 'pending' | 'approved' | 'rejected'
) {
  const supabase = createBrowserClient();
  const { data: message, error } = await supabase
    .from('messages')
    .update({ approval_status: status })
    .eq('id', messageId)
    .select()
    .single();

  if (error) throw error;

  if (status === 'approved') {
    // Fire dispatch asynchronously
    triggerMessageDispatch(messageId).catch((err) => {
      console.error(`[ERROR] triggerMessageDispatch failed for Message ${messageId}: ${err.message}`);
    });
  }

  return message;
}

export async function triggerMessageDispatch(messageId: string): Promise<void> {
  const supabase = createBrowserClient();

  const { data: message, error: msgError } = await supabase
    .from('messages')
    .select('*')
    .eq('id', messageId)
    .maybeSingle();

  if (msgError || !message) {
    console.error(`[DISPATCH] Failed to load message: ${messageId}`);
    return;
  }

  if (message.approval_status !== 'approved') {
    console.log(`[DISPATCH] Message ${messageId} is not approved (status: ${message.approval_status}). Skipping.`);
    return;
  }

  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('*')
    .eq('id', message.lead_id)
    .maybeSingle();

  if (leadError || !lead) {
    console.error(`[DISPATCH] Failed to load lead for message: ${message.lead_id}`);
    return;
  }

  const profileId = lead.business_profile_id;
  const start = Date.now();

  try {
    const dispatchLead = {
      id: lead.id,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      linkedin_url: lead.linkedin_url,
      company_name: lead.company_name,
      job_title: lead.job_title
    };

    // Transition status to 'queued' in database first
    await supabase.from('messages').update({ approval_status: 'queued' }).eq('id', messageId);
    console.log(`[DISPATCH] Message ${message.id} set to 'queued' in database.`);

    console.log(`[DISPATCH] Executing Dispatch Agent for Message ${message.id}...`);
    const results = await runDispatchAgent([message], [dispatchLead]);

    if (results && results.length > 0) {
      const res = results[0];
      const duration = Date.now() - start;

      // Update message details
      const updatePayload: any = {
        approval_status: res.status,
        sent_at: res.status === 'sent' ? res.sentAt : null
      };

      await supabase.from('messages').update(updatePayload).eq('id', messageId);

      // Write agent log
      await writeAgentLog({
        business_profile_id: profileId,
        agent_type: 'dispatch',
        status: res.status === 'sent' ? 'success' : 'error',
        input_payload: { messageId, leadId: lead.id },
        output_payload: { status: res.status, errorMessage: res.errorMessage || null },
        duration_ms: duration,
        error_message: res.errorMessage
      });

      // Update CRM stage and notes
      let crmRecord = await getCRMRecordByLead(lead.id).catch(() => null);
      if (!crmRecord) {
        // Create a CRM record if missing
        const { data: newCrm } = await supabase.from('crm_records').insert({ lead_id: lead.id, crm_stage: 'lead' }).select().single();
        crmRecord = newCrm;
      }

      if (res.status === 'sent') {
        await updateCRMStage(lead.id, 'contacted');
        await addCRMNote(lead.id, `[Dispatch Agent] Successfully sent outreach message via ${res.channel.toUpperCase()}.\nDetails: ${JSON.stringify(res.deliveryDetails)}`);
      } else {
        await updateCRMStage(lead.id, 'bounced');
        await addCRMNote(lead.id, `[Dispatch Agent] Outreach message via ${res.channel.toUpperCase()} bounced/failed.\nError: ${res.errorMessage}`);
      }

      // Check if lead status should transition to 'sent' or 'error'
      const { data: allMessages } = await supabase.from('messages').select('approval_status').eq('lead_id', lead.id);
      const statuses = (allMessages || []).map((m: any) => m.approval_status);

      if (statuses.includes('failed') || statuses.includes('bounced')) {
        await supabase.from('leads').update({ status: 'error' }).eq('id', lead.id);
      } else if (statuses.every((s: string) => s === 'sent' || s === 'rejected')) {
        await supabase.from('leads').update({ status: 'sent' }).eq('id', lead.id);
      } else {
        await supabase.from('leads').update({ status: 'approved' }).eq('id', lead.id);
      }
    }
  } catch (err: any) {
    console.error(`[DISPATCH] Error during message dispatch: ${err.message}`);
    const duration = Date.now() - start;
    
    await writeAgentLog({
      business_profile_id: profileId,
      agent_type: 'dispatch',
      status: 'error',
      input_payload: { messageId, leadId: lead.id },
      output_payload: { error: err.message },
      duration_ms: duration,
      error_message: err.message
    });

    await supabase.from('leads').update({ status: 'error' }).eq('id', lead.id);
  }
}

// ==========================================
// 6. CRM RECORDS
// ==========================================

export async function getCRMRecordByLead(leadId: string) {
  const supabase = createBrowserClient();
  const { data: crm, error } = await supabase
    .from('crm_records')
    .select('*')
    .eq('lead_id', leadId)
    .maybeSingle();

  if (error) throw error;
  return crm;
}

export async function updateCRMStage(leadId: string, stage: string) {
  const supabase = createBrowserClient();
  const { data: crm, error } = await supabase
    .from('crm_records')
    .update({ crm_stage: stage, synced_at: new Date().toISOString() })
    .eq('lead_id', leadId)
    .select()
    .single();

  if (error) throw error;
  return crm;
}

export async function addCRMNote(leadId: string, note: string) {
  const supabase = createBrowserClient();
  const { data: current } = await supabase
    .from('crm_records')
    .select('notes')
    .eq('lead_id', leadId)
    .maybeSingle();

  const newNotes = current?.notes ? `${current.notes}\n\n${note}` : note;

  const { data: crm, error } = await supabase
    .from('crm_records')
    .update({ notes: newNotes, synced_at: new Date().toISOString() })
    .eq('lead_id', leadId)
    .select()
    .single();

  if (error) throw error;
  return crm;
}

// ==========================================
// 7. AGENT LOGS
// ==========================================

export async function writeAgentLog(logData: {
  business_profile_id: string;
  agent_type: string;
  status: 'success' | 'error' | 'retry';
  input_payload: any;
  output_payload: any;
  duration_ms: number;
  error_message?: string;
}) {
  const supabase = createBrowserClient();
  const { data: log, error } = await supabase
    .from('agent_logs')
    .insert({
      business_profile_id: logData.business_profile_id,
      agent_type: logData.agent_type,
      status: logData.status,
      input_payload: logData.input_payload,
      output_payload: logData.output_payload,
      duration_ms: logData.duration_ms,
      error_message: logData.error_message,
    })
    .select()
    .single();

  if (error) throw error;
  return log;
}

export async function listAgentLogsByAgent(profileId: string, agentType: string) {
  const supabase = createBrowserClient();
  const { data: logs, error } = await supabase
    .from('agent_logs')
    .select('*')
    .eq('business_profile_id', profileId)
    .eq('agent_type', agentType);

  if (error) throw error;
  return logs;
}

// ==========================================
// 8. ANALYTICS (FUNNEL, CAMPAIGNS, AGENTS)
// ==========================================

export async function getFunnelSummary(profileId: string) {
  const supabase = createBrowserClient();
  const { data: leads, error } = await supabase
    .from('leads')
    .select('status')
    .eq('business_profile_id', profileId);

  if (error) throw error;

  const counts: Record<string, number> = {
    new: 0, qualified: 0, rejected: 0, researched: 0, ranked: 0, drafted: 0, approved: 0, sent: 0, error: 0
  };

  leads?.forEach((lead: any) => {
    if (counts[lead.status] !== undefined) {
      counts[lead.status]++;
    }
  });

  return counts;
}

export async function getCampaignSummary(profileId: string) {
  const supabase = createBrowserClient();
  const { data: campaigns } = await supabase
    .from('campaigns')
    .select('id, name')
    .eq('business_profile_id', profileId);

  if (!campaigns || campaigns.length === 0) return [];

  const summaries = [];
  for (const camp of campaigns) {
    const { data: messages } = await supabase
      .from('messages')
      .select('approval_status')
      .eq('campaign_id', camp.id);

    const counts = { pending: 0, approved: 0, rejected: 0 };
    messages?.forEach((msg: any) => {
      if (msg.approval_status === 'pending') counts.pending++;
      else if (msg.approval_status === 'approved') counts.approved++;
      else if (msg.approval_status === 'rejected') counts.rejected++;
    });

    summaries.push({
      campaign_id: camp.id,
      name: camp.name,
      pending: counts.pending,
      approved: counts.approved,
      rejected: counts.rejected,
      total: (messages || []).length
    });
  }

  return summaries;
}

export async function getAgentSummary(profileId: string) {
  const supabase = createBrowserClient();
  const { data: logs, error } = await supabase
    .from('agent_logs')
    .select('agent_type, status, duration_ms')
    .eq('business_profile_id', profileId);

  if (error) throw error;

  const summaries: Record<string, { runs: number; errors: number; total_duration: number }> = {};

  logs?.forEach((log: any) => {
    if (!summaries[log.agent_type]) {
      summaries[log.agent_type] = { runs: 0, errors: 0, total_duration: 0 };
    }
    summaries[log.agent_type].runs++;
    summaries[log.agent_type].total_duration += log.duration_ms;
    if (log.status === 'error') {
      summaries[log.agent_type].errors++;
    }
  });

  return Object.entries(summaries).map(([agent, stats]) => ({
    agent,
    runs: stats.runs,
    errors: stats.errors,
    avg_duration_ms: Math.round(stats.runs > 0 ? stats.total_duration / stats.runs : 0)
  }));
}

// ==========================================
// 5. ORCHESTRATION PIPELINE CHAIN
// ==========================================

export async function triggerLeadOrchestration(leadId: string): Promise<void> {
  const supabase = createBrowserClient();

  const { data: lead, error } = await supabase
    .from('leads')
    .select('*')
    .eq('id', leadId)
    .maybeSingle();

  if (error || !lead) {
    console.error(`[ORCHESTRATION] Failed to load lead for orchestration: ${leadId}`);
    return;
  }

  const profileId = lead.business_profile_id;

  // Helper retry wrapper running agents with exponential backoff & logging
  async function runWithRetry<T>(
    agentName: string,
    fn: () => Promise<T>,
    maxAttempts = 3
  ): Promise<{ result: T | null; error: Error | null }> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const start = Date.now();
      try {
        const res = await fn();
        const duration = Date.now() - start;
        
        await writeAgentLog({
          business_profile_id: profileId,
          agent_type: agentName,
          status: 'success',
          input_payload: { leadId },
          output_payload: { success: true },
          duration_ms: duration,
        });
        
        return { result: res, error: null };
      } catch (err: any) {
        lastError = err;
        const duration = Date.now() - start;
        
        console.warn(`[WARNING] Orchestration: Agent ${agentName} run attempt ${attempt} failed: ${err.message}`);
        
        await writeAgentLog({
          business_profile_id: profileId,
          agent_type: agentName,
          status: attempt < maxAttempts ? 'retry' : 'error',
          input_payload: { leadId },
          output_payload: { error: err.message },
          duration_ms: duration,
          error_message: err.message,
        });

        if (attempt < maxAttempts) {
          // Exponential backoff delay
          await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempt) * 100));
        }
      }
    }
    return { result: null, error: lastError };
  }

  // Orchestrator Step transitions
  if (lead.status === 'new') {
    console.log(`[ORCHESTRATION] Lead ${lead.name || lead.email} matches status 'new'. Invoking Scout...`);
    const { result: scoutResult, error } = await runWithRetry('scout', async () => {
      return await runScoutAgent([lead]);
    });

    if (error || !scoutResult || scoutResult.length === 0) {
      await supabase.from('leads').update({ status: 'error' }).eq('id', leadId);
      return;
    }

    const updated = scoutResult[0];
    await supabase
      .from('leads')
      .update({
        scout_score: updated.scout_score,
        status: updated.status,
        model_fallback_used: updated.model_fallback_used,
      })
      .eq('id', leadId);

    // If qualified, automatically queue next handler
    if (updated.status === 'qualified') {
      await triggerLeadOrchestration(leadId);
    }
  } 
  
  else if (lead.status === 'qualified') {
    console.log(`[ORCHESTRATION] Lead ${lead.name || lead.email} matches status 'qualified'. Invoking Research...`);
    const { result: researchResult, error } = await runWithRetry('research', async () => {
      return await runResearchAgent([lead]);
    });

    if (error || !researchResult || researchResult.length === 0) {
      await supabase.from('leads').update({ status: 'error' }).eq('id', leadId);
      return;
    }

    const updated = researchResult[0];
    
    // Persist industry classification into lead_research
    await supabase.from('lead_research').insert({
      lead_id: leadId,
      industry_classification: updated.industry_classification,
      company_info: {},
      tech_stack: [],
      funding_info: {},
      hiring_activity: {},
      public_signals: {},
    });

    await supabase
      .from('leads')
      .update({
        status: 'researched',
        model_fallback_used: updated.model_fallback_used,
      })
      .eq('id', leadId);

    // Move to next step
    await triggerLeadOrchestration(leadId);
  } 
  
  else if (lead.status === 'researched') {
    console.log(`[ORCHESTRATION] Lead ${lead.name || lead.email} matches status 'researched'. Invoking Persona...`);
    
    const { data: research } = await supabase
      .from('lead_research')
      .select('industry_classification')
      .eq('lead_id', leadId)
      .maybeSingle();

    const industryClass = research?.industry_classification || 'Technology';

    const { result: personaResult, error } = await runWithRetry('persona', async () => {
      const leadForPersona = { ...lead, industry_classification: industryClass };
      return await runPersonaAgent([leadForPersona]);
    });

    if (error || !personaResult || personaResult.length === 0) {
      await supabase.from('leads').update({ status: 'error' }).eq('id', leadId);
      return;
    }

    const updated = personaResult[0];
    await supabase
      .from('leads')
      .update({
        lead_score: updated.lead_score,
        fit_narrative: updated.fit_narrative,
        priority_tier: updated.priority_tier,
        status: 'ranked',
      })
      .eq('id', leadId);

    // Move to next step
    await triggerLeadOrchestration(leadId);
  } 
  
  else if (lead.status === 'ranked') {
    console.log(`[ORCHESTRATION] Lead ${lead.name || lead.email} matches status 'ranked'. Checking for active campaign...`);
    
    const { data: campaigns } = await supabase
      .from('campaigns')
      .select('*')
      .eq('business_profile_id', profileId)
      .eq('is_active', true);

    if (campaigns && campaigns.length > 0) {
      const activeCampaign = campaigns[0];
      console.log(`[ORCHESTRATION] Active campaign found: "${activeCampaign.name}". Invoking Copy...`);

      const { data: research } = await supabase
        .from('lead_research')
        .select('industry_classification')
        .eq('lead_id', leadId)
        .maybeSingle();

      const industryClass = research?.industry_classification || 'Technology';
      const { data: profile } = await supabase.from('business_profiles').select('*').eq('id', profileId).maybeSingle();

      const { result: copyResult, error } = await runWithRetry('copy', async () => {
        const leadForCopy = { ...lead, industry_classification: industryClass };
        return await runCopyAgent(
          leadForCopy as any,
          activeCampaign.id,
          activeCampaign.sequence_steps || [],
          profile as any
        );
      });

      if (error || !copyResult) {
        await supabase.from('leads').update({ status: 'error' }).eq('id', leadId);
        return;
      }

      if (copyResult.length > 0) {
        await supabase.from('messages').insert(copyResult);
      }

      await supabase.from('leads').update({ status: 'drafted' }).eq('id', leadId);
      console.log(`[ORCHESTRATION] Copy processing complete. Status for ${lead.name} -> drafted`);
    } else {
      console.log(`[ORCHESTRATION] No active campaign running for Profile ${profileId}. Lead remains 'ranked'.`);
    }
  }
}

export async function generateOptimizationReport(profileId: string) {
  const supabase = createBrowserClient();
  
  // Get all leads of this profile
  const { data: leads } = await supabase
    .from('leads')
    .select('*')
    .eq('business_profile_id', profileId);

  if (!leads || leads.length === 0) return null;

  // Get all messages for these leads
  const leadIds = leads.map((l: any) => l.id);
  const { data: messages } = await supabase
    .from('messages')
    .select('*')
    .filter('lead_id', 'in', `(${leadIds.join(',')})`);

  const reportData = await runOptimizerAgent(
    (messages || []) as any[],
    (leads || []) as any[],
    profileId
  );

  // Insert report
  const { data: report, error } = await supabase
    .from('optimization_reports')
    .insert({
      business_profile_id: profileId,
      report_data: reportData
    })
    .select()
    .single();

  if (error) throw error;
  return report;
}
