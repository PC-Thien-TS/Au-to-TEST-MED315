import type { SafeBatchSlot } from './report.ts';

export function filterBatchSlots(slots: SafeBatchSlot[], branch: string, status: string, classificationFilter: string): SafeBatchSlot[] {
  return slots.filter(slot => (branch === 'ALL' || slot.branch === branch) &&
    (status === 'ALL' || (status === 'VERIFIED' ? slot.verified :
      slot.finalEvidenceStatus === status || slot.attempts.some(attempt => attempt.evidenceStatus === status))) &&
    (classificationFilter === 'ALL' || slot.attempts.some(attempt => attempt.errorClassification === classificationFilter)));
}

export function percent(part: number, total: number): number {
  return total > 0 ? Math.round(part / total * 100) : 0;
}

export function formatDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined) return '—';
  const seconds = Math.round(durationMs / 1000);
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s` : `${seconds}s`;
}
