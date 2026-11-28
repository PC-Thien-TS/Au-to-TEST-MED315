import { RunnerApiError } from './validation.ts';

interface SameOriginRequest {
  headers: Pick<Headers, 'get'>;
  nextUrl: { origin: string; hostname: string };
}

export function assertLocalSameOrigin(request: SameOriginRequest): void {
  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
  if (!localHosts.has(request.nextUrl.hostname.toLowerCase())) {
    throw new RunnerApiError(403, 'LOCAL_ONLY', 'Run execution is limited to the local machine.');
  }
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site' || (origin && origin !== request.nextUrl.origin)) {
    throw new RunnerApiError(403, 'CROSS_ORIGIN_REJECTED', 'Cross-origin run execution is not allowed.');
  }
}

interface LocalMutationRequest extends SameOriginRequest {
  nextUrl: SameOriginRequest['nextUrl'] & { host: string };
}

export function assertLocalMutationRequest(request: LocalMutationRequest, intent: string): void {
  const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
  if (!localHosts.has(request.nextUrl.hostname.toLowerCase())) {
    throw new RunnerApiError(403, 'LOCAL_ONLY', 'Run execution is limited to the local machine.');
  }
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  const fetchSite = request.headers.get('sec-fetch-site');
  const hostName = host?.startsWith('[') ? host.slice(1).split(']')[0] : host?.split(':')[0];
  const expectedOrigin = host ? `${new URL(request.nextUrl.origin).protocol}//${host}` : null;
  if (!hostName || !localHosts.has(hostName.toLowerCase()) || origin !== expectedOrigin ||
      (fetchSite && fetchSite !== 'same-origin') ||
      request.headers.get('x-med315-control-intent') !== intent ||
      !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new RunnerApiError(403, 'MUTATION_ORIGIN_REJECTED', 'Local same-origin JSON request required.');
  }
}
