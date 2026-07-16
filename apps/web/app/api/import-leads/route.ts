/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const MOCK_DB_FILE = path.join(process.cwd(), 'supabase-db-mock.json');

// ─── Helpers ──────────────────────────────────────────────────────────────────

function loadDB() {
  try {
    return JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
  } catch {
    return { business_profiles: [], users: [], leads: [], lead_research: [], campaigns: [], messages: [], crm_records: [], agent_logs: [], optimization_reports: [] };
  }
}

function saveDB(state: any) {
  fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') { inQuotes = !inQuotes; }
    else if (char === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
    else { current += char; }
  }
  result.push(current.trim());
  return result;
}

function parseCSV(content: string): Record<string, string>[] {
  const lines: string[] = [];
  let currentLine = '';
  let inQuotes = false;
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (char === '"') { inQuotes = !inQuotes; currentLine += char; }
    else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (currentLine.trim()) lines.push(currentLine);
      currentLine = '';
      if (char === '\r' && content[i + 1] === '\n') i++;
    } else { currentLine += char; }
  }
  if (currentLine.trim()) lines.push(currentLine);
  if (lines.length === 0) return [];
  const headers = parseCSVLine(lines[0]);
  return lines.slice(1).map(line => {
    const values = parseCSVLine(line);
    const record: Record<string, string> = {};
    headers.forEach((h, i) => { record[h] = values[i] || ''; });
    return record;
  });
}

const CANONICAL_FIELDS = ['name','job_title','company_name','industry','location','company_size','description','email','phone','linkedin_url','funding_stage'] as const;
type CanonicalField = (typeof CANONICAL_FIELDS)[number];

const HEADER_MAPPINGS: Record<CanonicalField, string[]> = {
  name: ['name','fullname','contactname','leadname','person'],
  job_title: ['jobtitle','title','role','position','job'],
  company_name: ['companyname','company','org','organization','namecompany'],
  industry: ['industry','sector','category','vertical'],
  location: ['location','city','country','geography','address'],
  company_size: ['companysize','size','employees','numemployees','companysizeemployees'],
  description: ['description','about','summary','companydescription','details'],
  email: ['email','emailaddress','contactemail'],
  phone: ['phone','phonenumber','telephone','contactphone'],
  linkedin_url: ['linkedinurl','linkedin','linkedinprofile','linkedinlink'],
  funding_stage: ['fundingstage','funding','stage','fundinground'],
};

function normalizeHeader(h: string) { return h.toLowerCase().replace(/[^a-z0-9]/g, ''); }

function mapRecordsToLeads(rawRecords: Record<string, string>[], origin: 'user_upload' | 'huggingface_demo') {
  if (rawRecords.length === 0) return [];
  const firstRowKeys = Object.keys(rawRecords[0]);
  const mapping: Record<string, CanonicalField> = {};
  firstRowKeys.forEach(key => {
    const nk = normalizeHeader(key);
    for (const field of CANONICAL_FIELDS) {
      if (HEADER_MAPPINGS[field].includes(nk)) { mapping[key] = field; break; }
    }
  });
  return rawRecords.map(record => {
    const lead: any = { data_origin: origin, raw_extra: {} };
    Object.entries(record).forEach(([key, val]) => {
      const cf = mapping[key];
      if (cf) lead[cf] = val;
      else lead.raw_extra[key] = val;
    });
    return lead;
  });
}

// ─── Hugging Face fetcher (server-side) ───────────────────────────────────────

async function fetchHuggingFaceLeads() {
  const url = 'https://datasets-server.huggingface.co/rows?dataset=company-enrich%2Fsaas-companies&config=default&split=train&offset=0&length=25';
  
  const namesList = ['Alex Carter','Jordan Smith','Sarah Jenkins','Elena Rostova','Marcus Vance','Yuki Tanaka','Jane Doe','John Doe','David Miller','Sophia Martinez','Liam Chen','Olivia Brown'];
  const jobsList = ['CEO & Founder','Director of Product','VP of Sales','Head of Growth','CTO','Marketing Manager','Business Development Lead'];
  const locationsList = ['San Francisco, CA','London, UK','New York, NY','Austin, TX','Seattle, WA','Boston, MA','Berlin, Germany'];
  const sizesList = ['10-50','51-200','201-500','501-1000','1000+'];
  const stagesList = ['Seed','Series A','Series B','Series C','Bootstrapped'];

  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Beacon-Platform/1.0' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HF API status ${res.status}`);
    const json = await res.json();
    const rows: any[] = (json.rows || []).slice(0, 25).map((r: any) => r.row || r);

    return rows.map((row: any, index: number) => {
      const name = namesList[index % namesList.length];
      const nameParts = name.toLowerCase().split(' ');
      const domain = (row.URL || row.url || 'company.com').replace(/https?:\/\//,'').replace('www.','').split('/')[0];
      return {
        name,
        job_title: jobsList[index % jobsList.length],
        company_name: row.Name || row.name || `Company ${index + 1}`,
        industry: row.Category || row.category || 'Technology',
        location: locationsList[index % locationsList.length],
        company_size: sizesList[index % sizesList.length],
        description: row.Description || row.description || '',
        email: `${nameParts[0]}.${nameParts[1]}@${domain}`,
        phone: `+1-555-${(100 + index).toString()}-${(1000 + index).toString()}`,
        linkedin_url: `https://linkedin.com/in/${nameParts[0]}-${nameParts[1]}`,
        funding_stage: stagesList[index % stagesList.length],
        raw_extra: { keywords: row.Keywords || row.keywords || '', type: row.Type || row.type || '' },
        data_origin: 'huggingface_demo',
      };
    });
  } catch (err) {
    console.warn('[HF Fallback] Using local mock data:', (err as Error).message);
    // Local fallback companies
    const fallbackCompanies = [
      { name: 'Acme Corp', desc: 'Acme Corporation provides anvil shipping and general logistics SaaS platforms.', ind: 'Logistics' },
      { name: 'Globex Corp', desc: 'Globex Corp offers high-tech security, cloud hosting, and software solutions.', ind: 'Cybersecurity' },
      { name: 'Initech', desc: 'Initech creates automated banking database management platforms and compliance tools.', ind: 'Fintech' },
      { name: 'Umbrella Corp', desc: 'Umbrella Corp specializes in biotechnology research and pharmaceutical software.', ind: 'Biotech' },
      { name: 'Hooli', desc: 'Hooli provides enterprise database and search engine SaaS products.', ind: 'Enterprise Software' },
      { name: 'Pied Piper', desc: 'Pied Piper builds compression and data efficiency tools for cloud storage.', ind: 'SaaS' },
      { name: 'Dunder Mifflin Tech', desc: 'DMT offers document management and paper supply chain software.', ind: 'SaaS' },
      { name: 'Bluth Company', desc: 'Bluth Company provides property development and real estate SaaS tools.', ind: 'PropTech' },
      { name: 'Vandelay Industries', desc: 'Vandelay offers latex import/export ERP and supply chain management software.', ind: 'Manufacturing' },
      { name: 'Soylent Corp', desc: 'Soylent Corp builds food-tech and nutritional supply chain automation.', ind: 'FoodTech' },
    ];
    return fallbackCompanies.map((c, i) => ({
      name: namesList[i % namesList.length],
      job_title: jobsList[i % jobsList.length],
      company_name: c.name,
      industry: c.ind,
      location: locationsList[i % locationsList.length],
      company_size: sizesList[i % sizesList.length],
      description: c.desc,
      email: `lead${i}@${c.name.toLowerCase().replace(/\s+/g,'')}.com`,
      phone: `+1-555-${(100 + i).toString()}-0199`,
      linkedin_url: `https://linkedin.com/in/lead-${i}`,
      funding_stage: stagesList[i % stagesList.length],
      raw_extra: {},
      data_origin: 'huggingface_demo',
      model_fallback_used: true,
    }));
  }
}

// ─── POST /api/import-leads ───────────────────────────────────────────────────
// Body: FormData with fields: profileId, source ('csv'|'huggingface'), file? (csv)

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let profileId: string;
    let source: 'csv' | 'huggingface';
    let rawLeads: any[] = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      profileId = formData.get('profileId') as string;
      source = (formData.get('source') as 'csv' | 'huggingface') || 'csv';

      if (source === 'csv') {
        const file = formData.get('file') as File | null;
        if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
        const text = await file.text();
        const ext = file.name.split('.').pop()?.toLowerCase();
        let records: Record<string, string>[] = [];
        if (ext === 'json') {
          try { const parsed = JSON.parse(text); records = Array.isArray(parsed) ? parsed : [parsed]; }
          catch { return NextResponse.json({ error: 'Invalid JSON file' }, { status: 400 }); }
        } else {
          records = parseCSV(text);
        }
        if (records.length === 0) return NextResponse.json({ error: 'No data rows found in file' }, { status: 400 });
        rawLeads = mapRecordsToLeads(records, 'user_upload');
      } else {
        rawLeads = await fetchHuggingFaceLeads();
      }
    } else {
      const body = await request.json();
      profileId = body.profileId;
      source = body.source || 'huggingface';
      rawLeads = await fetchHuggingFaceLeads();
    }

    if (!profileId) return NextResponse.json({ error: 'Missing profileId' }, { status: 400 });

    const db = loadDB();
    const imported: any[] = [];
    const skipped: string[] = [];

    for (const raw of rawLeads) {
      const email = raw.email || '';
      // Skip duplicates
      const duplicate = db.leads.find(
        (l: any) => l.business_profile_id === profileId && l.email === email && email !== ''
      );
      if (duplicate) { skipped.push(email); continue; }

      const newLead = {
        id: Math.random().toString(36).substr(2, 9) + Date.now().toString(36),
        business_profile_id: profileId,
        name: raw.name || '',
        job_title: raw.job_title || '',
        company_name: raw.company_name || '',
        industry: raw.industry || '',
        location: raw.location || '',
        company_size: raw.company_size || '',
        description: raw.description || '',
        email,
        phone: raw.phone || '',
        linkedin_url: raw.linkedin_url || '',
        funding_stage: raw.funding_stage || '',
        raw_extra: raw.raw_extra || {},
        data_origin: raw.data_origin || source,
        status: 'new',
        scout_score: null,
        lead_score: null,
        model_fallback_used: raw.model_fallback_used || false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.leads.push(newLead);
      imported.push(newLead);
    }

    saveDB(db);

    return NextResponse.json({
      success: true,
      imported: imported.length,
      skipped: skipped.length,
      leads: imported,
    });
  } catch (err: any) {
    console.error('[import-leads] Error:', err);
    return NextResponse.json({ error: err.message || 'Import failed' }, { status: 500 });
  }
}
