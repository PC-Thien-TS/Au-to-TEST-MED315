import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildStabilityReport, renderStabilityMarkdown } from './lib/med315-stability.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const batchIndex = process.argv.indexOf('--batch-id');
const countIndex = process.argv.indexOf('--count-per-branch');
const batchId = batchIndex >= 0 ? process.argv[batchIndex + 1] : '';
const count = countIndex >= 0 ? Number(process.argv[countIndex + 1]) : 5;
if (!/^\d{8}-\d{6}-[0-9a-f]{8}$/.test(batchId) || !Number.isInteger(count) || count < 1 || count > 5) {
  process.stderr.write('Usage: node scripts/report_med315_batch.mjs --batch-id YYYYMMDD-HHMMSS-xxxxxxxx [--count-per-branch 1..5]\n');
  process.exit(2);
}
const batchDir = path.join(repo, 'artifacts', 'med315-batch', batchId);
if (!fs.existsSync(batchDir)) { process.stderr.write('Batch directory not found.\n'); process.exit(2); }
const triageScript = path.join(repo, '.agents', 'skills', 'med315-evidence-triage', 'scripts', 'triage.mjs');
const triages = [];
for (const branch of ['SAN', 'NHI']) {
  for (let index = 1; index <= count; index++) {
    const slot = `${branch}-${String(index).padStart(3, '0')}`;
    const output = execFileSync(process.execPath, [triageScript, '--batch-id', batchId, '--slot', slot, '--attempt', 'all'],
      { cwd: repo, encoding: 'utf8', maxBuffer: 1024 * 1024 });
    triages.push(JSON.parse(output));
  }
}
const report = buildStabilityReport(batchId, triages, new Date().toISOString());
const jsonPath = path.join(batchDir, 'stability-report.json');
const markdownPath = path.join(batchDir, 'stability-report.md');
fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(markdownPath, renderStabilityMarkdown(report));
process.stdout.write(JSON.stringify({ batchId, jsonPath, markdownPath, totals: report.totals }) + '\n');
