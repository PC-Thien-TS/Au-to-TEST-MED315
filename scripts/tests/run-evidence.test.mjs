import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test, { after } from 'node:test';
import { createRequire } from 'node:module';
import { artifactResponseHeaders, resolveRunArtifact } from '../../dashboard/lib/runner-api/evidence.ts';

const require = createRequire(import.meta.url);
const { EvidenceCollector, classifyAttachment, sanitizeText } = require('../../tests/ui_smoke/reporters/run-evidence.cjs');
const repositoryRoot = path.resolve(import.meta.dirname, '..', '..');
const controlRuns = path.join(repositoryRoot, 'artifacts', 'control-runs');
const createdRuns = [];

after(async () => {
  for (const runId of createdRuns) await rm(path.join(controlRuns, runId), { recursive: true, force: true });
});

async function fixtureRun() {
  const runId = randomUUID();
  createdRuns.push(runId);
  const runDir = path.join(controlRuns, runId);
  const sourceDir = path.join(runDir, 'source');
  await mkdir(sourceDir, { recursive: true });
  const outputFile = path.join(runDir, 'evidence.json');
  return { runId, runDir, sourceDir, outputFile, collector: new EvidenceCollector(outputFile, {}) };
}

const failedResult = (attachments = [], message = 'Expected visible element') => ({
  status: 'failed', retry: 0, attachments, error: { message }
});
const logicalTest = (id = 'logical-1', retries = 0) => ({ id, title: 'safe failed test', retries, location: { file: 'safe.spec.ts' } });

test('failed test creates evidence metadata', async () => {
  const fixture = await fixtureRun();
  fixture.collector.testEnd(logicalTest(), failedResult());
  assert.equal(fixture.collector.manifest().failedTests.length, 1);
});

test('passed test does not create failed evidence', async () => {
  const fixture = await fixtureRun();
  fixture.collector.testEnd(logicalTest(), { status: 'passed', retry: 0, attachments: [] });
  assert.deepEqual(fixture.collector.manifest(), { failedTests: [] });
});

test('screenshot artifact is recognized', () => {
  assert.equal(classifyAttachment({ name: 'screenshot', contentType: 'image/png', path: 'test-failed-1.png' }).kind, 'screenshot');
});

test('trace artifact is recognized', () => {
  assert.equal(classifyAttachment({ name: 'trace', contentType: 'application/zip', path: 'trace.zip' }).kind, 'trace');
});

test('error context artifact is recognized', () => {
  assert.equal(classifyAttachment({ name: 'error-context', contentType: 'text/markdown', path: 'error-context.md' }).kind, 'errorContext');
});

test('unknown artifact is ignored', () => {
  assert.equal(classifyAttachment({ name: 'video', contentType: 'video/webm', path: 'video.webm' }), null);
});

async function writePrivateManifest(runId, artifactId, sourcePath, kind = 'screenshot', contentType = 'image/png') {
  const runDir = path.join(controlRuns, runId);
  await mkdir(path.join(runDir, 'evidence'), { recursive: true });
  await writeFile(path.join(runDir, 'evidence.json'), JSON.stringify({ failedTests: [{ artifacts: [
    { artifactId, kind, contentType, sourcePath }
  ] }] }));
}

test('artifact resolves only from its owning run manifest', async () => {
  const fixture = await fixtureRun();
  const artifactId = randomUUID();
  const target = path.join(fixture.runDir, 'evidence', `${artifactId}.png`);
  await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, 'png');
  await writePrivateManifest(fixture.runId, artifactId, target);
  assert.equal((await resolveRunArtifact(fixture.runId, artifactId)).body.toString(), 'png');
});

test('cross-run artifact access is rejected', async () => {
  const owner = await fixtureRun(); const foreign = await fixtureRun(); const artifactId = randomUUID();
  const target = path.join(owner.runDir, 'evidence', `${artifactId}.png`);
  await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, 'png');
  await writePrivateManifest(owner.runId, artifactId, target);
  await assert.rejects(resolveRunArtifact(foreign.runId, artifactId), /Unknown evidence artifact/);
});

test('path traversal identifiers are rejected', async () => {
  await assert.rejects(resolveRunArtifact('../outside', randomUUID()), /Unknown evidence artifact/);
  await assert.rejects(resolveRunArtifact(randomUUID(), '../outside'), /Unknown evidence artifact/);
});

test('absolute path identifiers are rejected', async () => {
  await assert.rejects(resolveRunArtifact('C:\\Windows', randomUUID()), /Unknown evidence artifact/);
  await assert.rejects(resolveRunArtifact(randomUUID(), 'C:\\secret'), /Unknown evidence artifact/);
});

test('screenshot response uses safe PNG headers', () => {
  const headers = artifactResponseHeaders({ kind: 'screenshot', contentType: 'image/png', fileName: 'test-failure.png' });
  assert.equal(headers['Content-Type'], 'image/png'); assert.match(headers['Content-Disposition'], /^inline/);
});

test('trace response uses ZIP attachment headers', () => {
  const headers = artifactResponseHeaders({ kind: 'trace', contentType: 'application/zip', fileName: 'trace.zip' });
  assert.equal(headers['Content-Type'], 'application/zip'); assert.match(headers['Content-Disposition'], /^attachment/);
});

test('error context is served as sandboxed non-executable text', () => {
  const headers = artifactResponseHeaders({ kind: 'errorContext', contentType: 'text/markdown', fileName: 'error-context.md' });
  assert.equal(headers['Content-Type'], 'text/markdown'); assert.match(headers['Content-Security-Policy'], /sandbox/);
});

test('error summary redacts credential and header values', () => {
  const sanitized = sanitizeText('password=secret Authorization: Bearer abc Cookie: sid=xyz token=value', { MED315_PASSWORD: 'secret' });
  for (const value of ['secret', 'abc', 'xyz', 'value']) assert.equal(sanitized.includes(value), false);
});

test('retry that later passes is not final failed evidence', async () => {
  const fixture = await fixtureRun(); const retried = logicalTest('retry', 1);
  fixture.collector.testEnd(retried, { ...failedResult(), retry: 0 });
  fixture.collector.testEnd(retried, { status: 'passed', retry: 1, attachments: [] });
  assert.deepEqual(fixture.collector.manifest(), { failedTests: [] });
});

test('FAILED run UI shows failure evidence', async () => {
  const source = await readFile(path.join(repositoryRoot, 'dashboard', 'components', 'control-center.tsx'), 'utf8');
  assert.match(source, /run\.status !== "FAILED"/); assert.match(source, /data-testid="failure-evidence"/);
});

test('PASSED run UI hides failure evidence', async () => {
  const source = await readFile(path.join(repositoryRoot, 'dashboard', 'components', 'control-center.tsx'), 'utf8');
  assert.match(source, /if \(run\.status !== "FAILED"[^)]*\) return null/);
});

test('ERROR does not fabricate Playwright evidence', async () => {
  const source = await readFile(path.join(repositoryRoot, 'dashboard', 'lib', 'runner-api', 'controller.ts'), 'utf8');
  assert.match(source, /evidence: \{ failedTests: \[\] \}/);
  assert.doesNotMatch(source, /catch \(error\)[\s\S]{0,150}failedTests\.push/);
});

test('public evidence model exposes no filesystem path', async () => {
  const source = await readFile(path.join(repositoryRoot, 'dashboard', 'lib', 'runner-api', 'adapter.ts'), 'utf8');
  const publicMapping = source.slice(source.indexOf('callbacks.onEvidence'), source.indexOf('callbacks.onEvidence') + 900);
  assert.equal(publicMapping.includes('sourcePath'), false);
  assert.match(publicMapping, /\/api\/runs\//);
});

test('manifest collection returns no configured secret values', async () => {
  const fixture = await fixtureRun();
  fixture.collector.environment = { MED315_PASSWORD: 'private-value' };
  fixture.collector.testEnd(logicalTest(), failedResult([], 'password=private-value Authorization: Bearer hidden'));
  const serialized = JSON.stringify(fixture.collector.manifest());
  assert.equal(serialized.includes('private-value'), false); assert.equal(serialized.includes('hidden'), false);
});
