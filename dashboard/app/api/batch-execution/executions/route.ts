import { NextRequest, NextResponse } from 'next/server';
import { batchExecutionController } from '@/lib/batch-execution/controller.ts';
import { readBatchMutation } from '@/lib/batch-execution/http.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';
export async function POST(request: NextRequest) {
  try {
    const body = await readBatchMutation(request, 'batch-prepare-v1');
    const result = await batchExecutionController.prepare(body);
    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
export async function GET(request: NextRequest) {
  try { assertLocalSameOrigin(request); return NextResponse.json({ active: await batchExecutionController.active() }, { headers: { 'Cache-Control': 'private, no-store' } }); }
  catch (error) { return jsonError(error); }
}
