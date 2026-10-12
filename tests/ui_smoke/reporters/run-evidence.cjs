const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { safeTitle } = require('./live-progress.cjs');

const SUPPORTED = Object.freeze({
  screenshot: { kind: 'screenshot', contentType: 'image/png', extension: '.png' },
  trace: { kind: 'trace', contentType: 'application/zip', extension: '.zip' },
  'error-context': { kind: 'errorContext', contentType: 'text/markdown', extension: '.md' }
});

function sanitizeText(value, environment = process.env) {
  let output = String(value || '');
  for (const key of ['MED315_USERNAME', 'MED315_USER', 'API_USER', 'MED315_PASSWORD', 'MED315_PASS', 'API_PASS']) {
    const secret = environment[key];
    if (secret && secret.length >= 3) output = output.split(secret).join('[REDACTED]');
  }
  return output
    .replace(/(authorization|cookie|x-api-key)\s*[:=]\s*[^\r\n]+/gi, '$1: [REDACTED]')
    .replace(/([?&](?:token|access_token|password|passwd|pwd)=)[^&#\s]+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED]')
    .slice(0, 2000);
}

function classifyAttachment(attachment) {
  const name = String(attachment.name || '').toLowerCase();
  const file = String(attachment.path || '').toLowerCase();
  if (attachment.contentType === 'image/png' && (name.includes('screenshot') || file.endsWith('.png'))) return SUPPORTED.screenshot;
  if (attachment.contentType === 'application/zip' && (name.includes('trace') || file.endsWith('trace.zip'))) return SUPPORTED.trace;
  if ((attachment.contentType === 'text/markdown' || attachment.contentType === 'text/plain')
      && (name.includes('error-context') || file.endsWith('error-context.md'))) {
    return { ...SUPPORTED['error-context'], contentType: attachment.contentType };
  }
  return null;
}

class EvidenceCollector {
  constructor(outputFile, environment = process.env) {
    this.outputFile = outputFile;
    this.environment = environment;
    this.failed = new Map();
    this.evidenceDir = path.join(path.dirname(outputFile || '.'), 'evidence');
  }

  copyAttachment(attachment, classification) {
    const artifactId = crypto.randomUUID();
    const target = path.join(this.evidenceDir, `${artifactId}${classification.extension}`);
    fs.mkdirSync(this.evidenceDir, { recursive: true });
    if (attachment.path) fs.copyFileSync(attachment.path, target);
    else if (attachment.body !== undefined) fs.writeFileSync(target, attachment.body, { mode: 0o600 });
    else return null;
    return { artifactId, kind: classification.kind, contentType: classification.contentType, sourcePath: target };
  }

  testEnd(test, result) {
    const retryPending = ['failed', 'timedOut', 'interrupted'].includes(result.status)
      && Number(result.retry || 0) < Number(test.retries || 0);
    if (retryPending) return;
    if (result.status === 'passed' || result.status === 'skipped') {
      this.failed.delete(test.id);
      return;
    }
    const artifacts = [];
    for (const attachment of result.attachments || []) {
      const classification = classifyAttachment(attachment);
      if (!classification) continue;
      const copied = this.copyAttachment(attachment, classification);
      if (copied) artifacts.push(copied);
    }
    this.failed.set(test.id, {
      id: test.id,
      title: safeTitle(test.title),
      ...(test.location?.file ? { file: path.basename(test.location.file) } : {}),
      ...(result.error?.message ? { errorSummary: sanitizeText(result.error.message, this.environment) } : {}),
      artifacts
    });
  }

  manifest() { return { failedTests: [...this.failed.values()] }; }
  write() {
    if (!this.outputFile) return;
    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    const temporary = `${this.outputFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(this.manifest()), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporary, this.outputFile);
  }
}

class RunEvidenceReporter {
  constructor(options = {}) { this.collector = new EvidenceCollector(options.outputFile); }
  onBegin() { this.collector.write(); }
  onTestEnd(test, result) { this.collector.testEnd(test, result); this.collector.write(); }
  onEnd() { this.collector.write(); }
}

module.exports = RunEvidenceReporter;
module.exports.EvidenceCollector = EvidenceCollector;
module.exports.classifyAttachment = classifyAttachment;
module.exports.sanitizeText = sanitizeText;
