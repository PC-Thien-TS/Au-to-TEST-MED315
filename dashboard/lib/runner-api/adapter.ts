import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { RunEvidence, RunProgress, RunnerLauncher, ValidatedRunRequest } from './types.ts';

const repositoryRoot = path.resolve(process.cwd(), '..');
const runnerScript = path.join(repositoryRoot, 'scripts', 'run_med315_smoke.ps1');

export interface SmartSmokeInvocation {
  executable: string;
  args: readonly string[];
  cwd: string;
  shell: false;
}

export function buildSmartSmokeInvocation(request: ValidatedRunRequest): SmartSmokeInvocation {
  if (request.runnerType === 'PLAYWRIGHT_PERMISSION') {
    if (request.environment !== 'QA') throw new Error('KPI permission runner is restricted to QA.');
    const persona = request.roleAliases[0];
    return {
      executable: 'powershell.exe',
      args: ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(repositoryRoot, 'scripts', 'run_med315_kpi_permission.ps1'),'-Environment','QA','-Persona',persona,'-Workers',String(request.parameters.workers),'-Retries',String(request.parameters.retries),...(request.parameters.headed ? ['-Headed'] : [])],
      cwd: repositoryRoot,
      shell: false
    };
  }
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    runnerScript,
    '-Environment',
    request.environment,
    '-Module',
    request.module,
    '-Workers',
    String(request.parameters.workers),
    '-Retries',
    String(request.parameters.retries)
  ];
  if (request.parameters.headed) args.push('-Headed');
  if (request.environment === 'PRODUCTION') args.push('-AllowProduction');
  return { executable: 'powershell.exe', args, cwd: repositoryRoot, shell: false };
}

export function buildChildEnvironment(
  baseEnvironment: NodeJS.ProcessEnv,
  request: ValidatedRunRequest,
  progressFile: string,
  evidenceFile: string
): NodeJS.ProcessEnv {
  return {
    ...baseEnvironment,
    MED315_CONTROL_PROGRESS_FILE: progressFile,
    MED315_CONTROL_EVIDENCE_FILE: evidenceFile,
    ...request.environmentOverrides
  };
}

export class SmartSmokeLauncher implements RunnerLauncher {
  launch(
    request: ValidatedRunRequest,
    callbacks: {
      onStarted: () => void;
      onProgress: (progress: RunProgress) => void;
      onEvidence: (evidence: RunEvidence) => void;
    },
    runId: string
  ): Promise<number> {
    const invocation = buildSmartSmokeInvocation(request);
    const progressFile = path.join(repositoryRoot, 'artifacts', 'control-runs', runId, 'progress.json');
    const evidenceFile = path.join(repositoryRoot, 'artifacts', 'control-runs', runId, 'evidence.json');
    return new Promise((resolve, reject) => {
      const child = spawn(/* turbopackIgnore: true */ invocation.executable, invocation.args, {
        cwd: invocation.cwd,
        shell: invocation.shell,
        windowsHide: true,
        stdio: 'ignore',
        env: buildChildEnvironment(process.env, request, progressFile, evidenceFile)
      });
      let reading = false;
      let lastPayload = '';
      const readProgress = async () => {
        if (reading) return;
        reading = true;
        try {
          const payload = await readFile(progressFile, 'utf8');
          if (payload !== lastPayload) {
            callbacks.onProgress(JSON.parse(payload) as RunProgress);
            lastPayload = payload;
          }
        } catch {
          // Missing or transient sidecar content is retried after the reporter's next atomic write.
        } finally {
          reading = false;
        }
      };
      const timer = setInterval(() => void readProgress(), 500);
      let started = false;
      child.once('spawn', () => {
        started = true;
        callbacks.onStarted();
      });
      child.once('error', error => {
        clearInterval(timer);
        reject(error);
      });
      child.once('close', async code => {
        clearInterval(timer);
        await readProgress();
        try {
          const manifest = JSON.parse(await readFile(evidenceFile, 'utf8')) as RunEvidence;
          callbacks.onEvidence({ failedTests: (manifest.failedTests || []).map(test => ({
            id: test.id,
            title: test.title,
            ...(test.file ? { file: test.file } : {}),
            ...(test.errorSummary ? { errorSummary: test.errorSummary } : {}),
            artifacts: (test.artifacts || []).map(artifact => ({
              artifactId: artifact.artifactId,
              kind: artifact.kind,
              contentType: artifact.contentType,
              url: `/api/runs/${encodeURIComponent(runId)}/evidence/${encodeURIComponent(artifact.artifactId)}`
            }))
          })) });
        } catch {
          callbacks.onEvidence({ failedTests: [] });
        }
        if (!started) return;
        resolve(code ?? 1);
      });
    });
  }
}
