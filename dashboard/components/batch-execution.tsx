"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Slot = { slotId: string; branch: string; status: string; attempts: number; errorClassification: string | null;
  history: { attempt: number; status: string; startedAt: string; completedAt: string | null; errorClassification: string | null }[] };
type Execution = { executionId: string; status: string; completedSlots: number; remainingSlots: number; safeToResume: boolean; errorClassification: string | null; slots: Slot[] };
type Preview = { environment: string; branches: { key: string; name: string; service: string; plannedPatients: number | null }[]; plannedPatients: number | null;
  envValidation: { status: string; issueCodes: string[] }; resumeValidation: { status: string; issueCodes: string[] }; runnerBusy: boolean; safetyWarnings: string[] };
const endpoint = '/api/batch-execution';
const basePlan = { environment: 'QA', branchMode: 'SAN_AND_NHI', operation: 'RUN' } as const;
async function api(url: string, method: 'GET' | 'POST', intent?: string, body?: unknown) {
  const response = await fetch(url, { method, cache: 'no-store', headers: method === 'POST' ? { 'Content-Type': 'application/json', 'x-med315-control-intent': intent! } : undefined,
    body: method === 'POST' ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.code || `HTTP_${response.status}`);
  return data;
}

export function BatchExecutionView() {
  const [count, setCount] = useState(5);
  const [resumeBatchId, setResumeBatchId] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [execution, setExecution] = useState<Execution | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = { ...basePlan, countPerBranch: count, ...(resumeBatchId.trim() ? { resumeBatchId: resumeBatchId.trim() } : {}) };
  const reset = () => { setPreview(null); setExecution(null); setToken(null); setChecked(false); setSelectedSlot(null); setError(null); };
  useEffect(() => {
    void api(`${endpoint}/executions`, 'GET').then(data => { if (data.active) setExecution(data.active); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!execution || !['RUNNING', 'STOP_REQUESTED'].includes(execution.status)) return;
    const timer = setInterval(() => { void api(`${endpoint}/executions/${execution.executionId}`, 'GET').then(data => setExecution(data.execution)).catch(() => {}); }, 700);
    return () => clearInterval(timer);
  }, [execution]);
  async function previewPlan() {
    setBusy(true); setError(null); setToken(null); setExecution(null); setChecked(false);
    try { const data = await api(`${endpoint}/preview`, 'POST', 'batch-preview-v1', plan); setPreview(data.plan); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function prepare() {
    setBusy(true); setError(null);
    try { const data = await api(`${endpoint}/executions`, 'POST', 'batch-prepare-v1', plan);
      setPreview(data.plan); setExecution(data.execution); setToken(data.confirmation.token); setExpiresAt(data.confirmation.expiresAt); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function confirm() {
    if (!execution || !token || !checked) return;
    setBusy(true); setError(null); const oneTimeToken = token; setToken(null);
    try { const data = await api(`${endpoint}/executions/${execution.executionId}/confirm`, 'POST', 'batch-confirm-v1', { token: oneTimeToken, plan }); setExecution(data.execution); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function stop() {
    if (!execution) return; setBusy(true); setError(null);
    try { const data = await api(`${endpoint}/executions/${execution.executionId}/stop`, 'POST', 'batch-stop-v1', {}); setExecution(data.execution); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  const ready = preview?.envValidation.status === 'PASS' && ['PASS', 'NOT_REQUESTED'].includes(preview.resumeValidation.status) && !preview.runnerBusy;
  return <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
    <div><h1 className="text-2xl font-bold">Batch execution · Mock</h1><p className="text-sm text-muted-foreground">QA only. This stage never starts Playwright or creates a patient or payment.</p></div>
    <Card><CardHeader><CardTitle>Configuration</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-3">
      <label className="text-sm">Environment<input className="mt-1 w-full rounded border p-2" value="QA" readOnly /></label>
      <label className="text-sm">Patients per branch<input className="mt-1 w-full rounded border p-2" type="number" min={1} max={5} value={count} onChange={event => { reset(); setCount(Number(event.target.value)); }} /></label>
      <label className="text-sm">Resume batch ID (optional)<input className="mt-1 w-full rounded border p-2" value={resumeBatchId} onChange={event => { reset(); setResumeBatchId(event.target.value); }} /></label>
      <div className="md:col-span-3"><button className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50" disabled={busy} onClick={() => void previewPlan()}>Validate / Preview</button></div>
    </CardContent></Card>
    {error && <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-red-800">{error}</div>}
    {preview && <Card><CardHeader><CardTitle>Execution plan</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
      <div>QA · SAN + NHI · {preview.plannedPatients ?? 'Unknown'} planned patients · ENV {preview.envValidation.status} · Resume {preview.resumeValidation.status} · Lock {preview.runnerBusy ? 'BUSY' : 'FREE'}</div>
      <div className="grid gap-3 md:grid-cols-2">{preview.branches.map(branch => <div key={branch.key} className="rounded border p-3"><b>{branch.name}</b><div>{branch.service}</div><div>{branch.plannedPatients ?? 'Unknown'} planned</div></div>)}</div>
      {preview.envValidation.issueCodes.concat(preview.resumeValidation.issueCodes).map(code => <div key={code} className="text-red-800">{code}</div>)}
      <ul className="list-inside list-disc text-amber-800">{preview.safetyWarnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
      {!execution && <button disabled={busy || !ready} onClick={() => void prepare()} className="rounded bg-amber-700 px-4 py-2 text-white disabled:opacity-50">Prepare mock RUN</button>}
    </CardContent></Card>}
    {execution && <Card><CardHeader><CardTitle>Execution {execution.executionId}</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
      <div>Status: <b>{execution.status}</b> · Completed: {execution.completedSlots} · Remaining: {execution.remainingSlots} · Safe to resume: {String(execution.safeToResume)}</div>
      <div className="grid gap-2 md:grid-cols-2">{(['SAN', 'NHI'] as const).map(branch => <div key={branch} className="rounded border p-2">{branch}: {execution.slots.filter(slot => slot.branch === branch && slot.status === 'VERIFIED').length}/{execution.slots.filter(slot => slot.branch === branch).length} VERIFIED</div>)}</div>
      {execution.errorClassification && <div>Error classification: {execution.errorClassification}</div>}
      {token && <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3"><div>Mock RUN confirmation expires {expiresAt ? new Date(expiresAt).toLocaleTimeString() : ''}.</div>
        <label className="flex items-start gap-2"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} /><span>I confirm this exact QA plan. In a future real run, patients and payments would be created. This run is mock only.</span></label>
        <button disabled={!checked || busy} onClick={() => void confirm()} className="rounded bg-red-700 px-4 py-2 text-white disabled:opacity-50">Confirm mock RUN</button></div>}
      {execution.status === 'RUNNING' && <button disabled={busy} onClick={() => void stop()} className="rounded border px-4 py-2">Request safe stop</button>}
      {execution.status === 'COMPLETED' && <Link className="text-blue-700 underline" href="/control-center/batch-stability">View historical Stability Report</Link>}
      <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left"><thead><tr><th>Slot</th><th>Branch</th><th>Status</th><th>Attempts</th><th>Classification</th></tr></thead><tbody>{execution.slots.map(slot => <tr key={slot.slotId} className="border-t"><td><button className="text-blue-700 underline" onClick={() => setSelectedSlot(slot.slotId)}>{slot.slotId}</button></td><td>{slot.branch}</td><td>{slot.status}</td><td>{slot.attempts}</td><td>{slot.errorClassification ?? '—'}</td></tr>)}</tbody></table></div>
      {selectedSlot && <div className="rounded border p-3"><b>{selectedSlot} · Attempt history</b>{(execution.slots.find(slot => slot.slotId === selectedSlot)?.history ?? []).length === 0
        ? <p>No attempts yet.</p> : (execution.slots.find(slot => slot.slotId === selectedSlot)?.history ?? []).map(item => <p key={item.attempt}>#{item.attempt} · {item.status} · {item.startedAt} → {item.completedAt ?? 'In progress'} · {item.errorClassification ?? 'No error'}</p>)}</div>}
    </CardContent></Card>}
  </div>;
}
