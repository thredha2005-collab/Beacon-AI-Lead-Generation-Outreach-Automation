import * as fs from 'fs';
import * as path from 'path';
import Table from 'cli-table3';
import { createBrowserClient } from '../../apps/web/lib/supabase/client';
import { 
  createBusinessProfile, 
  createCampaign, 
  importLeads,
  updateMessageApprovalStatus
} from '../../apps/web/lib/services/platform-service';

async function main() {
  console.log('=====================================================');
  console.log('  BEACON BACKEND PIPELINE HARNESS (PHASE 3 VALIDATION)  ');
  console.log('=====================================================\n');

  // Simple CLI argument parsing
  const args = process.argv.slice(2);
  const fileIndex = args.indexOf('--file');
  let filePath: string | undefined = undefined;

  if (fileIndex !== -1 && fileIndex + 1 < args.length) {
    filePath = args[fileIndex + 1];
  }

  const supabase = createBrowserClient();

  try {
    // 1. Setup a Test Business Profile
    console.log('[INFO] Setting up database environment profiles...');
    const profile = await createBusinessProfile({
      name: 'Beacon Tech Solutions',
      website: 'beacontech.io',
      offer_description: 'custom AI agent integrations and automated sales prospecting pipelines',
      tone_of_voice: 'professional'
    });
    await supabase.from('users').update({ active_business_profile_id: profile.id }).eq('id', 'd3b07384-d113-4ec5-a587-f13cf7001234');
    console.log(`[SUCCESS] Active Business Profile created: ${profile.name} (ID: ${profile.id})`);

    // 2. Setup a Test Active Campaign
    const campaign = await createCampaign({
      business_profile_id: profile.id,
      name: 'Enterprise Outbound Q3',
      is_active: true,
      sequence_steps: [
        { step: 1, channel: 'email', delay_hours: 0 },
        { step: 2, channel: 'linkedin', delay_hours: 24 }
      ]
    });
    console.log(`[SUCCESS] Active Campaign created: "${campaign.name}" with 2 steps.`);

    // 3. Trigger Leads Sourcing
    console.log(`[INFO] Sourcing leads for import...`);
    const importedLeads = await importLeads(profile.id, filePath);
    
    if (importedLeads.length === 0) {
      console.log('[ERROR] Sourced 0 leads. Exiting.');
      return;
    }
    console.log(`[SUCCESS] Sourced and queued ${importedLeads.length} leads in database.`);

    // 4. Polling leads table until every lead reaches a terminal status (drafted, rejected, or error)
    console.log('\n[INFO] Event-driven orchestration triggers active. Polling status transitions...');
    const startPolling = Date.now();
    let leadsList: any[] = [];
    let completed = false;

    while (!completed) {
      const { data: leads, error } = await supabase
        .from('leads')
        .select('*')
        .eq('business_profile_id', profile.id);

      if (error) throw error;
      leadsList = leads || [];
      
      completed = leadsList.every((l: any) => ['drafted', 'rejected', 'error'].includes(l.status));
      
      // Print a dot to indicate progress
      process.stdout.write('.');
      
      if (!completed) {
        // Poll every 800ms
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
    
    console.log(`\n[SUCCESS] All leads processed through scouting, research, persona, and copywriting in ${((Date.now() - startPolling) / 1000).toFixed(1)}s.`);

    // 4.5. Query drafted messages and simulate user manual approval to trigger Dispatch Agent!
    console.log('\n[INFO] Simulating manual user approval to trigger Dispatch Agent...');
    const { data: draftedMessages, error: messagesErr } = await supabase
      .from('messages')
      .select('id, approval_status')
      .filter('lead_id', 'in', `(${leadsList.map((l: any) => l.id).join(',')})`)
      .eq('approval_status', 'pending');

    if (messagesErr) throw messagesErr;

    if (draftedMessages && draftedMessages.length > 0) {
      console.log(`[INFO] Found ${draftedMessages.length} pending messages. Triggering approval and dispatch...`);
      for (const msg of draftedMessages) {
        await updateMessageApprovalStatus(msg.id, 'approved');
      }
    } else {
      console.log('[WARNING] No pending outreach message drafts found to dispatch.');
    }

    // 4.6. Poll leads again until every lead reaches a final terminal status (sent, rejected, or error)
    console.log('\n[INFO] Dispatch Agent active. Polling final status transitions (sent, error)...');
    completed = false;
    const startDispatchPolling = Date.now();
    while (!completed) {
      const { data: leads, error } = await supabase
        .from('leads')
        .select('*')
        .eq('business_profile_id', profile.id);

      if (error) throw error;
      leadsList = leads || [];
      
      completed = leadsList.every((l: any) => ['sent', 'rejected', 'error'].includes(l.status));
      
      process.stdout.write('.');
      if (!completed) {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
    console.log(`\n[SUCCESS] All leads processed through dispatch in ${((Date.now() - startDispatchPolling) / 1000).toFixed(1)}s.`);

    // 5. Query Messages & Logs for details
    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .filter('lead_id', 'in', `(${leadsList.map((l: any) => l.id).join(',')})`);

    const { data: logs } = await supabase
      .from('agent_logs')
      .select('*')
      .eq('business_profile_id', profile.id);

    // 6. Print Summary Table
    const table = new Table({
      head: ['Name', 'Company', 'Scout Score', 'Status', 'Lead Score', 'Drafts Gen', 'Gen Mode'],
      colWidths: [18, 20, 13, 12, 12, 12, 12]
    });

    leadsList.forEach((lead: any) => {
      const leadMessages = (messages || []).filter((m: any) => m.lead_id === lead.id);
      const draftsCount = leadMessages.length;
      const genMode = leadMessages[0]?.generation_mode || '-';

      table.push([
        lead.name || 'N/A',
        lead.company_name || 'N/A',
        lead.scout_score !== null ? lead.scout_score : '-',
        lead.status,
        lead.lead_score !== null ? lead.lead_score : '-',
        draftsCount,
        genMode
      ]);
    });

    console.log('\n--- Orchestration Run Results ---');
    console.log(table.toString());

    // 7. Print Agent Execution Logs counts
    console.log('\n--- Agent Execution Statistics (agent_logs) ---');
    const logCounts: Record<string, { success: number; error: number; retry: number }> = {};
    
    (logs || []).forEach((log: any) => {
      if (!logCounts[log.agent_type]) {
        logCounts[log.agent_type] = { success: 0, error: 0, retry: 0 };
      }
      if (log.status === 'success') logCounts[log.agent_type].success++;
      if (log.status === 'error') logCounts[log.agent_type].error++;
      if (log.status === 'retry') logCounts[log.agent_type].retry++;
    });

    const logTable = new Table({
      head: ['Agent Type', 'Success Runs', 'Failed Runs', 'Retry Attempts'],
      colWidths: [18, 15, 15, 15]
    });

    Object.entries(logCounts).forEach(([agent, counts]) => {
      logTable.push([
        agent.toUpperCase(),
        counts.success,
        counts.error,
        counts.retry
      ]);
    });
    console.log(logTable.toString());

  } catch (error) {
    console.error(`\n[FATAL ERROR] Backend pipeline failed: ${(error as Error).message}`);
    process.exit(1);
  }
}

main();
