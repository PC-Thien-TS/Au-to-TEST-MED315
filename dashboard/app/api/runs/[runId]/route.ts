import { NextResponse } from 'next/server';
import { runnerController } from '@/lib/runner-api/controller.ts';
import { jsonError } from '@/lib/runner-api/http.ts';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  context: { params: Promise<{ runId: string }> }
): Promise<NextResponse> {
  try {
    const { runId } = await context.params;
    return NextResponse.json({ run: runnerController.get(runId) });
  } catch (error) {
    return jsonError(error);
  }
}
