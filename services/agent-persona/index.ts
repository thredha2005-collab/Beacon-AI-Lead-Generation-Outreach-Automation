import { ResearchedLead } from '../agent-research';

export interface PersonaLead extends ResearchedLead {
  lead_score: number;
  fit_narrative: string;
  priority_tier: 'high' | 'medium' | 'low';
}

function getRoleFitScore(role: string): number {
  const norm = role.toLowerCase();
  if (norm.includes('ceo') || norm.includes('founder') || norm.includes('owner')) {
    return 100;
  }
  if (norm.includes('sales') || norm.includes('growth') || norm.includes('biz') || norm.includes('business development')) {
    return 95;
  }
  if (norm.includes('product') || norm.includes('cto') || norm.includes('technology') || norm.includes('engineering')) {
    return 80;
  }
  if (norm.includes('marketing') || norm.includes('head of')) {
    return 70;
  }
  return 50;
}

function getSizeFitScore(size: string): number {
  const norm = size.toLowerCase();
  if (norm === '51-200') return 100;
  if (norm === '201-500') return 90;
  if (norm === '10-50') return 80;
  if (norm === '501-1000') return 70;
  if (norm === '1000+') return 50;
  return 60;
}

function getStageFitScore(stage: string): number {
  const norm = stage.toLowerCase();
  if (norm === 'series a' || norm === 'series b') return 100;
  if (norm === 'seed') return 85;
  if (norm === 'bootstrapped') return 80;
  if (norm === 'series c') return 75;
  return 60;
}

export async function runPersonaAgent(leads: ResearchedLead[]): Promise<PersonaLead[]> {
  console.log(`[INFO] Persona Agent: Analyzing target persona fit for ${leads.length} leads...`);
  
  const useLLMNarrative = process.env.USE_LLM_NARRATIVE === 'true';
  const personaLeads: PersonaLead[] = [];

  for (const lead of leads) {
    const roleFit = getRoleFitScore(lead.job_title || '');
    const sizeFit = getSizeFitScore(lead.company_size || '');
    const stageFit = getStageFitScore(lead.funding_stage || '');

    // Weighted Fit Score: 40% Role Fit, 30% Size Fit, 30% Stage Fit
    const lead_score = Math.round(roleFit * 0.4 + sizeFit * 0.3 + stageFit * 0.3);

    let priority_tier: 'high' | 'medium' | 'low' = 'low';
    if (lead_score >= 85) {
      priority_tier = 'high';
    } else if (lead_score >= 60) {
      priority_tier = 'medium';
    }

    let fit_narrative = '';
    if (useLLMNarrative) {
      const openRouterKey = process.env.OPENROUTER_API_KEY;
      const openRouterBase = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';

      if (openRouterKey && openRouterKey !== 'your-openrouter-api-key-here') {
        try {
          const response = await fetch(`${openRouterBase}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${openRouterKey}`,
              'HTTP-Referer': 'https://beacon-platform.local',
              'X-Title': 'Beacon AI Platform',
            },
            body: JSON.stringify({
              model: 'openrouter/auto',
              messages: [
                { role: 'system', content: 'You are a B2B sales analyst. Write a brief 2-3 sentence fit narrative explaining why this lead is a good prospect.' },
                { role: 'user', content: `Lead: ${lead.name}, Role: ${lead.job_title}, Company: ${lead.company_name}, Industry: ${lead.industry_classification || 'Technology'}, Size: ${lead.company_size}, Funding: ${lead.funding_stage}, Score: ${lead_score}/100, Priority: ${priority_tier}` }
              ],
              max_tokens: 150,
              temperature: 0.6,
            })
          });

          if (response.ok) {
            const data = await response.json();
            const content = data.choices?.[0]?.message?.content;
            if (content) {
              fit_narrative = content.trim();
              console.log(`[INFO] Persona Agent: Generated LLM narrative for ${lead.name}`);
            }
          }
        } catch (err: any) {
          console.warn(`[WARNING] OpenRouter narrative failed for ${lead.name}: ${err.message}`);
        }
      }

      // Fallback if OpenRouter failed
      if (!fit_narrative) {
        fit_narrative = `Lead ${lead.name} (${lead.job_title}) is a prime candidate due to strong alignment with enterprise growth needs in the ${lead.industry_classification} segment. Score: ${lead_score}/100.`;
      }
    } else {
      // Free template fallback
      fit_narrative = `Lead ${lead.name || 'Prospect'} serves as a ${lead.job_title || 'key contact'} at ${lead.company_name || 'their company'} within the ${lead.industry_classification || 'relevant'} space. Based on their company size (${lead.company_size || 'unknown'}) and funding stage (${lead.funding_stage || 'unknown'}), they match the B2B target persona parameters with a lead score of ${lead_score}/100. Recommend ${priority_tier === 'high' ? 'immediate priority' : 'standard queue'} campaigns.`;
    }

    personaLeads.push({
      ...lead,
      lead_score,
      fit_narrative,
      priority_tier
    });
  }

  return personaLeads;
}
