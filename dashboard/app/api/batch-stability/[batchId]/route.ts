import { NextRequest, NextResponse } from 'next/server';
import { readSafeBatchReport } from '@/lib/batch-stability/report.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: { params: Promise<{ batchId: string }> }): Promise<NextResponse> {
  try {
    assertLocalSameOrigin(request);
    const { batchId } = await context.params;
    const report = await readSafeBatchReport(batchId);
    return NextResponse.json({ report }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
