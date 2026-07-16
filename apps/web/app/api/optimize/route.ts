/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import { generateOptimizationReport } from '@/lib/services/platform-service';

export async function POST(request: Request) {
  try {
    const { profileId } = await request.json();
    if (!profileId) {
      return NextResponse.json({ error: 'Missing profileId' }, { status: 400 });
    }

    const report = await generateOptimizationReport(profileId);
    return NextResponse.json({ ok: true, report });
  } catch (err: any) {
    console.error('[api/optimize] Error generating report:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
