import type { NextRequest } from 'next/server';
import { assertLocalMutationRequest } from '../runner-api/security.ts';
import { RunnerApiError } from '../runner-api/validation.ts';

export async function readBatchMutation(request: NextRequest, intent: string): Promise<unknown> {
  assertLocalMutationRequest(request, intent);
  if (Number(request.headers.get('content-length') || 0) > 2048) throw new RunnerApiError(413, 'REQUEST_TOO_LARGE', 'Request too large.');
  const text = await request.text();
  if (text.length > 2048) throw new RunnerApiError(413, 'REQUEST_TOO_LARGE', 'Request too large.');
  try { return JSON.parse(text); } catch { throw new RunnerApiError(400, 'INVALID_JSON', 'Request must be JSON.'); }
}
