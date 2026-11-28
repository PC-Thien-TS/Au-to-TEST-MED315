const branchNames = { SAN: 'Sản', NHI: 'Nhi' };
const verifiedAttempt = attempt => attempt?.evidenceStatus === 'VERIFIED' &&
  attempt.playwrightStatus === 'passed' && attempt.rootCauseEvidence?.receiptMatchCount === 1 &&
  attempt.rootCauseEvidence?.minimalEvidencePresent === true;

export function buildStabilityReport(batchId, triages, generatedAt) {
  const slots = triages.map(triage => {
    const seen = new Set();
    const attempts = (triage.attempts || []).filter(attempt => {
      const key = [attempt.runId, attempt.startedAt, attempt.rootCauseEvidence?.report,
        attempt.playwrightStatus, attempt.evidenceStatus].join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map((attempt, index) => ({ ...attempt, attempt: index + 1 }));
    const latest = attempts.at(-1);
    const verified = triage.currentCsvStatus === 'PASS' && verifiedAttempt(latest) &&
      Boolean(latest.runId) && latest.runId === triage.currentCsvRunId;
    const resumeAttempts = attempts.reduce((count, attempt, index) =>
      count + (index > 0 && attempt.rootCauseEvidence?.report !== attempts[index - 1].rootCauseEvidence?.report ? 1 : 0), 0);
    return {
      slot: triage.slot, branch: triage.slot.slice(0, 3),
      csvStatus: triage.currentCsvStatus, finalEvidenceStatus: latest?.evidenceStatus || 'UNKNOWN',
      verified, firstAttemptPass: verified && verifiedAttempt(attempts[0]),
      passAfterResume: verified && !verifiedAttempt(attempts[0]) && resumeAttempts > 0,
      attemptCount: attempts.length, resumeAttempts,
      attempts: attempts.map(attempt => ({
        attempt: attempt.attempt, runId: attempt.runId,
        evidenceStatus: attempt.evidenceStatus, playwrightStatus: attempt.playwrightStatus,
        errorClassification: attempt.errorClassification,
        startedAt: attempt.startedAt, durationMs: attempt.durationMs,
        playwrightRetryIndex: attempt.playwrightRetryIndex,
        rootCauseEvidence: attempt.rootCauseEvidence
      }))
    };
  });
  const summarize = subset => {
    const all = subset.flatMap(slot => slot.attempts);
    const classifications = {};
    for (const attempt of all) {
      if (attempt.errorClassification && attempt.errorClassification !== 'NONE') {
        classifications[attempt.errorClassification] = (classifications[attempt.errorClassification] || 0) + 1;
      }
    }
    const knownDurations = all.filter(item => Number.isFinite(item.durationMs));
    return {
      expectedSlots: subset.length,
      verifiedSlots: subset.filter(item => item.verified).length,
      firstAttemptPassSlots: subset.filter(item => item.firstAttemptPass).length,
      passAfterResumeSlots: subset.filter(item => item.passAfterResume).length,
      attemptCount: all.length,
      resumeAttempts: subset.reduce((sum, item) => sum + item.resumeAttempts, 0),
      playwrightRetries: all.filter(item => (item.playwrightRetryIndex || 0) > 0).length,
      preSubmitAttempts: all.filter(item => item.evidenceStatus === 'PREPARED').length,
      submittedAttempts: all.filter(item => item.evidenceStatus === 'SUBMITTED').length,
      verifiedAttempts: all.filter(item => item.evidenceStatus === 'VERIFIED').length,
      unknownOrMissingEvidenceAttempts: all.filter(item => item.evidenceStatus === 'UNKNOWN' || !item.rootCauseEvidence?.minimalEvidencePresent).length,
      knownDurationAttempts: knownDurations.length,
      sumPlaywrightDurationMs: knownDurations.reduce((sum, item) => sum + item.durationMs, 0),
      errorClassifications: Object.fromEntries(Object.entries(classifications).sort(([a], [b]) => a.localeCompare(b)))
    };
  };
  return {
    schemaVersion: 1, batchId, generatedAt,
    measurement: 'Playwright result durations exclude global setup, idle time, and manual resume delay.',
    totals: summarize(slots),
    branches: Object.fromEntries(Object.keys(branchNames).map(key => [key, summarize(slots.filter(slot => slot.branch === key))])),
    slots,
    limitations: ['Authentication retries inside a single navigation are not separately recorded in historical batch artifacts.',
      'PREPARED is pre-submit only for an attempt with explicit minimal evidence; UNKNOWN or missing evidence is unsafe to resume automatically.']
  };
}

export function renderStabilityMarkdown(report) {
  const t = report.totals;
  const classification = Object.entries(t.errorClassifications);
  const failed = report.slots.flatMap(slot => slot.attempts
    .filter(attempt => attempt.errorClassification !== 'NONE')
    .map(attempt => `| ${slot.slot} | ${attempt.attempt} | ${attempt.evidenceStatus} | ${attempt.errorClassification} | ${attempt.rootCauseEvidence?.source || '—'} |`));
  return `# MED315 Stability Report — ${report.batchId}

## Executive Summary

${t.verifiedSlots}/${t.expectedSlots} slot được VERIFIED qua evidence và CSV cuối. Có ${t.attemptCount} test attempt; ${t.firstAttemptPassSlots} slot PASS ngay lần đầu và ${t.passAfterResumeSlots} slot PASS sau Resume.

## KPI tổng quan

| Chỉ số | Giá trị |
| --- | ---: |
| Slot dự kiến | ${t.expectedSlots} |
| VERIFIED | ${t.verifiedSlots} |
| First-attempt PASS | ${t.firstAttemptPassSlots} |
| PASS sau Resume | ${t.passAfterResumeSlots} |
| Test attempts | ${t.attemptCount} |
| Resume attempts | ${t.resumeAttempts} |
| Playwright retries | ${t.playwrightRetries} |
| PREPARED trước submit | ${t.preSubmitAttempts} |
| SUBMITTED chưa xác minh | ${t.submittedAttempts} |
| UNKNOWN/thiếu evidence | ${t.unknownOrMissingEvidenceAttempts} |
| Tổng duration Playwright có ghi nhận | ${t.sumPlaywrightDurationMs} ms (${t.knownDurationAttempts}/${t.attemptCount} attempts) |

Duration chỉ tính các result Playwright; không bao gồm global setup hoặc thời gian chờ Resume.

## So sánh Sản/Nhi

| Chi nhánh | VERIFIED/slot | First-attempt PASS | PASS sau Resume | Attempts | Resume attempts |
| --- | ---: | ---: | ---: | ---: | ---: |
${Object.entries(report.branches).map(([key, value]) => `| ${branchNames[key]} | ${value.verifiedSlots}/${value.expectedSlots} | ${value.firstAttemptPassSlots} | ${value.passAfterResumeSlots} | ${value.attemptCount} | ${value.resumeAttempts} |`).join('\n')}

## Trạng thái theo slot

| Slot | Attempts | Trước/sau submit theo evidence | Kết quả cuối |
| --- | ---: | --- | --- |
${report.slots.map(slot => `| ${slot.slot} | ${slot.attemptCount} | ${slot.attempts.map(item => item.evidenceStatus).join(' → ') || 'UNKNOWN'} | ${slot.verified ? 'VERIFIED' : 'NOT_VERIFIED'} |`).join('\n')}

## Lỗi và Resume

| Classification | Số attempts |
| --- | ---: |
${classification.length ? classification.map(([key, count]) => `| ${key} | ${count} |`).join('\n') : '| Không có | 0 |'}

| Slot | Attempt | Evidence status | Classification | Vị trí source |
| --- | ---: | --- | --- | --- |
${failed.length ? failed.join('\n') : '| — | — | — | — | — |'}

Các dòng lỗi là attempt lịch sử; trạng thái VERIFIED cuối được đối chiếu riêng. Resume là lần chạy report mới cho cùng slot; Playwright retry là retry trong một report. Số lần retry authentication nội bộ: chưa xác định từ artifact lịch sử.

## Risk & Recommendations

- Theo dõi lỗi navigation, network và UI readiness theo chi nhánh; giữ retry giới hạn trước thao tác nghiệp vụ.
- Ghi structured counter cho retry authentication ở các batch sau để phân biệt với Resume.
- Giữ UNKNOWN, SUBMITTED và thiếu evidence ngoài luồng tự Resume cho đến khi đối soát phiếu thu.
- Dashboard nên nhận KPI theo slot, attempt, classification, evidence status và duration có nguồn; không nhận thông tin định danh bệnh nhân.
`;
}
