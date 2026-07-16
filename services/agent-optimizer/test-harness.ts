import Table from 'cli-table3';
import { createBrowserClient } from '../../apps/web/lib/supabase/client';
import { 
  runOptimizerAgent, 
  MessageWithThread, 
  OptimizerLead 
} from './index';

async function main() {
  console.log('=====================================================');
  console.log('    BEACON STANDALONE OPTIMIZER AGENT TEST HARNESS   ');
  console.log('=====================================================\n');

  const supabase = createBrowserClient();

  // 1. Setup mock business profile
  const profileId = 'opt-test-profile-123';

  // 2. Fabricate 5 test leads (Low Sample Size Cohort)
  const lowSampleLeads: OptimizerLead[] = [
    { id: 'lead-opt-1', name: 'Alice Smith', company_name: 'Logistics Pro', industry: 'Logistics', job_title: 'Operations Director' },
    { id: 'lead-opt-2', name: 'Bob Jones', company_name: 'Cyber Shield', industry: 'Cybersecurity', job_title: 'CEO & Founder' },
    { id: 'lead-opt-3', name: 'Charlie Brown', company_name: 'Edu Learn', industry: 'Education', job_title: 'Director of Curriculum' },
    { id: 'lead-opt-4', name: 'Diana Prince', company_name: 'Law Partners', industry: 'Legal', job_title: 'Managing Partner' },
    { id: 'lead-opt-5', name: 'Evan Wright', company_name: 'Health Corp', industry: 'Biotech', job_title: 'SDR Team Lead' }
  ];

  // 3. Fabricate outreach messages with threads
  const lowSampleMessages: MessageWithThread[] = [
    // Lead 1: Hot via 3+ opens
    {
      id: 'msg-opt-1',
      campaign_id: 'camp-opt-q3',
      lead_id: 'lead-opt-1',
      channel: 'email',
      draft_content: 'Pitch logistics software',
      approval_status: 'sent',
      conversation_thread: [
        { type: 'open', timestamp: '2026-07-13T06:00:00Z' },
        { type: 'open', timestamp: '2026-07-13T07:00:00Z' },
        { type: 'open', timestamp: '2026-07-13T08:00:00Z' }
      ]
    },
    // Lead 2: Hot via positive reply / meeting request
    {
      id: 'msg-opt-2',
      campaign_id: 'camp-opt-q3',
      lead_id: 'lead-opt-2',
      channel: 'email',
      draft_content: 'Pitch cybersecurity solutions',
      approval_status: 'sent',
      conversation_thread: [
        { type: 'open', timestamp: '2026-07-13T06:00:00Z' },
        { type: 'reply', sender: 'prospect', text: 'Yes, this sounds interesting! Let\'s schedule a call next Tuesday afternoon.', timestamp: '2026-07-13T06:30:00Z' }
      ]
    },
    // Lead 3: Warm via opened/clicked but no reply
    {
      id: 'msg-opt-3',
      campaign_id: 'camp-opt-q3',
      lead_id: 'lead-opt-3',
      channel: 'linkedin',
      draft_content: 'Connect with curriculum director',
      approval_status: 'sent',
      conversation_thread: [
        { type: 'open', timestamp: '2026-07-13T06:00:00Z' },
        { type: 'click', timestamp: '2026-07-13T06:05:00Z' }
      ]
    },
    // Lead 4: Cold due to negative reply
    {
      id: 'msg-opt-4',
      campaign_id: 'camp-opt-q3',
      lead_id: 'lead-opt-4',
      channel: 'email',
      draft_content: 'Pitch legal tech tools',
      approval_status: 'sent',
      conversation_thread: [
        { type: 'open', timestamp: '2026-07-13T06:00:00Z' },
        { type: 'reply', sender: 'prospect', text: 'No, do not email me again. Unsubscribe.', timestamp: '2026-07-13T06:10:00Z' }
      ]
    },
    // Lead 5: Cold due to zero engagement
    {
      id: 'msg-opt-5',
      campaign_id: 'camp-opt-q3',
      lead_id: 'lead-opt-5',
      channel: 'whatsapp',
      draft_content: 'Pitch team scheduling',
      approval_status: 'sent',
      conversation_thread: []
    }
  ];

  // =========================================================================
  // SCENARIO 1: Run Optimizer Agent on Small Cohort (n = 5 < 30)
  // =========================================================================
  console.log('--- Scenario 1: Running Optimizer Agent on Small Sample Size (n = 5) ---');
  const report1 = await runOptimizerAgent(lowSampleMessages, lowSampleLeads, profileId);

  // Print classifications
  const table1 = new Table({
    head: ['Prospect Name', 'Company Name', 'Industry', 'Scored Segment', 'Conversion Reason'],
    colWidths: [18, 18, 16, 18, 40]
  });

  const allClassifiedLeads = [
    ...report1.hot_leads.map(hl => ({ ...hl, category: 'HOT' })),
    ...report1.warm_leads.map(wl => ({ ...wl, category: 'WARM' })),
    ...report1.cold_leads.map(cl => ({ ...cl, category: 'COLD' }))
  ];

  allClassifiedLeads.forEach(l => {
    const original = lowSampleLeads.find(ol => ol.id === l.id);
    table1.push([
      l.name,
      l.company_name,
      original?.industry || 'N/A',
      l.category,
      l.reason
    ]);
  });

  console.log('\n--- Standalone Classification Table (n=5) ---');
  console.log(table1.toString());

  console.log('\n--- Generated Insights ---');
  report1.insights.forEach(ins => console.log(`• ${ins}`));

  console.log('\n--- Generated Suggestions (Weight Adjustments Suppressed) ---');
  report1.suggestions.forEach(sug => console.log(`• ${sug}`));

  // Verify weight suppression logic
  const hasSuppressionLog = report1.suggestions.some(s => s.includes('WEIGHT ADJUSTMENTS SUPPRESSED'));
  if (hasSuppressionLog) {
    console.log('\n[SUCCESS] Verification PASS: Weight adjustment suggestions correctly suppressed for sample size < 30.');
  } else {
    console.error('\n[FAIL] Verification FAIL: Weight adjustment suggestions were not suppressed for small sample size!');
  }

  // =========================================================================
  // SCENARIO 2: Run Optimizer Agent on Large Cohort (n = 35 >= 30)
  // =========================================================================
  console.log('\n=========================================================================');
  console.log('--- Scenario 2: Running Optimizer Agent on Large Sample Size (n = 35) ---');
  console.log('=========================================================================');

  const largeSampleLeads: OptimizerLead[] = [];
  const largeSampleMessages: MessageWithThread[] = [];

  for (let idx = 1; idx <= 35; idx++) {
    const leadId = `lead-opt-large-${idx}`;
    // Assign 12 leads to Logistics, 8 to Biotech, rest to other industries to trigger weight proposals
    const industry = idx <= 12 ? 'Logistics' : idx <= 20 ? 'Biotech' : 'Marketing';
    const job_title = idx % 3 === 0 ? 'CEO & Founder' : 'Operations Manager';
    
    largeSampleLeads.push({
      id: leadId,
      name: `Prospect Large ${idx}`,
      company_name: `Company Large ${idx}`,
      industry,
      job_title
    });

    // Make 8 Logistics leads HOT, 0 Biotech leads HOT to trigger increase/decrease scoring proposals
    let thread: any[] = [];
    if (industry === 'Logistics' && idx <= 8) {
      thread = [
        { type: 'open', timestamp: '2026-07-13T06:00:00Z' },
        { type: 'reply', sender: 'prospect', text: 'Yes, we are highly interested in your software integrations! Call us.', timestamp: '2026-07-13T06:40:00Z' }
      ];
    } else if (industry === 'Marketing' && idx % 2 === 0) {
      thread = [{ type: 'open', timestamp: '2026-07-13T06:00:00Z' }]; // Warm leads
    }

    largeSampleMessages.push({
      id: `msg-opt-large-${idx}`,
      campaign_id: 'camp-opt-large',
      lead_id: leadId,
      channel: 'email',
      draft_content: 'Bulk test drafts content',
      approval_status: 'sent',
      conversation_thread: thread
    });
  }

  const report2 = await runOptimizerAgent(largeSampleMessages, largeSampleLeads, profileId);

  console.log('\n--- Generated Insights (n=35) ---');
  report2.insights.forEach(ins => console.log(`• ${ins}`));

  console.log('\n--- Generated Suggestions (Weight Adjustments Active) ---');
  report2.suggestions.forEach(sug => console.log(`• ${sug}`));

  // Verify weight adjustment suggestions are generated
  const hasWeightAdjustmentProposals = report2.suggestions.some(s => s.includes('Suggest increasing') || s.includes('Suggest decreasing'));
  if (hasWeightAdjustmentProposals) {
    console.log('\n[SUCCESS] Verification PASS: Weight adjustment suggestions generated successfully for sample size >= 30.');
  } else {
    console.error('\n[FAIL] Verification FAIL: Weight adjustment suggestions were not generated for large sample size!');
  }

  // 4. Save Report to Mock DB
  console.log('\n[INFO] Saving optimization report to database...');
  const { data: dbReport, error } = await supabase
    .from('optimization_reports')
    .insert({
      business_profile_id: profileId,
      report_data: report2
    })
    .select()
    .single();

  if (error) {
    console.error(`[ERROR] Failed to save optimization report to DB: ${error.message}`);
  } else {
    console.log(`[SUCCESS] Optimization report successfully created in mock database. Report ID: ${dbReport.id}`);
  }
}

main().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
