import { NextRequest, NextResponse } from 'next/server';
import { batchExecutionController } from '@/lib/batch-execution/controller.ts';
import { readBatchMutation } from '@/lib/batch-execution/http.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { RunnerApiError } from '@/lib/runner-api/validation.ts';

export const runtime = 'nodejs';
export async function POST(request: NextRequest, context: { params: Promise<{ executionId: string }> }) {
  try {
    const { executionId } = await context.params;
    const body = await readBatchMutation(request, 'batch-confirm-v1');
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['token', 'plan'].includes(key)) || typeof (body as { token?: unknown }).token !== 'string')
      throw new RunnerApiError(400, 'INVALID_CONFIRMATION', 'Token and plan required.');
    const { token, plan } = body as { token: string; plan: unknown };
    const execution = await batchExecutionController.confirm(executionId, token, plan);
    return NextResponse.json({ execution }, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
