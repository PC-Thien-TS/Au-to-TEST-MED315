import { RunnerApiError } from '../runner-api/validation.ts';

const batchIdPattern = /^\d{8}-\d{6}-[0-9a-f]{8}$/;
const allowedFields = new Set(['environment', 'countPerBranch', 'branchMode', 'operation', 'resumeBatchId']);

export interface BatchPreviewRequest {
  environment: 'QA';
  countPerBranch: number;
  branchMode: 'SAN_AND_NHI';
  operation: 'VALIDATE_ONLY' | 'RUN';
  resumeBatchId?: string;
}

export function validateBatchPreviewRequest(body: unknown): BatchPreviewRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RunnerApiError(400, 'INVALID_BATCH_REQUEST', 'Batch request must be an object.');
  }
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some(key => !allowedFields.has(key))) {
    throw new RunnerApiError(400, 'UNKNOWN_FIELD', 'Unsupported batch request field.');
  }
  if (value.environment !== 'QA') throw new RunnerApiError(403, 'QA_ONLY', 'Batch execution is limited to QA.');
  if (!Number.isInteger(value.countPerBranch) || Number(value.countPerBranch) < 1 || Number(value.countPerBranch) > 5) {
    throw new RunnerApiError(400, 'INVALID_COUNT', 'countPerBranch must be an integer from 1 to 5.');
  }
  if (value.branchMode !== 'SAN_AND_NHI') {
    throw new RunnerApiError(400, 'INVALID_BRANCH_MODE', 'Only SAN_AND_NHI is supported.');
  }
  if (value.operation !== 'VALIDATE_ONLY' && value.operation !== 'RUN') {
    throw new RunnerApiError(400, 'INVALID_OPERATION', 'Operation must be VALIDATE_ONLY or RUN.');
  }
  if (value.resumeBatchId !== undefined &&
      (typeof value.resumeBatchId !== 'string' || !batchIdPattern.test(value.resumeBatchId))) {
    throw new RunnerApiError(400, 'INVALID_BATCH_ID', 'Resume batch ID is invalid.');
  }
  if (value.resumeBatchId && value.countPerBranch !== 5) {
    throw new RunnerApiError(400, 'UNSUPPORTED_RESUME_COUNT', 'The existing Resume contract requires countPerBranch=5.');
  }
  return {
    environment: 'QA', countPerBranch: value.countPerBranch as number,
    branchMode: 'SAN_AND_NHI', operation: value.operation,
    ...(value.resumeBatchId ? { resumeBatchId: value.resumeBatchId } : {})
  };
}

export class BatchExecutionGate {
  private activeBatchId: string | null = null;

  claim(batchId: string): void {
    if (this.activeBatchId !== null) throw new RunnerApiError(409, 'BATCH_BUSY', 'Another batch is active.');
    this.activeBatchId = batchId;
  }

  release(batchId: string): void {
    if (this.activeBatchId === batchId) this.activeBatchId = null;
  }

  isBusy(): boolean { return this.activeBatchId !== null; }
}

const globalGate = globalThis as typeof globalThis & { __med315BatchGate?: BatchExecutionGate };
export const batchExecutionGate = globalGate.__med315BatchGate ??= new BatchExecutionGate();
