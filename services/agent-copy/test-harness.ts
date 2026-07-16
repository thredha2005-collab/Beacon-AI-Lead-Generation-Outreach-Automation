import { resolveDataSource } from '../shared/data-source';
import { runScoutAgent } from '../agent-scout';
import { runResearchAgent } from '../agent-research';
import { runPersonaAgent, PersonaLead } from '../agent-persona';
import { runCopyAgent, CampaignSequenceStep, BusinessProfileContext } from './index';

async function main() {
  console.log('=====================================================');
  console.log('     BEACON STANDALONE COPY AGENT TEST HARNESS       ');
  console.log('=====================================================\n');

  console.log('[INFO] Generating ranked leads from Phase 5 pipeline...');
  const dataSource = resolveDataSource(false); // Hugging Face Fallback
  const rawLeads = await dataSource.getLeads();
  
  // 1. Run Scout
  const scouted = await runScoutAgent(rawLeads);
  const qualified = scouted.filter(l => l.status === 'qualified');
  console.log(`[INFO] Scouted ${rawLeads.length} leads. ${qualified.length} qualified.`);

  // 2. Run Research
  const researched = await runResearchAgent(qualified);

  // 3. Run Persona
  const personaLeads = await runPersonaAgent(researched);
  
  // Set status to 'ranked'
  const rankedLeads: any[] = personaLeads.map(l => ({
    ...l,
    status: 'ranked'
  }));

  console.log(`[SUCCESS] Generated ${rankedLeads.length} ranked leads.`);

  // 4. Define mock profile & campaign sequence steps
  const profile: BusinessProfileContext = {
    id: 'test-profile-id',
    offer_description: 'custom AI agent integrations and automated sales prospecting pipelines',
    tone_of_voice: 'professional'
  };

  const sequenceSteps: CampaignSequenceStep[] = [
    { step: 1, channel: 'email', delay_hours: 0 },
    { step: 2, channel: 'linkedin', delay_hours: 24 },
    { step: 3, channel: 'whatsapp', delay_hours: 48 }
  ];

  console.log('\n--- Running Copy Agent for Qualified Leads (Template Mode) ---');
  for (const lead of rankedLeads.slice(0, 3)) { // Print first 3 leads for brevity
    console.log(`\n--------------------------------------------------`);
    console.log(`Lead: ${lead.name} (${lead.company_name})`);
    console.log(`Role: ${lead.job_title} | Industry: ${lead.industry_classification}`);
    console.log(`Fit Narrative: ${lead.fit_narrative}`);
    console.log(`--------------------------------------------------`);

    const messages = await runCopyAgent(lead, 'test-campaign-id', sequenceSteps, profile);
    for (const msg of messages) {
      console.log(`\n[Channel: ${msg.channel.toUpperCase()} | Mode: ${msg.generation_mode.toUpperCase()}]`);
      console.log(msg.draft_content);
    }
  }

  // 5. Test LLM Mode (if USE_LLM_COPY is true)
  if (process.env.USE_LLM_COPY === 'true') {
    console.log('\n==================================================');
    console.log('   RUNNING COPY AGENT IN LLM MODE (USE_LLM_COPY=true)   ');
    console.log('==================================================');
    
    const testLead = rankedLeads[0];
    if (testLead) {
      console.log(`\nLead: ${testLead.name} (${testLead.company_name})`);
      const messages = await runCopyAgent(testLead, 'test-campaign-id', sequenceSteps, profile);
      for (const msg of messages) {
        console.log(`\n[Channel: ${msg.channel.toUpperCase()} | Mode: ${msg.generation_mode.toUpperCase()}]`);
        console.log(msg.draft_content);
      }
    }
  }
}

main().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});
