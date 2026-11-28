const PRODUCTION_HOST = 'phongkham.315healthcare.com';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// These non-GET operations were observed during the existing Staging login,
// navigation, report query, and Excel export smoke flows. Each entry is exact
// so an unknown mutating request fails safe instead of matching a broad pattern.
const PRODUCTION_READ_ONLY_ALLOWLIST = new Map([
  ['POST /api/Auth/login', 'creates an authentication session, not business data'],
  ['POST /api/Auth/refresh-token', 'refreshes an authentication session'],
  ['POST /api/Auth/refreshToken', 'refreshes an authentication session'],
  ['POST /api/LogLichSu/AddLogLichSu', 'writes an audit/navigation log only'],
  ['POST /api/NguoiDung/CanhBaoMoCa', 'queries the shift-opening warning state'],
  ['PUT /api/PhanQuyenHeThong/CheckPhanQuyenNguoiDung', 'checks user permissions without changing them']
]);

// The Production frontend currently calls this unimplemented operation after
// authentication. Stub it locally so login can finish without sending a
// potentially mutating request to Production.
const PRODUCTION_READ_ONLY_STUBS = new Map([
  ['PUT /api/DiemThuong/UpdateDiemNamTruoc', {
    status: 200,
    contentType: 'application/json',
    body: '{}'
  }]
]);

class ProductionReadOnlyGuardError extends Error {
  constructor(method, pathname) {
    super(`Production read-only guard blocked request: ${method} ${pathname}`);
    this.name = 'ProductionReadOnlyGuardError';
  }
}

function normalizePathname(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return '/invalid-url';
  }
}

function isProductionUrl(url) {
  try {
    return new URL(url).hostname.toLowerCase() === PRODUCTION_HOST;
  } catch {
    return false;
  }
}

function classifyProductionRequest(method, requestUrl, targetBaseUrl) {
  const normalizedMethod = String(method || '').toUpperCase();
  const pathname = normalizePathname(requestUrl);

  if (!isProductionUrl(targetBaseUrl)) {
    return { action: 'allow', reason: 'non-production target', method: normalizedMethod, pathname };
  }
  if (SAFE_METHODS.has(normalizedMethod)) {
    return { action: 'allow', reason: 'safe HTTP method', method: normalizedMethod, pathname };
  }

  if (!isProductionUrl(requestUrl)) {
    return { action: 'block', reason: 'cross-origin mutating request', method: normalizedMethod, pathname };
  }

  if (PRODUCTION_READ_ONLY_STUBS.has(`${normalizedMethod} ${pathname}`)) {
    return { action: 'stub', reason: 'unimplemented operation stubbed without Production traffic', method: normalizedMethod, pathname };
  }

  const allowReason = PRODUCTION_READ_ONLY_ALLOWLIST.get(`${normalizedMethod} ${pathname}`);
  if (allowReason) {
    return { action: 'allow', reason: allowReason, method: normalizedMethod, pathname };
  }

  return { action: 'block', reason: 'unknown potentially mutating request', method: normalizedMethod, pathname };
}

async function installProductionReadOnlyGuard(context, targetBaseUrl) {
  const blocked = [];
  if (!isProductionUrl(targetBaseUrl)) {
    return {
      enabled: false,
      blocked,
      assertNoBlockedRequests() {}
    };
  }

  await context.route('**/*', async (route) => {
    const request = route.request();
    const decision = classifyProductionRequest(request.method(), request.url(), targetBaseUrl);
    if (decision.action === 'allow') {
      await route.continue();
      return;
    }
    if (decision.action === 'stub') {
      await route.fulfill(PRODUCTION_READ_ONLY_STUBS.get(`${decision.method} ${decision.pathname}`));
      return;
    }

    blocked.push(new ProductionReadOnlyGuardError(decision.method, decision.pathname));
    await route.abort('blockedbyclient');
  });

  return {
    enabled: true,
    blocked,
    assertNoBlockedRequests() {
      if (blocked.length > 0) {
        throw blocked[0];
      }
    }
  };
}

function isProductionReadOnlyGuardError(error) {
  return error instanceof ProductionReadOnlyGuardError;
}

module.exports = {
  PRODUCTION_HOST,
  PRODUCTION_READ_ONLY_ALLOWLIST,
  PRODUCTION_READ_ONLY_STUBS,
  ProductionReadOnlyGuardError,
  classifyProductionRequest,
  installProductionReadOnlyGuard,
  isProductionReadOnlyGuardError,
  isProductionUrl
};
