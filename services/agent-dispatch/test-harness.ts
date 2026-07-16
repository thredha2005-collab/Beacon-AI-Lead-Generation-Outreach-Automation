import Table from 'cli-table3';
import { resolveDataSource } from '../shared/data-source';
import { runScoutAgent } from '../agent-scout';
import { runResearchAgent } from '../agent-research';
import { runPersonaAgent } from '../agent-persona';
import { runCopyAgent, CampaignSequenceStep } from '../agent-copy';
import { runDispatchAgent, DispatchMessage, DispatchLead } from './index';

async function main() {
  console.log('=====================================================');
  console.log('    BEACON STANDALONE DISPATCH AGENT TEST HARNESS    ');
  console.log('=====================================================\n');

  console.log('[INFO] Sourcing and prepping test leads...');
  const dataSource = resolveDataSource(false); // Hugging Face Fallback
  const rawLeads = await dataSource.getLeads();

  // Pick top 4 leads for testing and configure them for different cases:
  // - Lead 1: Normal SMTP email dispatch
  // - Lead 2: SMTP Bounce test (email includes 'bounce')
  // - Lead 3: SMTP Failure test (email includes 'fail')
  // - Lead 4: WhatsApp dispatch
  const testLeads = rawLeads.slice(0, 4);
  if (testLeads.length >= 1) testLeads[0].email = 'alex.carter@normaltech.com';
  if (testLeads.length >= 2) testLeads[1].email = 'bounce-test@badinbox.com';
  if (testLeads.length >= 3) testLeads[2].email = 'fail-smtp-test@brokenhost.com';
  if (testLeads.length >= 4) {
    testLeads[3].phone = '+1-555-0199';
    testLeads[3].email = 'whatsapp.user@chat.com';
  }

  // 1. Run Scout
  const scouted = await runScoutAgent(testLeads);
  const qualified = scouted.filter(l => l.status === 'qualified');

  // 2. Run Research
  const researched = await runResearchAgent(qualified);

  // 3. Run Persona
  const personaLeads = await runPersonaAgent(researched);
  const rankedLeads: any[] = personaLeads.map(l => ({
    ...l,
    id: `lead-${Math.random().toString(36).substr(2, 5)}`,
    status: 'ranked'
  }));

  console.log(`[SUCCESS] Generated ${rankedLeads.length} ranked test leads.`);

  // 4. Run Copy Agent to generate message drafts
  const profile = {
    id: 'test-profile-id',
    offer_description: 'custom AI agent integrations and automated sales prospecting pipelines',
    tone_of_voice: 'professional'
  };

  const sequenceSteps: CampaignSequenceStep[] = [
    { step: 1, channel: 'email', delay_hours: 0 },
    { step: 2, channel: 'linkedin', delay_hours: 24 }
  ];

  console.log('[INFO] Drafting outreach messages...');
  const allMessages: DispatchMessage[] = [];
  
  for (const lead of rankedLeads) {
    // Modify campaign sequence step for lead 4 to whatsapp to test WhatsApp dispatcher
    const steps: CampaignSequenceStep[] = lead.email === 'whatsapp.user@chat.com'
      ? [{ step: 1, channel: 'whatsapp', delay_hours: 0 }]
      : sequenceSteps;

    const drafts = await runCopyAgent(lead, 'campaign-q3', steps, profile);
    drafts.forEach((d, idx) => {
      allMessages.push({
        id: `msg-${lead.name.replace(/\s+/g, '-').toLowerCase()}-${idx + 1}`,
        campaign_id: d.campaign_id,
        lead_id: lead.id,
        sequence_step: d.sequence_step,
        channel: d.channel,
        draft_content: d.draft_content,
        approval_status: 'approved' // Simulate manual approval state
      });
    });
  }

  const dispatchLeads: DispatchLead[] = rankedLeads.map(l => ({
    id: l.id,
    name: l.name,
    email: l.email,
    phone: l.phone,
    linkedin_url: l.linkedin_url,
    company_name: l.company_name,
    job_title: l.job_title
  }));

  // 5. Test strict approval enforcement (rejection test)
  console.log('\n--- 1. Testing Rejection Flow for Unapproved Messages ---');
  const pendingMessage: DispatchMessage = {
    id: 'msg-unapproved-test',
    campaign_id: 'campaign-q3',
    lead_id: dispatchLeads[0].id,
    sequence_step: 1,
    channel: 'email',
    draft_content: 'Test content for unapproved message',
    approval_status: 'pending' // Initial status is pending approval
  };

  console.log(`[TEST] Initial status for test message: '${pendingMessage.approval_status}'`);
  try {
    console.log(`[TEST] Attempting to dispatch message with status '${pendingMessage.approval_status}'...`);
    await runDispatchAgent([pendingMessage], dispatchLeads);
    console.error(`[FAIL] Unapproved message was not rejected!`);
  } catch (err: any) {
    console.log(`[SUCCESS] Rejection verified: Got expected error:\n  => "${err.message}"`);
  }

  // 6. Test successful approve -> queue -> mock-send flow
  console.log('\n--- 2. Testing Approve -> Queue -> Mock-Send Flow ---');
  
  // Approve the message
  pendingMessage.approval_status = 'approved';
  console.log(`[TEST] User approved message. Status updated to: '${pendingMessage.approval_status}'`);

  // Move to queued status
  pendingMessage.approval_status = 'queued';
  console.log(`[TEST] Dispatcher picked up message. Status updated to: '${pendingMessage.approval_status}'`);

  // Reset back to 'approved' so Dispatch Agent will process it, and verify successful send
  pendingMessage.approval_status = 'approved';
  
  const singleResult = await runDispatchAgent([pendingMessage], dispatchLeads, {
    rateLimitDelayMs: 0,
    simulateBounceRate: 0,
    simulateFailureRate: 0
  });

  if (singleResult && singleResult[0]) {
    const res = singleResult[0];
    console.log(`[TEST] Dispatch completed. Status updated to: '${res.status.toUpperCase()}' at timestamp ${res.sentAt}`);
  }

  // 7. Run full dispatch queue simulation for the remaining messages
  console.log('\n--- 3. Running Bulk Dispatch Queue Simulation ---');
  console.log(`[INFO] Processing ${allMessages.length} approved messages...`);
  
  const results = await runDispatchAgent(allMessages, dispatchLeads, {
    rateLimitDelayMs: 100,
    simulateBounceRate: 0,
    simulateFailureRate: 0
  });

  // 8. Output Table Results
  const table = new Table({
    head: ['Recipient Name', 'Channel', 'Contact info', 'Status', 'Sent At', 'Ref / Error Message'],
    colWidths: [18, 12, 28, 10, 24, 40]
  });

  results.forEach(res => {
    const lead = dispatchLeads.find(l => l.id === res.leadId);
    const contactInfo = res.deliveryDetails?.recipientContact || 'N/A';
    const refOrError = res.status === 'sent' 
      ? `Ref: ${res.deliveryDetails?.messageId}`
      : `Err: ${res.errorMessage}`;

    table.push([
      lead?.name || 'N/A',
      res.channel.toUpperCase(),
      contactInfo,
      res.status.toUpperCase(),
      res.sentAt,
      refOrError
    ]);
  });

  console.log('\n--- Dispatch Agent Bulk Run Results ---');
  console.log(table.toString());
}

main().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
