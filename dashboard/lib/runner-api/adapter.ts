import { spawn } from 'node:child_process';
import path from 'node:path';
import type { RunnerLauncher, ValidatedRunRequest } from './types.ts';

const repositoryRoot = path.resolve(process.cwd(), '..');
const runnerScript = path.join(repositoryRoot, 'scripts', 'run_med315_smoke.ps1');

export interface SmartSmokeInvocation {
  executable: string;
  args: readonly string[];
  cwd: string;
  shell: false;
}

export function buildSmartSmokeInvocation(request: ValidatedRunRequest): SmartSmokeInvocation {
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

export class SmartSmokeLauncher implements RunnerLauncher {
  launch(request: ValidatedRunRequest, onStarted: () => void): Promise<number> {
    const invocation = buildSmartSmokeInvocation(request);
    return new Promise((resolve, reject) => {
      const child = spawn(/* turbopackIgnore: true */ invocation.executable, invocation.args, {
        cwd: invocation.cwd,
        shell: invocation.shell,
        windowsHide: true,
        stdio: 'ignore'
      });
      let started = false;
      child.once('spawn', () => {
        started = true;
        onStarted();
      });
      child.once('error', reject);
      child.once('close', code => {
        if (!started) return;
        resolve(code ?? 1);
      });
    });
  }
}
