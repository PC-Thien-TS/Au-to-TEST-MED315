import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { RunnerApiError } from './validation.ts';
import type { EvidenceKind } from './types.ts';

const repositoryRoot = path.basename(process.cwd()).toLowerCase() === 'dashboard'
  ? path.resolve(/* turbopackIgnore: true */ process.cwd(), '..')
  : path.resolve(/* turbopackIgnore: true */ process.cwd());
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PrivateArtifact {
  artifactId: string;
  kind: EvidenceKind;
  contentType: 'image/png' | 'application/zip' | 'text/markdown' | 'text/plain';
  sourcePath: string;
}

interface PrivateManifest {
  failedTests?: Array<{ artifacts?: PrivateArtifact[] }>;
}

export interface ResolvedArtifact {
  body: Buffer;
  kind: EvidenceKind;
  contentType: PrivateArtifact['contentType'];
  fileName: string;
}

export function artifactResponseHeaders(artifact: Pick<ResolvedArtifact, 'kind' | 'contentType' | 'fileName'>): Record<string, string> {
  const disposition = artifact.kind === 'trace' ? 'attachment' : 'inline';
  return {
    'Content-Type': artifact.contentType,
    'Content-Disposition': `${disposition}; filename="${artifact.fileName}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(artifact.kind === 'errorContext' ? { 'Content-Security-Policy': "sandbox; default-src 'none'" } : {})
  };
}

function rejectInvalidId(value: string): void {
  if (!uuidPattern.test(value) || value.includes('..') || path.isAbsolute(value)) {
    throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  }
}

export async function resolveRunArtifact(runId: string, artifactId: string): Promise<ResolvedArtifact> {
  rejectInvalidId(runId);
  rejectInvalidId(artifactId);
  const runDirectory = path.resolve(repositoryRoot, 'artifacts', 'control-runs', runId);
  const evidenceDirectory = path.join(runDirectory, 'evidence');
  let manifest: PrivateManifest;
  try {
    manifest = JSON.parse(await readFile(path.join(runDirectory, 'evidence.json'), 'utf8')) as PrivateManifest;
  } catch {
    throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  }
  const artifacts = (manifest.failedTests || []).flatMap(test => test.artifacts || []);
  const artifact = artifacts.find(item => item.artifactId === artifactId);
  if (!artifact) throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  const sourcePath = path.resolve(artifact.sourcePath);
  const relative = path.relative(evidenceDirectory, sourcePath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  }
  const expected = artifact.kind === 'screenshot' ? 'image/png'
    : artifact.kind === 'trace' ? 'application/zip'
      : artifact.contentType === 'text/plain' ? 'text/plain' : 'text/markdown';
  if (artifact.contentType !== expected) {
    throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  }
  try {
    return {
      body: await readFile(sourcePath),
      kind: artifact.kind,
      contentType: artifact.contentType,
      fileName: artifact.kind === 'trace' ? 'trace.zip'
        : artifact.kind === 'screenshot' ? 'test-failure.png' : 'error-context.md'
    };
  } catch {
    throw new RunnerApiError(404, 'ARTIFACT_NOT_FOUND', 'Unknown evidence artifact.');
  }
}
