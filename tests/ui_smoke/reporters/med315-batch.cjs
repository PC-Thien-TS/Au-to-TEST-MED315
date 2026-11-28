const fs = require('node:fs');
const path = require('node:path');

const columns = ['STT', 'Chi nhánh', 'runId', 'Mã BN', 'Mã PT', 'Số tiền', 'Trạng thái'];
const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
const parseLine = line => [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)]
  .map(match => match[1].replace(/""/g, '"'));

function upsertCsv(file, record) {
  const rows = new Map();
  if (fs.existsSync(file)) {
    const old = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
    for (const line of old.split(/\r?\n/).slice(1)) {
      const values = parseLine(line);
      if (values.length === columns.length) rows.set(Number(values[0]), values);
    }
  }
  rows.set(record.STT, columns.map(column => record[column] ?? ''));
  const output = '\uFEFF' + [columns.map(quote).join(','),
    ...[...rows].sort((a, b) => a[0] - b[0]).map(([, values]) => values.map(quote).join(','))].join('\r\n') + '\r\n';
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, output, 'utf8');
  fs.renameSync(temp, file);
}

class Med315BatchReporter {
  onTestEnd(test, result) {
    if (test.title !== 'FULL_E2E - CASH receipt verified in HIS') return;
    const batchDir = process.env.MED315_BATCH_DIR;
    const branchKey = process.env.MED315_BATCH_BRANCH_KEY;
    const branch = process.env.MED315_BRANCH;
    const start = Number(process.env.MED315_BATCH_START_STT);
    if (!batchDir || !branchKey || !branch || !Number.isInteger(start)) {
      throw new Error('BLOCKED_BATCH_CONFIG: reporter missing batch metadata.');
    }
    const branchIndex = Number(process.env.MED315_BATCH_START_INDEX) + test.repeatEachIndex;
    const slot = `${branchKey}-${String(branchIndex).padStart(3, '0')}`;
    const stt = start + test.repeatEachIndex;
    const attachment = result.attachments.find(item => item.name === 'full-e2e-minimal-evidence.json');
    let evidence = {};
    if (attachment?.body) {
      try { evidence = JSON.parse(attachment.body.toString('utf8')); }
      catch { /* A missing/unreadable attachment cannot be PASS. */ }
    }
    const pass = result.status === 'passed' && evidence.status === 'VERIFIED' &&
      evidence.matchedReceipts === 1 && evidence.receiptCode && evidence.patientCode &&
      Number(evidence.cashAmount) > 0 && Number(evidence.cashAmount) === Number(evidence.paymentAmount);
    const status = pass ? 'PASS' : evidence.status === 'PREPARED' ? 'PREPARED' :
      evidence.status || 'UNKNOWN';
    const record = {
      STT: stt, 'Chi nhánh': branch, runId: evidence.runId || '',
      'Mã BN': pass ? evidence.patientCode : '', 'Mã PT': pass ? evidence.receiptCode : '',
      'Số tiền': pass ? evidence.cashAmount : evidence.expectedTotal || '',
      'Trạng thái': status
    };
    fs.mkdirSync(batchDir, { recursive: true });
    upsertCsv(path.join(batchDir, 'results.csv'), record);
    const recordDir = path.join(batchDir, 'records');
    fs.mkdirSync(recordDir, { recursive: true });
    const error = String(result.error?.message || '');
    const detail = { slot, stt, status, playwrightStatus: result.status,
      evidenceStatus: evidence.status || '', runId: evidence.runId || '',
      patientCode: pass ? evidence.patientCode : '', receiptCode: pass ? evidence.receiptCode : '',
      amount: pass ? evidence.cashAmount : evidence.expectedTotal || null,
      errorCode: /ERR_CONNECTION_TIMED_OUT/.test(error) ? 'ERR_CONNECTION_TIMED_OUT' :
        /NOT_VERIFIED/.test(error) ? 'NOT_VERIFIED' : error ? 'OTHER' : '' };
    fs.writeFileSync(path.join(recordDir, `${slot}.json`), JSON.stringify(detail), 'utf8');
    if (!pass && result.status === 'passed') {
      throw new Error(`BATCH_EVIDENCE_MISSING: ${slot} passed Playwright without uniquely verified receipt evidence.`);
    }
  }
}

module.exports = Med315BatchReporter;
