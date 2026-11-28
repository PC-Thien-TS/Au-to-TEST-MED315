"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleDot, Play, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  apiErrorMessage,
  availableEnvironments,
  availableModules,
  availableSuites,
  buildRunPayload,
  compatibleBranches,
  compatibleProfiles,
  formatElapsed,
  matchingTests,
  parameterDefaults,
  runEligibility,
  shouldPoll,
  statusMeaning,
  validateUiParameters
} from "@/lib/control-center/model";
import type {
  ControlCenterRun,
  BranchMetadata,
  ProfileMetadata,
  RegistryTestMetadata,
  UiEnvironment,
  UiParameter,
  UiRunStatus
} from "@/lib/control-center/types";

const statusStyles: Record<UiRunStatus, string> = {
  QUEUED: "border-amber-200 bg-amber-50 text-amber-800",
  RUNNING: "border-blue-200 bg-blue-50 text-blue-800",
  PASSED: "border-green-200 bg-green-50 text-green-800",
  FAILED: "border-red-200 bg-red-50 text-red-800",
  ERROR: "border-purple-200 bg-purple-50 text-purple-800"
};

function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function FailureEvidence({ run }: { run: ControlCenterRun }) {
  if (run.status !== "FAILED" || !run.evidence?.failedTests.length) return null;
  return (
    <div className="space-y-3 rounded-md border border-red-200 bg-red-50 p-4" data-testid="failure-evidence">
      <h3 className="font-semibold text-red-900">Failure Evidence ({run.evidence.failedTests.length})</h3>
      {run.evidence.failedTests.map(failure => {
        const screenshot = failure.artifacts.find(item => item.kind === "screenshot");
        const trace = failure.artifacts.find(item => item.kind === "trace");
        const errorContext = failure.artifacts.find(item => item.kind === "errorContext");
        return (
          <div key={failure.id} className="space-y-2 rounded bg-background p-3 text-sm">
            <div className="font-medium">{failure.title}</div>
            {failure.file && <div className="text-xs text-muted-foreground">{failure.file}</div>}
            {failure.errorSummary && <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{failure.errorSummary}</pre>}
            {screenshot && (
              <a href={screenshot.url} target="_blank" rel="noreferrer" className="block">
                <img src={screenshot.url} loading="lazy" alt={`Failure screenshot for ${failure.title}`} className="max-h-64 rounded border object-contain" />
                <span className="mt-1 inline-block text-blue-700 underline">View Screenshot</span>
              </a>
            )}
            <div className="flex flex-wrap gap-3">
              {trace && <a href={trace.url} className="text-blue-700 underline">Download Trace</a>}
              {errorContext && <a href={errorContext.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">View Error Context</a>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ParameterInput({
  name,
  schema,
  value,
  error,
  onChange
}: {
  name: string;
  schema: UiParameter;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}) {
  const commonClass = "mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm";
  let input;
  if (schema.type === "boolean") {
    input = (
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input id={`parameter-${name}`} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        Enabled
      </label>
    );
  } else if (schema.type === "select") {
    input = (
      <select id={`parameter-${name}`} className={commonClass} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select…</option>
        {schema.options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  } else if (schema.type === "multi-select") {
    input = (
      <select
        id={`parameter-${name}`}
        multiple
        className={commonClass}
        value={Array.isArray(value) ? value as string[] : []}
        onChange={(event) => onChange(Array.from(event.target.selectedOptions, option => option.value))}
      >
        {schema.options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  } else {
    input = (
      <input
        id={`parameter-${name}`}
        className={commonClass}
        type={schema.type === "number" ? "number" : "text"}
        min={schema.type === "number" ? schema.min : undefined}
        max={schema.type === "number" ? schema.max : undefined}
        value={typeof value === "string" || typeof value === "number" ? value : ""}
        onChange={(event) => onChange(schema.type === "number"
          ? (event.target.value === "" ? "" : Number(event.target.value))
          : event.target.value)}
      />
    );
  }

  return (
    <div>
      <label className="text-sm font-medium" htmlFor={`parameter-${name}`}>
        {name}{schema.required ? " *" : ""}
      </label>
      {input}
      {schema.description && <p className="mt-1 text-xs text-muted-foreground">{schema.description}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function ControlCenter({ tests, profiles, branches }: {
  tests: readonly RegistryTestMetadata[];
  profiles: readonly ProfileMetadata[];
  branches: readonly BranchMetadata[];
}) {
  const environments = useMemo(() => availableEnvironments(tests), [tests]);
  const [environment, setEnvironment] = useState<UiEnvironment>(
    environments.includes("STAGING") ? "STAGING" : environments[0]
  );
  const suites = useMemo(() => availableSuites(tests, environment), [tests, environment]);
  const [suite, setSuite] = useState(suites[0] ?? "");
  const modules = useMemo(() => availableModules(tests, environment, suite), [tests, environment, suite]);
  const [module, setModule] = useState(modules.includes("Login") ? "Login" : modules[0] ?? "");
  const filteredTests = useMemo(() => matchingTests(tests, environment, suite, module), [tests, environment, suite, module]);
  const firstActiveId = filteredTests.find(test => test.status === "ACTIVE")?.id ?? filteredTests[0]?.id ?? "";
  const [testId, setTestId] = useState(firstActiveId);
  const selectedTest = filteredTests.find(test => test.id === testId);
  const selectableProfiles = useMemo(() => compatibleProfiles(profiles, selectedTest, environment), [profiles, selectedTest, environment]);
  const selectableBranches = useMemo(() => compatibleBranches(branches, environment), [branches, environment]);
  const [profileId, setProfileId] = useState('DEFAULT');
  const [branchId, setBranchId] = useState('DEFAULT_BRANCH');
  const [parameters, setParameters] = useState<Record<string, unknown>>(() => parameterDefaults(selectedTest));
  const [parameterErrors, setParameterErrors] = useState<Record<string, string>>({});
  const [productionConfirmed, setProductionConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [currentRun, setCurrentRun] = useState<ControlCenterRun | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!suites.includes(suite)) setSuite(suites[0] ?? "");
  }, [suite, suites]);

  useEffect(() => {
    if (!modules.includes(module)) setModule(modules.includes("Login") ? "Login" : modules[0] ?? "");
  }, [module, modules]);

  useEffect(() => {
    if (!filteredTests.some(test => test.id === testId)) setTestId(firstActiveId);
  }, [filteredTests, firstActiveId, testId]);

  useEffect(() => {
    setParameters(parameterDefaults(selectedTest));
    setParameterErrors({});
    setProductionConfirmed(false);
  }, [selectedTest?.id, environment]);

  useEffect(() => {
    if (!selectableProfiles.some(profile => profile.id === profileId)) setProfileId(selectableProfiles[0]?.id ?? '');
  }, [profileId, selectableProfiles]);

  useEffect(() => {
    if (!selectableBranches.some(branch => branch.id === branchId)) setBranchId(selectableBranches[0]?.id ?? '');
  }, [branchId, selectableBranches]);

  useEffect(() => {
    if (!currentRun || !shouldPoll(currentRun.status)) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/runs/${encodeURIComponent(currentRun.runId)}`, { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error?.message || "Cannot load run status.");
        if (!cancelled) setCurrentRun(payload.run as ControlCenterRun);
      } catch (error) {
        if (!cancelled) setApiError(error instanceof Error ? error.message : "Cannot load run status.");
      }
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentRun]);

  const eligibility = runEligibility(selectedTest, environment, productionConfirmed);
  const contextReady = Boolean(profileId && branchId);
  const runActive = currentRun ? shouldPoll(currentRun.status) : false;
  const currentRunTest = currentRun ? tests.find(test => test.id === currentRun.testId) : undefined;

  async function startRun() {
    if (!selectedTest) return;
    const errors = validateUiParameters(selectedTest, parameters);
    setParameterErrors(errors);
    if (Object.keys(errors).length || !eligibility.runnable || !contextReady) return;
    setSubmitting(true);
    setApiError(null);
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRunPayload(selectedTest, environment, profileId, branchId, parameters))
      });
      const payload = await response.json();
      if (!response.ok) {
        setApiError(apiErrorMessage(response.status, payload?.error?.message));
        return;
      }
      setCurrentRun(payload.run as ControlCenterRun);
    } catch {
      setApiError("The local Runner API is unavailable.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">MED315 Automation Control Center</h1>
          <p className="text-muted-foreground">Run registry-approved automation through the local QA controller.</p>
        </div>
        <div className="rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-800">{environment}</div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Card>
          <CardHeader><CardTitle>Configure Run</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium">Environment
                <select aria-label="Environment" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={environment}
                  onChange={(event) => setEnvironment(event.target.value as UiEnvironment)}>
                  {environments.map(value => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Suite
                <select aria-label="Suite" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={suite}
                  onChange={(event) => setSuite(event.target.value)}>
                  {suites.map(value => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Module
                <select aria-label="Module" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={module}
                  onChange={(event) => setModule(event.target.value)}>
                  {modules.map(value => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Test
                <select aria-label="Test" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={testId}
                  onChange={(event) => setTestId(event.target.value)}>
                  {filteredTests.map(test => (
                    <option key={test.id} value={test.id} disabled={test.status !== "ACTIVE"}>
                      {test.name}{test.status !== "ACTIVE" ? ` (${test.status})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium">Profile
                <select aria-label="Profile" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={profileId}
                  onChange={(event) => setProfileId(event.target.value)}>
                  {selectableProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
                </select>
                {!selectableProfiles.length && <span className="mt-1 block text-xs text-destructive">No configured profile is available for this test.</span>}
              </label>
              <label className="text-sm font-medium">Branch
                <select aria-label="Branch" className="mt-1 w-full rounded-md border bg-background px-3 py-2" value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}>
                  {selectableBranches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
            </div>

            {selectedTest?.description && <p className="rounded-md bg-muted p-3 text-sm">{selectedTest.description}</p>}

            <div>
              <h2 className="mb-3 font-semibold">Parameters</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {selectedTest && Object.entries(selectedTest.parameters).map(([name, schema]) => (
                  <ParameterInput key={name} name={name} schema={schema} value={parameters[name]}
                    error={parameterErrors[name]} onChange={(value) => setParameters(current => ({ ...current, [name]: value }))} />
                ))}
              </div>
            </div>

            {environment === "PRODUCTION" && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                <div className="flex gap-2 font-medium"><AlertTriangle className="h-5 w-5" />Production runs are read-only and remain protected by AUTO-003 Production Guard.</div>
                <label className="mt-3 flex items-center gap-2">
                  <input type="checkbox" checked={productionConfirmed} onChange={(event) => setProductionConfirmed(event.target.checked)} />
                  I confirm this is a read-only Production smoke run
                </label>
              </div>
            )}

            {apiError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{apiError}</div>}
            {!eligibility.runnable && eligibility.reason && <p className="text-sm text-muted-foreground">{eligibility.reason}</p>}

            <button
              type="button"
              onClick={startRun}
              disabled={submitting || runActive || !eligibility.runnable || !contextReady}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-5 w-5" />{submitting ? "Submitting…" : runActive ? "Run in progress" : "RUN"}
            </button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Current Run</CardTitle></CardHeader>
          <CardContent>
            {!currentRun ? (
              <div className="py-10 text-center text-sm text-muted-foreground">No run started from this page yet.</div>
            ) : (
              <div className="space-y-4">
                <div className={`flex items-center gap-3 rounded-md border p-4 ${statusStyles[currentRun.status]}`}>
                  {currentRun.status === "PASSED" ? <CheckCircle2 /> : currentRun.status === "RUNNING" || currentRun.status === "QUEUED" ? <CircleDot /> : <XCircle />}
                  <div><div data-testid="run-status" className="text-xl font-bold">{currentRun.status}</div><div className="text-xs">{statusMeaning(currentRun.status)}</div></div>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Run ID</dt><dd data-testid="run-id" className="break-all font-mono text-xs">{currentRun.runId}</dd>
                  <dt className="text-muted-foreground">Test</dt><dd>{currentRunTest?.name ?? currentRun.testId}</dd>
                  <dt className="text-muted-foreground">Environment</dt><dd>{currentRun.environment}</dd>
                  <dt className="text-muted-foreground">Module</dt><dd>{currentRun.module}</dd>
                  <dt className="text-muted-foreground">Suite</dt><dd>{currentRun.suite}</dd>
                  <dt className="text-muted-foreground">Profile</dt><dd>{currentRun.profileName}</dd>
                  <dt className="text-muted-foreground">Branch</dt><dd>{currentRun.branchName}</dd>
                  <dt className="text-muted-foreground">Created</dt><dd>{formatTime(currentRun.createdAt)}</dd>
                  <dt className="text-muted-foreground">Started</dt><dd>{formatTime(currentRun.startedAt)}</dd>
                  <dt className="text-muted-foreground">Completed</dt><dd>{formatTime(currentRun.completedAt)}</dd>
                  <dt className="text-muted-foreground">Exit code</dt><dd>{currentRun.exitCode ?? "—"}</dd>
                </dl>
                {currentRun.status === "QUEUED" ? (
                  <div className="rounded-md bg-muted p-4 text-sm text-muted-foreground">Waiting for the runner to start…</div>
                ) : currentRun.progress ? (
                  <div className="space-y-3 rounded-md border p-4" data-testid="run-progress">
                    <div className="flex items-center justify-between text-sm font-medium">
                      <span>{currentRun.progress.completed} / {currentRun.progress.total ?? "?"} completed</span>
                      <span>{currentRun.progress.percent ?? 0}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-blue-600 transition-all" style={{ width: `${currentRun.progress.percent ?? 0}%` }} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-sm">
                      <div><div className="font-semibold text-green-700">{currentRun.progress.passed}</div><div className="text-muted-foreground">Passed</div></div>
                      <div><div className="font-semibold text-red-700">{currentRun.progress.failed}</div><div className="text-muted-foreground">Failed</div></div>
                      <div><div className="font-semibold">{currentRun.progress.skipped}</div><div className="text-muted-foreground">Skipped</div></div>
                    </div>
                    {currentRun.progress.currentTest && <div className="text-sm"><span className="text-muted-foreground">Current: </span>{currentRun.progress.currentTest}</div>}
                    <div className="text-sm"><span className="text-muted-foreground">Elapsed: </span>{formatElapsed(currentRun.elapsedMs)}</div>
                  </div>
                ) : null}
                <FailureEvidence run={currentRun} />
                {currentRun.error && <div className="rounded bg-red-50 p-3 text-sm text-red-700">{currentRun.error}</div>}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
