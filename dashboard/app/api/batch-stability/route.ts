import { NextRequest, NextResponse } from 'next/server';
import { listBatchReports } from '@/lib/batch-stability/report.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    assertLocalSameOrigin(request);
    return NextResponse.json({ batchIds: await listBatchReports() }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
