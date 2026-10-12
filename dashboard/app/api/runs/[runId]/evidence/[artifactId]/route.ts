import { NextRequest, NextResponse } from 'next/server';
import { artifactResponseHeaders, resolveRunArtifact } from '@/lib/runner-api/evidence.ts';
import { jsonError } from '@/lib/runner-api/http.ts';
import { runnerController } from '@/lib/runner-api/controller.ts';
import { assertLocalSameOrigin } from '@/lib/runner-api/security.ts';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ runId: string; artifactId: string }> }
): Promise<NextResponse> {
  try {
    assertLocalSameOrigin(request);
    const { runId, artifactId } = await context.params;
    runnerController.get(runId);
    const artifact = await resolveRunArtifact(runId, artifactId);
    return new NextResponse(new Uint8Array(artifact.body), {
      headers: artifactResponseHeaders(artifact)
    });
  } catch (error) {
    return jsonError(error);
  }
}
