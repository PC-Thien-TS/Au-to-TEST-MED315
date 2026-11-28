import { NextRequest, NextResponse } from 'next/server';
import { validateBatchPreviewRequest } from '@/lib/batch-execution/contract.ts';
import { createBatchPreview } from '@/lib/batch-execution/preview.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalMutationRequest } from '@/lib/runner-api/security.ts';
import { RunnerApiError } from '@/lib/runner-api/validation.ts';

export const runtime = 'nodejs';

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    assertLocalMutationRequest(request, 'batch-preview-v1');
    if (Number(request.headers.get('content-length') || 0) > 2048) {
      throw new RunnerApiError(413, 'REQUEST_TOO_LARGE', 'Batch preview request is too large.');
    }
    const text = await request.text();
    if (text.length > 2048) throw new RunnerApiError(413, 'REQUEST_TOO_LARGE', 'Batch preview request is too large.');
    let body: unknown;
    try { body = JSON.parse(text); } catch { throw new RunnerApiError(400, 'INVALID_JSON', 'Batch preview request must be JSON.'); }
    const plan = await createBatchPreview(validateBatchPreviewRequest(body));
    return NextResponse.json({ plan }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return jsonError(error); }
}
