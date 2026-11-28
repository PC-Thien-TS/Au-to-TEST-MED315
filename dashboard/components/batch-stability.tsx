'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { filterBatchSlots, formatDuration, percent } from '@/lib/batch-stability/view-model';
import type { SafeBatchReport, SafeBatchSlot } from '@/lib/batch-stability/report';

const branchLabels = { SAN: 'Sản', NHI: 'Nhi' };

function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <Card><CardContent className="p-5"><div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
    <div className="mt-2 text-3xl font-bold tabular-nums">{value}</div>{note && <div className="mt-1 text-xs text-muted-foreground">{note}</div>}</CardContent></Card>;
}

function BranchChart({ report }: { report: SafeBatchReport }) {
  return <Card><CardHeader><CardTitle>So sánh chi nhánh</CardTitle></CardHeader><CardContent className="space-y-5">
    {(['SAN', 'NHI'] as const).map(branch => {
      const item = report.branches[branch];
      const verified = percent(item.verifiedSlots, item.expectedSlots);
      const first = percent(item.firstAttemptPassSlots, item.expectedSlots);
      return <div key={branch}>
        <div className="mb-2 flex justify-between text-sm"><strong>{branchLabels[branch]}</strong><span>{item.verifiedSlots}/{item.expectedSlots} verified · {item.attemptCount} attempts</span></div>
        <div className="space-y-2">
          <div className="flex items-center gap-3 text-xs"><span className="w-20">Final</span><div className="h-2 flex-1 rounded-full bg-slate-100" role="progressbar" aria-label={`${branchLabels[branch]} final verified`} aria-valuenow={verified} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${verified}%` }} /></div><span className="w-10 text-right">{verified}%</span></div>
          <div className="flex items-center gap-3 text-xs"><span className="w-20">Lần đầu</span><div className="h-2 flex-1 rounded-full bg-slate-100" role="progressbar" aria-label={`${branchLabels[branch]} first attempt`} aria-valuenow={first} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded-full bg-blue-500" style={{ width: `${first}%` }} /></div><span className="w-10 text-right">{first}%</span></div>
        </div>
      </div>;
    })}
  </CardContent></Card>;
}

export function BatchStability() {
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [batchId, setBatchId] = useState('');
  const [report, setReport] = useState<SafeBatchReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branch, setBranch] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [classification, setClassification] = useState('ALL');
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/batch-stability', { cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error(`Không thể tải danh sách batch (${response.status}).`); return response.json(); })
      .then((data: { batchIds?: string[] }) => { if (active) { const ids = data.batchIds || []; setBatchIds(ids); setBatchId(ids[0] || ''); setLoading(false); } })
      .catch(() => { if (active) { setError('Không thể tải danh sách batch. Kiểm tra truy cập Dashboard trên localhost.'); setLoading(false); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!batchId) { setReport(null); return; }
    let active = true;
    setLoading(true); setError(null); setSelectedSlot(null);
    fetch(`/api/batch-stability/${encodeURIComponent(batchId)}`, { cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); })
      .then((data: { report: SafeBatchReport }) => { if (active) setReport(data.report); })
      .catch(() => { if (active) setError('Không thể tải Stability Report cho batch đã chọn.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [batchId]);

  const slots = useMemo(() => filterBatchSlots(report?.slots || [], branch, status, classification), [report, branch, status, classification]);
  const selected: SafeBatchSlot | undefined = report?.slots.find(item => item.slot === selectedSlot);
  const classifications = Object.keys(report?.totals.errorClassifications || {});
  const t = report?.totals;

  return <div className="space-y-6 p-4 md:p-8" data-testid="batch-stability-view">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-blue-700">MED315 · Control Center</p><h1 className="text-3xl font-bold">Batch Stability</h1><p className="mt-1 text-sm text-muted-foreground">Báo cáo chỉ đọc từ Playwright evidence đã lọc.</p></div>
      {batchIds.length > 0 && <label className="text-sm">Batch ID<select aria-label="Batch ID" className="mt-1 block rounded-md border bg-background px-3 py-2" value={batchId} onChange={event => setBatchId(event.target.value)}>{batchIds.map(id => <option key={id} value={id}>{id}</option>)}</select></label>}</div>
    {loading && <Card><CardContent className="p-6" role="status">Đang tải báo cáo batch…</CardContent></Card>}
    {error && <Card><CardContent className="p-6 text-red-700" role="alert">{error}</CardContent></Card>}
    {!loading && !error && !report && <Card><CardContent className="p-6 text-muted-foreground">Chưa có Stability Report. Tạo report bằng CLI read-only trước khi xem tại đây.</CardContent></Card>}
    {report && !loading && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Slots" value={t?.expectedSlots || 0} note={`${t?.verifiedSlots || 0} VERIFIED`} />
        <Metric label="Final Verified Rate" value={`${percent(t?.verifiedSlots || 0, t?.expectedSlots || 0)}%`} />
        <Metric label="First Attempt Pass Rate" value={`${percent(t?.firstAttemptPassSlots || 0, t?.expectedSlots || 0)}%`} note={`${t?.passAfterResumeSlots || 0} slot PASS sau Resume`} />
        <Metric label="Test Attempts" value={t?.attemptCount || 0} note={`${t?.resumeAttempts || 0} Resume · ${t?.playwrightRetries || 0} Playwright retries`} />
        <Metric label="Execution Duration" value={formatDuration(t?.sumPlaywrightDurationMs)} note="Tổng duration Playwright; không gồm global setup" />
        <Metric label="PREPARED" value={t?.preSubmitAttempts || 0} />
        <Metric label="UNKNOWN / thiếu evidence" value={t?.unknownOrMissingEvidenceAttempts || 0} />
        <Metric label="SUBMITTED chưa xác minh" value={t?.submittedAttempts || 0} />
      </div>
      <BranchChart report={report} />
      <Card><CardHeader><CardTitle>Slots & attempts</CardTitle></CardHeader><CardContent>
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-xs">Chi nhánh<select aria-label="Lọc chi nhánh" value={branch} onChange={event => setBranch(event.target.value)} className="mt-1 block min-w-32 rounded border bg-background px-2 py-2 text-sm"><option value="ALL">Tất cả</option><option value="SAN">Sản</option><option value="NHI">Nhi</option></select></label>
          <label className="text-xs">Trạng thái<select aria-label="Lọc trạng thái" value={status} onChange={event => setStatus(event.target.value)} className="mt-1 block min-w-32 rounded border bg-background px-2 py-2 text-sm"><option value="ALL">Tất cả</option><option value="VERIFIED">VERIFIED</option><option value="PREPARED">PREPARED</option><option value="UNKNOWN">UNKNOWN</option><option value="SUBMITTED">SUBMITTED</option><option value="NOT_VERIFIED">NOT_VERIFIED</option></select></label>
          <label className="text-xs">Lỗi<select aria-label="Lọc classification" value={classification} onChange={event => setClassification(event.target.value)} className="mt-1 block min-w-44 rounded border bg-background px-2 py-2 text-sm"><option value="ALL">Tất cả</option>{classifications.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        {slots.length === 0 ? <p className="py-5 text-sm text-muted-foreground">Không có slot khớp bộ lọc.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="border-b text-xs text-muted-foreground"><tr><th className="p-2">Slot</th><th className="p-2">Branch</th><th className="p-2">Final</th><th className="p-2">Attempts</th><th className="p-2">Resume</th><th className="p-2">Duration</th><th className="p-2">Classification</th></tr></thead><tbody>{slots.map(slot => <tr key={slot.slot} className="border-b last:border-0"><td className="p-2"><button type="button" className="font-semibold text-blue-700 underline-offset-2 hover:underline" onClick={() => setSelectedSlot(slot.slot)} aria-pressed={selectedSlot === slot.slot}>{slot.slot}</button></td><td className="p-2">{branchLabels[slot.branch]}</td><td className={`p-2 font-medium ${slot.verified ? 'text-emerald-700' : 'text-amber-700'}`}>{slot.verified ? 'VERIFIED' : slot.finalEvidenceStatus}</td><td className="p-2">{slot.attemptCount}</td><td className="p-2">{slot.resumeAttempts}</td><td className="p-2">{formatDuration(slot.attempts.reduce((sum, item) => sum + (item.durationMs || 0), 0))}</td><td className="p-2">{[...new Set(slot.attempts.map(item => item.errorClassification).filter(item => item !== 'NONE'))].join(', ') || '—'}</td></tr>)}</tbody></table></div>}
      </CardContent></Card>
      {selected && <Card data-testid="attempt-history"><CardHeader><CardTitle>Lịch sử {selected.slot}</CardTitle></CardHeader><CardContent><p className="mb-3 text-xs text-muted-foreground">Chỉ hiển thị evidence đã lọc. Raw trace và ảnh có thể chứa dữ liệu nhạy cảm nên không mở trực tiếp.</p><div className="space-y-3">{selected.attempts.map(item => <div key={`${selected.slot}-${item.attempt}`} className="rounded-md border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>Attempt {item.attempt} · {item.evidenceStatus}</strong><span>{item.startedAt ? new Date(item.startedAt).toLocaleString('vi-VN') : 'Không có thời điểm'} · {formatDuration(item.durationMs)}</span></div><div className="mt-1 text-muted-foreground">{item.errorClassification === 'NONE' ? 'Không có lỗi' : item.errorClassification}{item.rootCauseEvidence.source ? ` · ${item.rootCauseEvidence.source}` : ''}</div><div className="mt-1 text-xs text-muted-foreground">Minimal evidence: {item.rootCauseEvidence.minimalEvidencePresent ? 'Có' : 'Thiếu'} · Receipt matches: {item.rootCauseEvidence.receiptMatchCount ?? 'Không rõ'}</div></div>)}</div></CardContent></Card>}
    </>}
  </div>;
}
