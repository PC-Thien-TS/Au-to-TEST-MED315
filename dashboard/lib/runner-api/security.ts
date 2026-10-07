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
