"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Clock, FileText, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Med315HistoryResponse, Med315SmokeResponse } from "@/lib/types";

function formatDuration(durationMs?: number) {
  if (!durationMs) return "N/A";
  const minutes = Math.floor(durationMs / 60_000);
  const seconds = Math.round((durationMs % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export default function Med315DashboardPage() {
  const [data, setData] = useState<Med315SmokeResponse | null>(null);
  const [history, setHistory] = useState<Med315HistoryResponse>({ available: false, retention: 30, runs: [] });
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/med315-smoke-latest.json", { cache: "no-store" }),
      fetch("/med315-smoke-history.json", { cache: "no-store" })
    ])
      .then(async ([latestResponse, historyResponse]) => {
        if (!latestResponse.ok) throw new Error(`Cannot load med315-smoke-latest.json: ${latestResponse.status}`);
        return {
          latest: await latestResponse.json() as Med315SmokeResponse,
          historyPayload: historyResponse.ok
            ? await historyResponse.json() as Med315HistoryResponse
            : { available: false, retention: 30, runs: [] }
        };
      })
      .then(({ latest, historyPayload }) => {
        setData(latest);
        setHistory(historyPayload);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : String(loadError)))
      .finally(() => setIsLoading(false));
  }, []);

  function selectRun(detail: string) {
    setIsLoading(true);
    setError(null);
    fetch(detail, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Cannot load run detail: ${response.status}`);
        return response.json();
      })
      .then((payload: Med315SmokeResponse) => setData(payload))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : String(loadError)))
      .finally(() => setIsLoading(false));
  }

  if (isLoading) {
    return <div className="flex h-screen items-center justify-center">Loading MED315 result...</div>;
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center p-8">
        <div className="max-w-md text-center">
          <h2 className="mb-2 text-xl font-semibold text-red-600">Error loading MED315 result</h2>
          <p className="mb-4 text-sm text-muted-foreground">{error}</p>
          <p className="text-xs text-muted-foreground">Expected file: dashboard/public/med315-smoke-latest.json</p>
        </div>
      </div>
    );
  }

  const result = data?.result;
  const failedTests = result?.tests.filter((test) => test.status !== "passed" && test.status !== "skipped") ?? [];

  return (
    <div className="space-y-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">MED315 Web Smoke</h1>
        <p className="text-muted-foreground">
          Default target is staging. Production requires explicit post-release approval.
        </p>
      </div>

      {!data?.available || !result ? (
        <Card>
          <CardContent className="py-8 text-muted-foreground">
            No MED315 Playwright result yet. Run <code>scripts/run_med315_smoke.ps1</code>, then refresh this page.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>Run History</CardTitle></CardHeader>
            <CardContent>
              {history.runs.length === 0 ? (
                <p className="text-muted-foreground">History starts with the next smoke execution.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b text-xs text-muted-foreground">
                      <tr>
                        <th className="p-2">Timestamp</th><th className="p-2">Environment</th>
                        <th className="p-2">Module</th><th className="p-2">Status</th>
                        <th className="p-2">Passed / Failed / Skipped / Total</th><th className="p-2">Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.runs.map((run, index) => (
                        <tr key={run.run_id} className="cursor-pointer border-b hover:bg-muted" onClick={() => selectRun(run.detail)}>
                          <td className="p-2">
                            {new Date(run.timestamp).toLocaleString()}
                            {index === 0 && <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">Latest</span>}
                          </td>
                          <td className="p-2">{run.environment}</td><td className="p-2">{run.module}</td>
                          <td className={run.status === "passed" ? "p-2 font-medium text-green-600" : "p-2 font-medium text-red-600"}>{run.status.toUpperCase()}</td>
                          <td className="p-2">{run.passed} / {run.failed} / {run.skipped} / {run.total}</td>
                          <td className="p-2">{formatDuration(run.duration_ms)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Environment</CardTitle>
                <FileText className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{result.environment}</div>
                <div className="text-xs text-muted-foreground">{result.selected_module || "Legacy run"}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Status</CardTitle>
                {result.status === "passed" ? (
                  <CheckCircle className="h-4 w-4 text-green-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600" />
                )}
              </CardHeader>
              <CardContent>
                <div className={result.status === "passed" ? "text-2xl font-bold text-green-600" : "text-2xl font-bold text-red-600"}>
                  {result.status.toUpperCase()}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Passed</CardTitle>
                <CheckCircle className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{result.passed}/{result.total}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Failed</CardTitle>
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{result.failed}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Duration</CardTitle>
                <Clock className="h-4 w-4 text-slate-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatDuration(result.duration_ms)}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Modules</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                {result.modules.map((module) => (
                  <div key={module.name} className="rounded border p-3">
                    <div className="font-medium">{module.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {module.status.toUpperCase()} · {module.passed} passed · {module.failed} failed · {module.skipped} skipped
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Failures</CardTitle>
            </CardHeader>
            <CardContent>
              {failedTests.length === 0 ? (
                <p className="text-muted-foreground">No failed MED315 smoke tests.</p>
              ) : (
                <div className="space-y-3">
                  {failedTests.map((test) => (
                    <div key={`${test.spec_file}-${test.title}`} className="rounded border p-3">
                      <div className="font-medium">{test.title}</div>
                      <div className="text-xs text-muted-foreground">{test.module} · {test.spec_file}</div>
                      {test.error && <pre className="mt-2 whitespace-pre-wrap text-xs text-red-600">{test.error}</pre>}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
