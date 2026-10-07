import { NextRequest, NextResponse } from 'next/server';
import { runnerController } from '@/lib/runner-api/controller.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    assertLocalSameOrigin(request);
    const body = await request.json().catch(() => null);
    const run = runnerController.create(body);
    return NextResponse.json({ run }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
