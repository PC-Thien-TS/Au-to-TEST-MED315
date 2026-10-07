import { NextResponse } from 'next/server';
import { RunnerApiError } from './validation.ts';

export function jsonError(error: unknown): NextResponse {
  if (error instanceof RunnerApiError) {
    return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: 'Runner controller failed.' } },
    { status: 500 }
  );
}
