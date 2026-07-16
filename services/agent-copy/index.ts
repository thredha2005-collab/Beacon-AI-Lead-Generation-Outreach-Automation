import { PersonaLead } from '../agent-persona';

export interface CampaignSequenceStep {
  step: number;
  channel: 'email' | 'linkedin' | 'whatsapp';
  delay_hours: number;
}

export interface BusinessProfileContext {
  id: string;
  offer_description: string;
  tone_of_voice: string;
}

export interface GeneratedMessage {
  campaign_id: string;
  lead_id: string;
  sequence_step: number;
  channel: string;
  draft_content: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  generation_mode: 'template' | 'llm';
}

async function callLLM(prompt: string, apiKey?: string): Promise<string | null> {
  // Try OpenRouter first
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
            { role: 'system', content: 'You are a professional B2B sales copywriter. Write concise, personalized outreach messages.' },
            { role: 'user', content: prompt }
          ],
          max_tokens: 350,
          temperature: 0.7,
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OpenRouter API returned ${response.status}: ${errText}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (content) {
        console.log('[INFO] Copy Agent: Successfully generated copy via OpenRouter LLM.');
        return content.trim();
      }
      return null;
    } catch (err: any) {
      console.warn(`[WARNING] OpenRouter LLM failed: ${err.message}. Falling back to template.`);
      return null;
    }
  }

  // Fallback to HuggingFace
  if (!apiKey || apiKey === 'your-huggingface-api-key-here') {
    return null;
  }
  const model = 'mistralai/Mistral-7B-Instruct-v0.2';
  const url = `https://api-inference.huggingface.co/models/${model}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        inputs: `<s>[INST] ${prompt} [/INST]`,
        parameters: { max_new_tokens: 300, temperature: 0.7 }
      })
    });

    if (!response.ok) throw new Error(`HF LLM API returned status ${response.status}`);
    const data = await response.json();
    if (Array.isArray(data) && data[0]?.generated_text) {
      let result = data[0].generated_text as string;
      const instIndex = result.indexOf('[/INST]');
      if (instIndex !== -1) result = result.substring(instIndex + 7).trim();
      return result;
    }
    return null;
  } catch (err: any) {
    console.warn(`[WARNING] LLM Generation API failed: ${err.message}`);
    return null;
  }
}

export async function runCopyAgent(
  lead: PersonaLead,
  campaignId: string,
  sequenceSteps: CampaignSequenceStep[],
  profile: BusinessProfileContext
): Promise<GeneratedMessage[]> {
  console.log(`[INFO] Copy Agent: Generating outreach drafts for Lead ${lead.name} (${lead.company_name})...`);
  
  const useLLMCopy = process.env.USE_LLM_COPY === 'true';
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  const generatedMessages: GeneratedMessage[] = [];

  for (const step of sequenceSteps) {
    let draft_content = '';
    let generation_mode: 'template' | 'llm' = 'template';

    if (useLLMCopy) {
      const prompt = `You are an AI copywriting assistant for Beacon. Generate a personalized outreach message for a prospect.
Prospect Info:
- Name: ${lead.name || 'Prospect'}
- Job Title: ${lead.job_title || 'key contact'}
- Company: ${lead.company_name || 'their company'}
- Industry: ${lead.industry_classification || 'Technology'}
- Scale: ${lead.company_size || 'unknown'}
- Funding Stage: ${lead.funding_stage || 'unknown'}
- Customer Fit Narrative: ${lead.fit_narrative || 'Good fit candidate'}

Company Profile:
- Offer: ${profile.offer_description}
- Tone of Voice: ${profile.tone_of_voice}

Step: ${step.step} in the campaign sequence.
Channel: ${step.channel}

Guidelines:
- Adhere strictly to the requested tone of voice (${profile.tone_of_voice}).
- Reference the prospect's company size, industry classification, and funding stage naturally.
- Focus on how our offer (${profile.offer_description}) aligns with their business and goals.
- Keep it concise and professional.
- Do not include email-like headers/signatures if the channel is whatsapp or linkedin.`;

      const llmResult = await callLLM(prompt, apiKey);
      if (llmResult) {
        draft_content = llmResult;
        generation_mode = 'llm';
      }
    }

    // Fallback template mode (if useLLMCopy = false OR callLLM fails)
    if (!draft_content) {
      generation_mode = 'template';
      const isCasual = profile.tone_of_voice.toLowerCase() === 'casual';

      if (step.channel === 'email') {
        const tonePrefix = isCasual 
          ? `Hey ${lead.name || 'there'},` 
          : `Dear ${lead.name || 'Prospect'},`;

        const bodyText = `I noticed ${lead.company_name || 'your company'} is doing interesting work within the ${lead.industry_classification || 'Technology'} segment. With your current team size of ${lead.company_size || '10-50'} and ${lead.funding_stage || 'growth'} stage alignment, I wanted to reach out. We recently launched a platform to help businesses similar to yours: ${profile.offer_description || 'custom solutions'}. Given your role as ${lead.job_title || 'key contact'}, I thought this might be of interest.`;

        const signoff = isCasual
          ? `Let me know if you are open to a quick chat!\n\nBest,\nBeacon Platform`
          : `We would be honored to discuss potential synergy.\n\nSincerely,\nBeacon Platform`;

        draft_content = `${tonePrefix}\n\n${bodyText}\n\n${signoff}\n\n[Active Agent Outreach Model - ${profile.tone_of_voice} Tone]`;
      } else if (step.channel === 'whatsapp') {
        draft_content = isCasual
          ? `Hey ${lead.name || 'there'}! Noticed your work at ${lead.company_name || 'your company'} in ${lead.industry_classification || 'tech'}. Since you're growing at ${lead.company_size || 'scale'} and in the ${lead.funding_stage || 'growth'} stage, thought you'd like our ${profile.offer_description || 'prospecting solutions'}. Chat soon?`
          : `Hello ${lead.name || 'Prospect'}. I am reaching out regarding ${lead.company_name || 'your company'}'s growth in ${lead.industry_classification || 'tech'}. Given your ${lead.funding_stage || 'current'} stage, we believe our ${profile.offer_description || 'outreach platform'} fits your ${lead.company_size || 'team'} size. Let us know if you have time for a call.`;
      } else {
        // LinkedIn / other fallback
        draft_content = isCasual
          ? `Hi ${lead.name || 'there'}, came across ${lead.company_name || 'your company'} in ${lead.industry_classification || 'tech'}. Love what you're doing. Let's connect!`
          : `Hello ${lead.name || 'Prospect'}. I noticed your profile as ${lead.job_title || 'key contact'} at ${lead.company_name || 'your company'}. I would like to connect to discuss our ${profile.offer_description || 'solutions'} for ${lead.industry_classification || 'your industry'}.`;
      }
    }

    generatedMessages.push({
      campaign_id: campaignId,
      lead_id: lead.id!,
      sequence_step: step.step,
      channel: step.channel,
      draft_content,
      approval_status: 'pending',
      generation_mode
    });
  }

  return generatedMessages;
}

