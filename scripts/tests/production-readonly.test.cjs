const assert = require('node:assert/strict');
const test = require('node:test');
const {
  classifyProductionRequest,
  installProductionReadOnlyGuard,
  isProductionUrl
} = require('../../tests/ui_smoke/med315/shared/production-readonly');

const production = 'https://phongkham.315healthcare.com';
const staging = 'https://phongkham-stag.315healthcare.com';
const qa = 'https://devmeta.315healthcare.com';

test('detects only the exact Production hostname', () => {
  assert.equal(isProductionUrl(production), true);
  assert.equal(isProductionUrl(`${production}/`), true);
  assert.equal(isProductionUrl(`${production}:443`), true);
  assert.equal(isProductionUrl(staging), false);
  assert.equal(isProductionUrl(qa), false);
  assert.equal(isProductionUrl('https://phongkham.315healthcare.com.evil.example'), false);
  assert.equal(isProductionUrl('https://evil-phongkham.315healthcare.com'), false);
});

test('allows safe methods and reviewed authentication/read-only operations', () => {
  assert.equal(classifyProductionRequest('GET', `${production}/api/CongTy`, production).action, 'allow');
  assert.equal(classifyProductionRequest('HEAD', `${production}/api/CongTy`, production).action, 'allow');
  assert.equal(classifyProductionRequest('OPTIONS', `${production}/api/CongTy`, production).action, 'allow');
  assert.equal(classifyProductionRequest('POST', `${production}/api/Auth/login`, production).action, 'allow');
  assert.equal(classifyProductionRequest('POST', `${production}/api/NguoiDung/CanhBaoMoCa`, production).action, 'allow');
  assert.equal(
    classifyProductionRequest('PUT', `${production}/api/PhanQuyenHeThong/CheckPhanQuyenNguoiDung`, production).action,
    'allow'
  );
});

test('matches allowlist entries by exact hostname, method, and pathname', () => {
  assert.equal(
    classifyProductionRequest('POST', `${production}/api/Auth/login?returnUrl=%2F`, production).action,
    'allow'
  );
  assert.equal(classifyProductionRequest('PUT', `${production}/api/Auth/login`, production).action, 'block');
  assert.equal(classifyProductionRequest('POST', `${production}/api/Auth/login/extra`, production).action, 'block');
  assert.equal(classifyProductionRequest('POST', `${production}/api/Auth/login-copy`, production).action, 'block');
  assert.equal(
    classifyProductionRequest('POST', 'https://phongkham.315healthcare.com.evil.example/api/Auth/login', production).action,
    'block'
  );
});

test('blocks known and unknown potentially mutating Production requests', () => {
  assert.equal(
    classifyProductionRequest('PUT', `${production}/api/DiemThuong/UpdateDiemNamTruoc`, production).action,
    'stub'
  );
  assert.equal(classifyProductionRequest('POST', `${production}/api/BenhNhan/Create`, production).action, 'block');
  assert.equal(classifyProductionRequest('PUT', `${production}/api/BenhNhan/1`, production).action, 'block');
  assert.equal(classifyProductionRequest('PATCH', `${production}/api/BenhNhan/1`, production).action, 'block');
  assert.equal(classifyProductionRequest('DELETE', `${production}/api/BenhNhan/1`, production).action, 'block');
  assert.equal(classifyProductionRequest('POST', `${production}/api/UnknownAction`, production).action, 'block');
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(classifyProductionRequest(method, 'https://external.example/api/UnknownAction', production).action, 'block');
  }
});

test('stubs the exact unimplemented points update without Production traffic', async () => {
  let routeHandler;
  let continued = false;
  let fulfilled;
  const context = {
    async route(_pattern, handler) {
      routeHandler = handler;
    }
  };
  const guard = await installProductionReadOnlyGuard(context, production);
  const route = {
    request() {
      return {
        method: () => 'PUT',
        url: () => `${production}/api/DiemThuong/UpdateDiemNamTruoc`
      };
    },
    async continue() {
      continued = true;
    },
    async fulfill(response) {
      fulfilled = response;
    }
  };

  await routeHandler(route);
  assert.equal(continued, false);
  assert.deepEqual(fulfilled, { status: 200, contentType: 'application/json', body: '{}' });
  assert.doesNotThrow(() => guard.assertNoBlockedRequests());
});

test('does not change QA or Staging request behavior', () => {
  assert.equal(classifyProductionRequest('DELETE', `${staging}/api/BenhNhan/1`, staging).action, 'allow');
  assert.equal(classifyProductionRequest('PATCH', `${qa}/api/BenhNhan/1`, qa).action, 'allow');
});

test('aborts a blocked request and reports only method and pathname', async () => {
  let routeHandler;
  let continued = false;
  let aborted = false;
  const context = {
    async route(_pattern, handler) {
      routeHandler = handler;
    }
  };
  const guard = await installProductionReadOnlyGuard(context, production);
  const route = {
    request() {
      return {
        method: () => 'POST',
        url: () => `${production}/api/BenhNhan/Create?token=must-not-appear`
      };
    },
    async continue() {
      continued = true;
    },
    async abort() {
      aborted = true;
    }
  };

  await routeHandler(route);
  assert.equal(aborted, true);
  assert.equal(continued, false);
  assert.throws(
    () => guard.assertNoBlockedRequests(),
    (error) => {
      assert.match(error.message, /Production read-only guard blocked request/);
      assert.match(error.message, /POST \/api\/BenhNhan\/Create/);
      assert.doesNotMatch(error.message, /token|must-not-appear/);
      return true;
    }
  );
});
