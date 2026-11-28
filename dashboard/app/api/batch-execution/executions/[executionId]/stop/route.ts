import { NextRequest, NextResponse } from 'next/server';
import { batchExecutionController } from '@/lib/batch-execution/controller.ts';
import { readBatchMutation } from '@/lib/batch-execution/http.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { RunnerApiError } from '@/lib/runner-api/validation.ts';

export const runtime = 'nodejs';
export async function POST(request: NextRequest, context: { params: Promise<{ executionId: string }> }) {
  try {
    const { executionId } = await context.params;
    const body = await readBatchMutation(request, 'batch-stop-v1');
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 0)
      throw new RunnerApiError(400, 'INVALID_STOP_REQUEST', 'STOP request must be empty.');
    return NextResponse.json({ execution: await batchExecutionController.stop(executionId) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
