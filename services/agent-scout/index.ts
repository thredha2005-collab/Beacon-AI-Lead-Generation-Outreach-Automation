import { RawLead } from '../shared/data-source';

export interface ScoutedLead extends RawLead {
  scout_score: number;
  status: 'qualified' | 'rejected';
}

const TARGET_ROLES = [
  'ceo', 'founder', 'cto', 'vp of sales', 
  'director of product', 'head of growth', 'operations director'
];

const TARGET_INDUSTRIES = [
  'saas', 'software', 'technology', 
  'enterprise software', 'fintech', 'cybersecurity', 
  'logistics', 'biotech'
];

const TARGET_LOCATIONS = [
  'san francisco, ca', 'new york, ny', 'london, uk', 
  'austin, tx', 'seattle, wa', 'boston, ma'
];

const TARGET_SIZES = ['10-50', '51-200', '201-500'];
const TARGET_STAGES = ['seed', 'series a', 'series b'];

// Helper to compute cosine similarity
function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0.0;
  let mA = 0.0;
  let mB = 0.0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    mA += a[i] * a[i];
    mB += b[i] * b[i];
  }
  if (mA === 0 || mB === 0) return 0;
  return dot / (Math.sqrt(mA) * Math.sqrt(mB));
}

// Rule-based fallback similarity (simple word overlap / substring match)
function getRuleBasedSimilarity(text: string, targets: string[]): number {
  const normText = text.toLowerCase();
  let maxSim = 0;
  
  for (const target of targets) {
    if (normText === target) {
      return 1.0;
    }
    if (normText.includes(target) || target.includes(normText)) {
      const sim = Math.min(target.length, normText.length) / Math.max(target.length, normText.length);
      maxSim = Math.max(maxSim, sim * 0.85); // Partial substring penalty
    }
    
    // Word overlap coefficient
    const textWords = new Set(normText.split(/\s+/));
    const targetWords = new Set(target.split(/\s+/));
    const intersection = new Set([...textWords].filter(w => targetWords.has(w)));
    if (intersection.size > 0) {
      const overlap = intersection.size / Math.min(textWords.size, targetWords.size);
      maxSim = Math.max(maxSim, overlap * 0.7);
    }
  }
  
  return maxSim;
}

// API client to fetch embeddings from Hugging Face Inference API
async function getAPIEmbeddings(inputs: string[], apiKey?: string, retries = 2): Promise<number[][] | null> {
  const url = 'https://api-inference.huggingface.co/models/sentence-transformers/all-MiniLM-L6-v2';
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
        body: JSON.stringify({ inputs }),
      });

      if (!response.ok) {
        throw new Error(`HF API returned ${response.status}`);
      }

      const data = await response.json();
      if (Array.isArray(data) && data.every(Array.isArray)) {
        return data as number[][];
      }
      throw new Error('Invalid response structure');
    } catch (err) {
      if (attempt === retries) {
        console.warn(`[WARNING] Hugging Face Embedding API failed after ${retries + 1} attempts: ${(err as Error).message}`);
        return null;
      }
      // Wait briefly before retrying
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return null;
}

// Local sentence embedding generator using @xenova/transformers (ONNX in JS)
let localExtractor: any = null;
async function getLocalEmbeddings(inputs: string[], retries = 2): Promise<number[][] | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // Dynamic import to prevent bundler errors if package is missing
      const { pipeline } = await import('@xenova/transformers');
      
      if (!localExtractor) {
        localExtractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
      }
      
      const embeddings: number[][] = [];
      for (const input of inputs) {
        const output = await localExtractor(input, { pooling: 'mean', normalize: true });
        embeddings.push(Array.from(output.data));
      }
      return embeddings;
    } catch (err) {
      if (attempt === retries) {
        console.warn(`[WARNING] Local @xenova/transformers embedding failed: ${(err as Error).message}`);
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return null;
}

export async function runScoutAgent(leads: RawLead[]): Promise<ScoutedLead[]> {
  console.log(`[INFO] Scout Agent: Processing ${leads.length} leads...`);
  
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  
  // Extract all unique strings for batch embedding to optimize performance
  const uniqueJobTitles = Array.from(new Set(leads.map(l => (l.job_title || '').trim()).filter(Boolean)));
  const uniqueIndustries = Array.from(new Set(leads.map(l => (l.industry || '').trim()).filter(Boolean)));
  
  const allInputs = [
    ...TARGET_ROLES,
    ...TARGET_INDUSTRIES,
    ...uniqueJobTitles,
    ...uniqueIndustries
  ];

  let embeddingsMap: Map<string, number[]> = new Map();
  let fallbackNeeded = false;

  if (allInputs.length > 0) {
    console.log('[INFO] Scout Agent: Fetching semantic embeddings for fuzzy matching...');
    // Attempt HF Inference API first (zero cost, fast, no local download size)
    let embeddings = await getAPIEmbeddings(allInputs, apiKey);
    
    // Attempt local @xenova/transformers next
    if (!embeddings) {
      console.log('[INFO] Scout Agent: HF API failed. Attempting local @xenova/transformers execution...');
      embeddings = await getLocalEmbeddings(allInputs);
    }

    if (embeddings && embeddings.length === allInputs.length) {
      allInputs.forEach((input, index) => {
        embeddingsMap.set(input.toLowerCase(), embeddings![index]);
      });
      console.log('[INFO] Scout Agent: Semantic embeddings loaded successfully.');
    } else {
      console.warn('[WARNING] Scout Agent: Embeddings failed. Falling back to rule-based string comparison.');
      fallbackNeeded = true;
    }
  } else {
    fallbackNeeded = true;
  }

  // Calculate scout score for each lead
  const scoutedLeads: ScoutedLead[] = [];

  for (const lead of leads) {
    const leadRole = (lead.job_title || '').toLowerCase().trim();
    const leadIndustry = (lead.industry || '').toLowerCase().trim();
    const leadLocation = (lead.location || '').toLowerCase().trim();
    const leadSize = (lead.company_size || '').toLowerCase().trim();
    const leadStage = (lead.funding_stage || '').toLowerCase().trim();

    let modelFallbackUsed = lead.model_fallback_used || fallbackNeeded;

    // 1. Role Score (weight 30%)
    let roleScore = 0;
    if (leadRole) {
      const leadRoleEmbedding = embeddingsMap.get(leadRole);
      if (leadRoleEmbedding && !modelFallbackUsed) {
        let maxSim = 0;
        TARGET_ROLES.forEach(targetRole => {
          const targetEmbedding = embeddingsMap.get(targetRole);
          if (targetEmbedding) {
            const sim = cosineSimilarity(leadRoleEmbedding, targetEmbedding);
            maxSim = Math.max(maxSim, sim);
          }
        });
        roleScore = Math.max(0, maxSim) * 100;
      } else {
        modelFallbackUsed = true;
        roleScore = getRuleBasedSimilarity(leadRole, TARGET_ROLES) * 100;
      }
    }

    // 2. Industry Score (weight 25%)
    let industryScore = 0;
    if (leadIndustry) {
      const leadIndustryEmbedding = embeddingsMap.get(leadIndustry);
      if (leadIndustryEmbedding && !modelFallbackUsed) {
        let maxSim = 0;
        TARGET_INDUSTRIES.forEach(targetInd => {
          const targetEmbedding = embeddingsMap.get(targetInd);
          if (targetEmbedding) {
            const sim = cosineSimilarity(leadIndustryEmbedding, targetEmbedding);
            maxSim = Math.max(maxSim, sim);
          }
        });
        industryScore = Math.max(0, maxSim) * 100;
      } else {
        modelFallbackUsed = true;
        industryScore = getRuleBasedSimilarity(leadIndustry, TARGET_INDUSTRIES) * 100;
      }
    }

    // 3. Location Score (weight 15%)
    let locationScore = 0;
    if (leadLocation) {
      if (TARGET_LOCATIONS.some(loc => leadLocation.includes(loc) || loc.includes(leadLocation))) {
        locationScore = 100;
      } else if (leadLocation.includes('united states') || leadLocation.includes('usa') || leadLocation.includes('uk') || leadLocation.includes('europe')) {
        locationScore = 60; // Secondary regional fit
      } else {
        locationScore = 20;
      }
    }

    // 4. Company Size Score (weight 15%)
    let sizeScore = 0;
    if (leadSize) {
      if (TARGET_SIZES.includes(leadSize)) {
        sizeScore = 100;
      } else if (leadSize.includes('10-50') || leadSize.includes('51-200') || leadSize.includes('201-500')) {
        sizeScore = 80;
      } else {
        sizeScore = 30;
      }
    }

    // 5. Funding Stage Score (weight 15%)
    let stageScore = 0;
    if (leadStage) {
      if (TARGET_STAGES.includes(leadStage)) {
        stageScore = 100;
      } else if (leadStage === 'series c' || leadStage === 'bootstrapped') {
        stageScore = 70;
      } else {
        stageScore = 30;
      }
    }

    // Weighted sum
    const scout_score = Math.round(
      roleScore * 0.3 + 
      industryScore * 0.25 + 
      locationScore * 0.15 + 
      sizeScore * 0.15 + 
      stageScore * 0.15
    );

    const status = scout_score >= 60 ? 'qualified' : 'rejected';

    scoutedLeads.push({
      ...lead,
      scout_score,
      status,
      model_fallback_used: modelFallbackUsed
    });
  }

  return scoutedLeads;
}
