import { NextResponse } from 'next/server';
import { batchExecutionController } from '@/lib/batch-execution/controller.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';
export async function GET(request: Request & { nextUrl: { origin: string; hostname: string }; headers: Headers }, context: { params: Promise<{ executionId: string }> }) {
  try { assertLocalSameOrigin(request); const { executionId } = await context.params; return NextResponse.json({ execution: await batchExecutionController.get(executionId) }, { headers: { 'Cache-Control': 'private, no-store' } }); }
  catch (error) { return jsonError(error); }
}
