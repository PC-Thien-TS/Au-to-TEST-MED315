import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, item, index, all) => {
  if (item.startsWith('--')) pairs.push([item.slice(2), all[index + 1]]);
  return pairs;
}, []));
const batchId = args['batch-id'];
const slot = args.slot;
const attemptArg = args.attempt || 'latest';
if (!/^\d{8}-\d{6}-[0-9a-f]{8}$/.test(batchId || '') ||
    !/^(SAN|NHI)-\d{3}$/.test(slot || '') ||
    !/^(latest|all|[1-9]\d*)$/.test(attemptArg) ||
    (args['run-id'] && !/^[A-Za-z0-9-]{1,64}$/.test(args['run-id']))) {
  process.stderr.write('Usage: node triage.mjs --batch-id YYYYMMDD-HHMMSS-xxxxxxxx --slot SAN-001|NHI-001 [--attempt latest|all|N] [--run-id ID]\n');
  process.exit(2);
}

const batchDir = path.join(repo, 'artifacts', 'med315-batch', batchId);
if (!fs.existsSync(batchDir)) {
  process.stderr.write('Batch directory not found.\n');
  process.exit(2);
}
const safeRead = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const safeJson = text => { try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return null; } };
const record = safeJson(safeRead(path.join(batchDir, 'records', `${slot}.json`)));

function csvRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); if (row.some(Boolean)) rows.push(row);
      row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const csv = csvRows(safeRead(path.join(batchDir, 'results.csv')).replace(/^\uFEFF/, ''));
const headers = csv.shift() || [];
const sttColumn = headers.indexOf('STT');
const branchColumn = headers.indexOf('Chi nhánh');
const statusColumn = headers.indexOf('Trạng thái');
const runColumn = headers.indexOf('runId');
const slotNumber = Number(slot.slice(4));
const branchName = slot.startsWith('SAN') ? 'Phan Đăng Lưu - Sản Full' : 'Hiệp Bình - Nhi Full';
const branchRows = csv.filter(row => row[branchColumn] === branchName)
  .sort((a, b) => Number(a[sttColumn]) - Number(b[sttColumn]));
const csvRow = record?.stt ? csv.find(row => Number(row[sttColumn]) === Number(record.stt)) : branchRows[slotNumber - 1];

function reports() {
  const files = [];
  const legacy = path.join(batchDir, slot, 'playwright-report.json');
  if (fs.existsSync(legacy)) files.push({ file: legacy, start: slotNumber, branch: slot.slice(0, 3) });
  const runs = path.join(batchDir, 'runs');
  if (fs.existsSync(runs)) {
    for (const entry of fs.readdirSync(runs, { withFileTypes: true })) {
      const match = /^(SAN|NHI)-(\d{3})-/.exec(entry.name);
      if (!entry.isDirectory() || !match || match[1] !== slot.slice(0, 3) || Number(match[2]) > slotNumber) continue;
      const file = path.join(runs, entry.name, 'playwright-report.json');
      if (fs.existsSync(file)) files.push({ file, start: Number(match[2]), branch: match[1] });
    }
  }
  return files;
}

function findSpec(node, found = []) {
  for (const spec of node?.specs || []) if (spec.title === 'FULL_E2E - CASH receipt verified in HIS') found.push(spec);
  for (const child of node?.suites || []) findSpec(child, found);
  return found;
}
function classify(message) {
  if (/ERR_CONNECTION_TIMED_OUT|net::ERR_TIMED_OUT/i.test(message)) return 'NETWORK_TIMEOUT';
  if (/BLOCKED_AUTHENTICATION|invalid credentials|unauthorized/i.test(message)) return 'AUTHENTICATION';
  if (/BLOCKED_BRANCH/i.test(message)) return 'BRANCH_MISMATCH';
  if (/BLOCKED_NAVIGATION/i.test(message)) return 'NAVIGATION';
  if (/BLOCKED_ENVIRONMENT/i.test(message)) return 'FRONTEND_OR_NETWORK';
  if (/NOT_VERIFIED/i.test(message)) return 'RECEIPT_NOT_VERIFIED';
  if (/AMBIGUOUS/i.test(message)) return 'RECEIPT_AMBIGUOUS';
  if (/BLOCKED_TEST_DATA|BLOCKED_PRECONDITION/i.test(message)) return 'PRECONDITION';
  if (/Timeout|toBeVisible/i.test(message)) return 'UI_TIMEOUT';
  return message ? 'UNCLASSIFIED' : 'NONE';
}
const attempts = [];
for (const source of reports()) {
  const report = safeJson(safeRead(source.file));
  if (!report) continue;
  for (const spec of findSpec(report)) {
    for (const [index, test] of (spec.tests || []).entries()) {
      if (source.start + index !== slotNumber) continue;
      for (const result of test.results || []) {
        const attachment = (result.attachments || []).find(item => item.name === 'full-e2e-minimal-evidence.json');
        const evidence = attachment?.body ? safeJson(Buffer.from(attachment.body, 'base64').toString('utf8')) : null;
        const runId = typeof evidence?.runId === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(evidence.runId) ? evidence.runId : null;
        if (args['run-id'] && runId !== args['run-id']) continue;
        const message = String(result.error?.message || '');
        const location = result.error?.location;
        const status = ['PREPARED', 'UNKNOWN', 'SUBMITTED', 'VERIFIED', 'AMBIGUOUS', 'NOT_VERIFIED'].includes(evidence?.status)
          ? evidence.status : 'UNKNOWN';
        attempts.push({
          batchId, slot, runId, evidenceStatus: status,
          playwrightStatus: result.status || 'unknown', errorClassification: classify(message),
          rootCauseEvidence: {
            report: path.relative(batchDir, source.file).replaceAll('\\', '/'),
            source: location?.file ? `${path.basename(location.file)}:${Number(location.line) || 0}` : null,
            errorPattern: classify(message),
            receiptMatchCount: Number.isInteger(evidence?.matchedReceipts) ? evidence.matchedReceipts : null,
            minimalEvidencePresent: Boolean(evidence)
          },
          startedAt: typeof result.startTime === 'string' && Number.isFinite(Date.parse(result.startTime))
            ? result.startTime : null,
          durationMs: Number.isFinite(result.duration) && result.duration >= 0 ? result.duration : null,
          playwrightRetryIndex: Number.isInteger(result.retry) && result.retry >= 0 ? result.retry : null
        });
      }
    }
  }
}
attempts.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
attempts.forEach((entry, index) => { entry.attempt = index + 1; });
const selected = attemptArg === 'all' ? attempts :
  attemptArg === 'latest' ? attempts.slice(-1) : attempts.filter(entry => entry.attempt === Number(attemptArg));
const safeRunId = value => typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value) ? value : null;
const safeCsvStatus = value => ['PASS', 'PREPARED', 'UNKNOWN', 'SUBMITTED', 'VERIFIED', 'BLOCKED', 'FAIL', 'NOT_VERIFIED', 'AMBIGUOUS'].includes(value) ? value : null;
const output = {
  batchId, slot, currentCsvStatus: safeCsvStatus(csvRow?.[statusColumn]),
  currentCsvRunId: safeRunId(csvRow?.[runColumn]) || safeRunId(record?.runId),
  attemptsFound: attempts.length,
  attempts: selected
};
process.stdout.write(JSON.stringify(output) + '\n');
