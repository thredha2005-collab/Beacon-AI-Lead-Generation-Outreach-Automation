import * as fs from 'fs';
import * as path from 'path';
import Table from 'cli-table3';
import { resolveDataSource } from '../shared/data-source';
import { runScoutAgent } from '../agent-scout';
import { runResearchAgent } from '../agent-research';
import { runPersonaAgent } from '../agent-persona';

async function main() {
  console.log('=====================================================');
  console.log('   BEACON AI CORE PIPELINE HARNESS (PHASE 2 VALIDATION)   ');
  console.log('=====================================================\n');

  // Simple CLI argument parsing
  const args = process.argv.slice(2);
  const fileIndex = args.indexOf('--file');
  let filePath: string | undefined = undefined;

  if (fileIndex !== -1 && fileIndex + 1 < args.length) {
    filePath = args[fileIndex + 1];
  }

  const userFileProvided = !!filePath;
  const dataSource = resolveDataSource(userFileProvided, filePath);
  
  const sourceName = userFileProvided ? `User Upload (${filePath})` : 'Hugging Face Hub Fallback (saas-companies)';
  console.log(`[INFO] Sourcing data from: ${sourceName}`);

  try {
    // 1. Fetch raw leads
    const rawLeads = await dataSource.getLeads();
    if (rawLeads.length === 0) {
      console.log('[INFO] No leads found. Exiting.');
      return;
    }
    console.log(`[SUCCESS] Sourced ${rawLeads.length} raw leads.`);

    // 2. Scout Agent processing
    const scoutedLeads = await runScoutAgent(rawLeads);

    // 3. Research Agent processing
    const researchedLeads = await runResearchAgent(scoutedLeads);

    // 4. Persona Agent fit scoring
    const personaLeads = await runPersonaAgent(researchedLeads);

    // 5. Generate Console Table
    const table = new Table({
      head: ['Name', 'Company', 'Scout Score', 'Status', 'Industry Class', 'Lead Score', 'Origin'],
      colWidths: [18, 20, 13, 12, 18, 12, 15]
    });

    personaLeads.forEach((lead) => {
      table.push([
        lead.name || 'N/A',
        lead.company_name || 'N/A',
        lead.scout_score,
        lead.status,
        lead.industry_classification,
        lead.lead_score,
        lead.data_origin
      ]);
    });

    console.log('\n--- Pipeline Results ---');
    console.log(table.toString());

    // 6. Print Summary
    const total = personaLeads.length;
    const qualified = personaLeads.filter((l) => l.status === 'qualified').length;
    const pctQualified = ((qualified / total) * 100).toFixed(1);
    
    const sumScout = personaLeads.reduce((acc, l) => acc + l.scout_score, 0);
    const avgScout = (sumScout / total).toFixed(1);

    const sumLead = personaLeads.reduce((acc, l) => acc + l.lead_score, 0);
    const avgLead = (sumLead / total).toFixed(1);

    console.log('\n--- Execution Summary ---');
    console.log(`- Data Source Used   : ${userFileProvided ? 'User CSV Upload' : 'Hugging Face Fallback'}`);
    console.log(`- Total Leads Sourced: ${total}`);
    console.log(`- Qualified Leads    : ${qualified} (${pctQualified}%)`);
    console.log(`- Avg Scout Score    : ${avgScout} / 100`);
    console.log(`- Avg Lead Score     : ${avgLead} / 100`);

    // 7. Write JSON Output
    const outputDir = path.join(__dirname, 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilePath = path.join(outputDir, `run-${timestamp}.json`);
    
    fs.writeFileSync(outputFilePath, JSON.stringify(personaLeads, null, 2), 'utf8');
    console.log(`\n[SUCCESS] Full pipeline output written to:\n  ${outputFilePath}`);

  } catch (error) {
    console.error(`\n[FATAL ERROR] Pipeline failed: ${(error as Error).message}`);
    process.exit(1);
  }
}

main();
