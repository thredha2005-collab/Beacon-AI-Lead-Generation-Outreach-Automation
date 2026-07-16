/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
import { NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const MOCK_DB_FILE = path.join(process.cwd(), 'supabase-db-mock.json');

const INITIAL_STATE = {
  business_profiles: [],
  users: [
    {
      id: 'd3b07384-d113-4ec5-a587-f13cf7001234',
      role: 'owner',
      active_business_profile_id: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
  ],
  leads: [],
  lead_research: [],
  campaigns: [],
  messages: [],
  crm_records: [],
  agent_logs: [],
  optimization_reports: [],
};

function ensureDB() {
  if (!fs.existsSync(MOCK_DB_FILE)) {
    fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(INITIAL_STATE, null, 2), 'utf8');
  }
}

export async function GET() {
  try {
    ensureDB();
    const content = fs.readFileSync(MOCK_DB_FILE, 'utf8');
    return NextResponse.json(JSON.parse(content));
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    ensureDB();
    const oldContent = fs.readFileSync(MOCK_DB_FILE, 'utf8');
    const oldDB = JSON.parse(oldContent);

    const newDB = await request.json();
    fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(newDB, null, 2), 'utf8');

    // Detect messages that changed to 'approved'
    const oldMessages = oldDB.messages || [];
    const newMessages = newDB.messages || [];

    for (const newMsg of newMessages) {
      const oldMsg = oldMessages.find((m: any) => m.id === newMsg.id);
      if (newMsg.approval_status === 'approved' && (!oldMsg || oldMsg.approval_status !== 'approved')) {
        console.log(`[API MOCK DB] Detected message ${newMsg.id} changed to 'approved'. Triggering dispatch...`);
        const { triggerMessageDispatch } = require('../../../lib/services/platform-service');
        triggerMessageDispatch(newMsg.id).catch((err: any) => {
          console.error(`[API MOCK DB] Dispatch trigger failed for message ${newMsg.id}:`, err);
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
