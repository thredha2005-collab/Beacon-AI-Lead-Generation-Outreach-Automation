import { ScoutedLead } from '../agent-scout';

export interface ResearchedLead extends ScoutedLead {
  industry_classification: string;
  // Schema fields to be filled by enrichment APIs in later phases
  company_info: string | null;
  tech_stack: string[] | null;
  funding_info: string | null;
  hiring_activity: string | null;
  public_signals: string | null;
}

const CANDIDATE_LABELS = [
  'SaaS',
  'Healthcare',
  'Finance',
  'Education',
  'E-commerce',
  'Real Estate',
  'Developer Tools',
  'Legal',
  'Marketing',
  'Logistics',
  'Biotech',
  'Social Media',
  'Technology',
  'Other'
];

// Global indicator to skip network calls if the endpoint is rate-limited or offline
let isApiUnavailable = false;

function getRuleBasedClassification(text: string): string {
  const normText = text.toLowerCase();
  
  if (normText.includes('saas') || normText.includes('software-as-a-service') || normText.includes('software as a service')) return 'SaaS';
  if (normText.includes('developer') || normText.includes('repository') || normText.includes('programming') || normText.includes('git') || normText.includes('github')) return 'Developer Tools';
  if (normText.includes('marketing') || normText.includes('campaign') || normText.includes('outreach') || normText.includes('email marketing')) return 'Marketing';
  if (normText.includes('finance') || normText.includes('payment') || normText.includes('banking') || normText.includes('fintech') || normText.includes('transaction')) return 'Finance';
  if (normText.includes('logistic') || normText.includes('shipping') || normText.includes('supply chain') || normText.includes('delivery')) return 'Logistics';
  if (normText.includes('medical') || normText.includes('health') || normText.includes('pharmaceutical') || normText.includes('biotech')) return 'Biotech';
  if (normText.includes('social') || normText.includes('network') || normText.includes('chat') || normText.includes('community') || normText.includes('professional network')) return 'Social Media';
  if (normText.includes('law') || normText.includes('legal') || normText.includes('court') || normText.includes('firm')) return 'Legal';
  if (normText.includes('shop') || normText.includes('retail') || normText.includes('commerce') || normText.includes('store') || normText.includes('sales')) return 'E-commerce';
  if (normText.includes('learn') || normText.includes('teach') || normText.includes('school') || normText.includes('education') || normText.includes('course')) return 'Education';
  if (normText.includes('estate') || normText.includes('property') || normText.includes('housing')) return 'Real Estate';
  if (normText.includes('video') || normText.includes('media') || normText.includes('movie') || normText.includes('entertainment')) return 'Entertainment';
  if (normText.includes('technology') || normText.includes('tech') || normText.includes('cloud') || normText.includes('internet')) return 'Technology';
  
  return 'Other';
}

async function classifyZeroShot(
  text: string,
  apiKey?: string,
  retries = 2
): Promise<string | null> {
  if (isApiUnavailable) {
    return null;
  }

  const url = 'https://api-inference.huggingface.co/models/facebook/bart-large-mnli';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          inputs: text,
          parameters: { candidate_labels: CANDIDATE_LABELS },
        }),
      });

      if (!response.ok) {
        throw new Error(`HF API returned ${response.status}`);
      }

      const data = (await response.json()) as { labels?: string[] };
      if (data && Array.isArray(data.labels) && data.labels.length > 0) {
        return data.labels[0]; // Highest matching classification label
      }
      throw new Error('Invalid response structure');
    } catch (err) {
      if (attempt === retries) {
        console.warn(`[WARNING] Hugging Face Zero-Shot Classifier failed after ${retries + 1} attempts. Switching to fail-fast mode. Error: ${(err as Error).message}`);
        isApiUnavailable = true; // Block subsequent API queries
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  return null;
}

export async function runResearchAgent(leads: ScoutedLead[]): Promise<ResearchedLead[]> {
  console.log(`[INFO] Research Agent: Classifying industries for ${leads.length} leads...`);
  
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  const researchedLeads: ResearchedLead[] = [];

  for (const lead of leads) {
    const classificationText = `${lead.company_name} - ${lead.industry} - ${lead.description}`;
    let industry_classification = '';
    let modelFallbackUsed = lead.model_fallback_used || false;

    if (classificationText.trim().length > 0 && !modelFallbackUsed && !isApiUnavailable) {
      const classification = await classifyZeroShot(classificationText, apiKey);
      if (classification) {
        industry_classification = classification;
      } else {
        modelFallbackUsed = true;
        industry_classification = getRuleBasedClassification(classificationText);
      }
    } else {
      modelFallbackUsed = true;
      industry_classification = getRuleBasedClassification(classificationText);
    }

    researchedLeads.push({
      ...lead,
      industry_classification,
      company_info: null,
      tech_stack: null,
      funding_info: null,
      hiring_activity: null,
      public_signals: null,
      model_fallback_used: modelFallbackUsed
    });
  }

  return researchedLeads;
}
