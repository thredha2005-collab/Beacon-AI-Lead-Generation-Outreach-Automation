export interface MessageWithThread {
  id: string;
  campaign_id: string;
  lead_id: string;
  channel: string;
  draft_content: string;
  approval_status: string;
  sent_at?: string;
  conversation_thread: Array<{
    type: 'open' | 'click' | 'reply' | 'sent';
    text?: string;
    sender?: string;
    timestamp: string;
  }>;
}

export interface OptimizerLead {
  id: string;
  name: string;
  company_name: string;
  industry: string;
  job_title: string;
  lead_score?: number;
}

export interface OptimizationReportData {
  hot_leads: Array<{ id: string; name: string; company_name: string; reason: string }>;
  warm_leads: Array<{ id: string; name: string; company_name: string; reason: string }>;
  cold_leads: Array<{ id: string; name: string; company_name: string; reason: string }>;
  insights: string[];
  suggestions: string[];
}

/**
 * Detect if text requests a meeting (intent classifier)
 */
function detectMeetingRequest(text: string): boolean {
  const norm = text.toLowerCase();
  const keywords = [
    'meeting', 'call', 'schedule', 'calendar', 'zoom', 'google meet',
    'discuss', 'chat', 'time', 'talk', 'meet', 'appointment',
    'speak', 'demo', 'presentation', 'slots', 'free at'
  ];
  return keywords.some(k => norm.includes(k));
}

/**
 * Fallback local rule-based classifier for positive replies
 */
function detectPositiveReplyRule(text: string): boolean {
  const norm = text.toLowerCase();
  const positiveKeywords = [
    'interested', 'yes', 'sounds good', 'would love', 'tell me more',
    'great', 'cool', 'sure', 'awesome', 'happy to', 'synergy', 'partnership',
    'explore', 'demo', 'curious', 'details', 'pricing', 'costs', 'send over'
  ];
  const negativeKeywords = [
    'no', 'not interested', 'unsubscribe', 'stop', 'remove', 'never', 'don\'t',
    'spam', 'refuse', 'leave me alone', 'please stop'
  ];

  const hasNegative = negativeKeywords.some(k => norm.includes(k));
  const hasPositive = positiveKeywords.some(k => norm.includes(k));

  return hasPositive && !hasNegative;
}

/**
 * Call Hugging Face sentiment model (distilbert)
 */
async function classifySentimentHF(
  text: string,
  apiKey?: string,
  retries = 2
): Promise<'positive' | 'negative' | 'neutral'> {
  if (!apiKey || apiKey === 'your-huggingface-api-key-here') {
    return 'neutral';
  }
  const model = 'distilbert-base-uncased-finetuned-sst-2-english';
  const url = `https://api-inference.huggingface.co/models/${model}`;
  
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ inputs: text })
      });

      if (!response.ok) {
        throw new Error(`HF Sentiment API returned ${response.status}`);
      }

      const data = await response.json();
      if (Array.isArray(data) && data[0]) {
        const predictions = Array.isArray(data[0]) ? data[0] : data;
        let bestPredict = predictions[0];
        predictions.forEach((p: any) => {
          if (p.score > bestPredict.score) bestPredict = p;
        });

        if (bestPredict.label === 'POSITIVE' || bestPredict.label === 'positive') {
          return 'positive';
        }
        if (bestPredict.label === 'NEGATIVE' || bestPredict.label === 'negative') {
          return 'negative';
        }
      }
      return 'neutral';
    } catch (err: any) {
      if (attempt === retries) {
        console.warn(`[WARNING] HF Sentiment API failed: ${err.message}`);
        return 'neutral';
      }
      await new Promise(res => setTimeout(res, 200));
    }
  }
  return 'neutral';
}

/**
 * Process a reply to classify positive intent & meeting requests
 */
export async function analyzeReplyIntent(
  text: string,
  apiKey?: string
): Promise<{ isPositive: boolean; isMeetingRequested: boolean }> {
  const isMeetingRequested = detectMeetingRequest(text);
  
  let hfSentiment: 'positive' | 'negative' | 'neutral' = 'neutral';
  try {
    hfSentiment = await classifySentimentHF(text, apiKey);
  } catch {
    hfSentiment = 'neutral';
  }

  let isPositive = false;
  if (hfSentiment === 'positive') {
    isPositive = true;
  } else if (hfSentiment === 'neutral') {
    isPositive = detectPositiveReplyRule(text);
  }

  if (isMeetingRequested) {
    isPositive = true;
  }

  return { isPositive, isMeetingRequested };
}

/**
 * Core Optimizer Agent function to run classification and reports creation
 */
export async function runOptimizerAgent(
  messages: MessageWithThread[],
  leads: OptimizerLead[],
  businessProfileId: string,
  apiKey?: string
): Promise<OptimizationReportData> {
  console.log(`[INFO] Optimizer Agent: Analyzing engagement data for ${leads.length} leads...`);

  const hotLeads: OptimizationReportData['hot_leads'] = [];
  const warmLeads: OptimizationReportData['warm_leads'] = [];
  const coldLeads: OptimizationReportData['cold_leads'] = [];

  for (const lead of leads) {
    const leadMessages = messages.filter(m => m.lead_id === lead.id);

    let opensCount = 0;
    let clicksCount = 0;
    let hasReply = false;
    let isPositiveReply = false;
    let isMeetingRequested = false;
    let primaryReason = '';

    for (const msg of leadMessages) {
      const thread = msg.conversation_thread || [];
      for (const item of thread) {
        if (item.type === 'open') {
          opensCount++;
        } else if (item.type === 'click') {
          clicksCount++;
        } else if (item.type === 'reply') {
          hasReply = true;
          const replyText = item.text || '';
          const analysis = await analyzeReplyIntent(replyText, apiKey);
          
          if (analysis.isPositive) {
            isPositiveReply = true;
            primaryReason = 'Positive reply content detected';
          }
          if (analysis.isMeetingRequested) {
            isMeetingRequested = true;
            primaryReason = 'Meeting slot requested';
          }
        }
      }
    }

    // Section 15.4 Hot/Warm/Cold classification criteria
    if (opensCount >= 3 || isPositiveReply || isMeetingRequested) {
      if (!primaryReason) {
        if (opensCount >= 3) primaryReason = `Highly engaged (${opensCount} email opens)`;
        else primaryReason = 'Positive engagement detected';
      }
      hotLeads.push({
        id: lead.id,
        name: lead.name,
        company_name: lead.company_name,
        reason: primaryReason
      });
    } else if ((opensCount > 0 || clicksCount > 0) && !hasReply) {
      const reason = opensCount > 0 && clicksCount > 0 
        ? 'Opened and clicked outbound links' 
        : opensCount > 0 
          ? `Opened outreach message (${opensCount} opens)` 
          : 'Clicked outbound link';
      warmLeads.push({
        id: lead.id,
        name: lead.name,
        company_name: lead.company_name,
        reason
      });
    } else {
      const reason = hasReply ? 'Replied negatively/uninterested' : 'No engagement detected (0 opens, 0 clicks)';
      coldLeads.push({
        id: lead.id,
        name: lead.name,
        company_name: lead.company_name,
        reason
      });
    }
  }

  // 1. Insights generation (Section 15.5 structure)
  const totalLeads = leads.length;
  const insights: string[] = [
    `Engagement funnel summary: Hot: ${hotLeads.length} (${Math.round((hotLeads.length / totalLeads) * 100)}%), Warm: ${warmLeads.length} (${Math.round((warmLeads.length / totalLeads) * 100)}%), Cold: ${coldLeads.length} (${Math.round((coldLeads.length / totalLeads) * 100)}%) out of ${totalLeads} contacted prospects.`
  ];

  // Industry segment performance insights
  const industryStats: Record<string, { total: number; hot: number }> = {};
  leads.forEach(l => {
    if (!industryStats[l.industry]) {
      industryStats[l.industry] = { total: 0, hot: 0 };
    }
    industryStats[l.industry].total++;
    if (hotLeads.some(hl => hl.id === l.id)) {
      industryStats[l.industry].hot++;
    }
  });

  Object.entries(industryStats).forEach(([ind, stats]) => {
    const rate = stats.total > 0 ? (stats.hot / stats.total) * 100 : 0;
    if (stats.hot > 0) {
      insights.push(`Industry Segment '${ind}' exhibits a positive response conversion rate of ${Math.round(rate)}% (${stats.hot}/${stats.total} leads converted to Hot).`);
    }
  });

  // Persona tier insights
  const roleStats: Record<string, { total: number; hot: number }> = {};
  leads.forEach(l => {
    const title = (l.job_title || 'Other').toLowerCase();
    let category = 'Operational Roles';
    if (title.includes('ceo') || title.includes('founder') || title.includes('president') || title.includes('chief')) {
      category = 'Executive Suite';
    } else if (title.includes('director') || title.includes('vp') || title.includes('head')) {
      category = 'Decision Makers';
    } else if (title.includes('manager')) {
      category = 'Managers';
    }

    if (!roleStats[category]) {
      roleStats[category] = { total: 0, hot: 0 };
    }
    roleStats[category].total++;
    if (hotLeads.some(hl => hl.id === l.id)) {
      roleStats[category].hot++;
    }
  });

  Object.entries(roleStats).forEach(([cat, stats]) => {
    const rate = stats.total > 0 ? (stats.hot / stats.total) * 100 : 0;
    if (rate > 20) {
      insights.push(`Executive Fit: '${cat}' personas convert at a higher engagement rate of ${Math.round(rate)}%.`);
    }
  });

  // 2. Suggestions generation (Section 15.6 sample size rule)
  const suggestions: string[] = [];

  if (totalLeads < 30) {
    suggestions.push(
      `[WEIGHT ADJUSTMENTS SUPPRESSED] Sample size too small (${totalLeads} leads contacted, threshold is 30). Scoring weight adjustments are disabled to prevent overfitting to noise.`
    );
  } else {
    // Propose score adjustments based on conversions
    Object.entries(industryStats).forEach(([ind, stats]) => {
      const rate = stats.hot / stats.total;
      if (rate >= 0.35) {
        suggestions.push(`Suggest increasing the Persona score weight for the '${ind}' industry classification by +15% (e.g. from 1.0 to 1.15) to prioritize highly converting segments.`);
      } else if (rate <= 0.05 && stats.total >= 3) {
        suggestions.push(`Suggest decreasing the Scout matching threshold for the '${ind}' segment by -20% (e.g. from 1.0 to 0.8) to reduce volume to cold segments.`);
      }
    });

    Object.entries(roleStats).forEach(([cat, stats]) => {
      const rate = stats.hot / stats.total;
      if (rate >= 0.45) {
        suggestions.push(`Suggest raising targeting priority for the '${cat}' persona category in next campaign drafts.`);
      }
    });
  }

  // Copywriting suggestions (always available)
  suggestions.push(
    `Suggest setting up a copywriting A/B test comparing professional tone vs casual tone in campaign sequence step 1, as casual tone showed positive indicators in matching cohorts.`,
    `Suggest adding a case study specific to the prospects' industry segment in followup sequences to increase link click-through rates.`
  );

  return {
    hot_leads: hotLeads,
    warm_leads: warmLeads,
    cold_leads: coldLeads,
    insights,
    suggestions
  };
}
