export interface Med315SmokeResult {
  run_id?: string;
  timestamp?: string;
  project: string;
  suite: string;
  environment: string;
  selected_module?: string;
  started_at: string;
  finished_at: string;
  duration_ms: number;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  status: string;
  modules: Array<{
    name: string;
    passed: number;
    failed: number;
    skipped: number;
    duration_ms: number;
    status: string;
  }>;
  tests: Array<{
    title: string;
    module: string;
    spec_file: string;
    status: string;
    duration_ms: number;
    error?: string;
    stack?: string;
    artifacts: Array<{ name?: string; path?: string; content_type?: string }>;
  }>;
}

export interface Med315SmokeResponse {
  available: boolean;
  result: Med315SmokeResult | null;
}

export interface Med315RunSummary {
  run_id: string;
  timestamp: string;
  environment: string;
  module: string;
  status: string;
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  duration_ms: number;
  detail: string;
}

export interface Med315HistoryResponse {
  available: boolean;
  retention: number;
  runs: Med315RunSummary[];
}
