import { APIRequestContext, expect } from '@playwright/test';

type JsonRecord = Record<string, any>;
export type Med315ApiHeaders = Record<string, string>;

const MUTATION_HOSTS = new Set(['devmeta.315healthcare.com', 'phongkham-stag.315healthcare.com']);

function records(payload: unknown): JsonRecord[] {
  if (Array.isArray(payload)) return payload as JsonRecord[];
  if (!payload || typeof payload !== 'object') return [];
  const value = payload as JsonRecord;
  for (const key of ['data', 'result', 'items', 'danhSach']) {
    if (Array.isArray(value[key])) return value[key];
    if (value[key] && typeof value[key] === 'object') {
      const nested = records(value[key]);
      if (nested.length) return nested;
    }
  }
  return [value];
}

async function json(response: Awaited<ReturnType<APIRequestContext['get']>>, label: string): Promise<unknown> {
  expect(response.ok(), `${label} should succeed (${response.status()})`).toBeTruthy();
  return response.json();
}

export function assertPregnancyMutationAllowed(baseUrl: string): void {
  let hostname = '';
  try { hostname = new URL(baseUrl).hostname.toLowerCase(); } catch { /* fail closed below */ }
  if (!MUTATION_HOSTS.has(hostname)) {
    throw new Error(`Pregnancy mutation is blocked outside QA/STAGING: ${hostname || 'invalid-host'}`);
  }
}

export async function resolvePregnancyFixture(request: APIRequestContext, patientCode: string, headers: Med315ApiHeaders) {
  const patientPayload = await json(
    await request.get(`/api/BenhNhanTTC/BenhNhan/${encodeURIComponent(patientCode)}`, { headers }),
    'Pregnancy fixture lookup'
  );
  const patient = records(patientPayload).find((item) => item.idbn != null);
  expect(patient?.idbn, 'Fixture lookup must return a dynamic idbn').toBeTruthy();

  const encountersPayload = await json(
    await request.get(`/api/BenhNhanTTC/GetByIDBN?id=${encodeURIComponent(String(patient.idbn))}`, { headers }),
    'Pregnancy encounter lookup'
  );
  const encounters = records(encountersPayload).filter((item) => item.idbnttc != null);
  expect(encounters.length, 'Fixture must have at least one pregnancy encounter').toBeGreaterThan(0);
  const encounter = encounters.at(-1) as JsonRecord;
  return { idbn: patient.idbn, idbnttc: encounter.idbnttc, encounter };
}

export async function getGestationalAge(request: APIRequestContext, idbnttc: unknown, headers: Med315ApiHeaders): Promise<JsonRecord> {
  const payload = await json(
    await request.get(`/api/BenhNhanSan/GetBenhNhanSanByIDBNTTC?idbnttc=${encodeURIComponent(String(idbnttc))}`, { headers }),
    'Gestational-age read'
  );
  return records(payload)[0] || {};
}

export async function updateGestationalAge(
  request: APIRequestContext,
  baseUrl: string,
  current: JsonRecord,
  changes: Pick<JsonRecord, 'dusanh' | 'tuoithai'>,
  headers: Med315ApiHeaders
): Promise<void> {
  assertPregnancyMutationAllowed(baseUrl);
  expect(current.idbnttc, 'Gestational-age update requires current idbnttc').toBeTruthy();
  const response = await request.put('/api/BenhNhanSan/UpdateBenhNhanSanByIDBNTTC', {
    data: { ...current, ...changes }, headers
  });
  expect(response.ok(), `Gestational-age update should succeed (${response.status()})`).toBeTruthy();
}

export async function getPregnancyEpisodes(request: APIRequestContext, idbn: unknown, headers: Med315ApiHeaders): Promise<JsonRecord[]> {
  return records(await json(
    await request.get(`/api/GoiXetNghiemThai/${encodeURIComponent(String(idbn))}`, { headers }),
    'Pregnancy episode list'
  ));
}

export function latestActiveEpisode(episodes: JsonRecord[]): JsonRecord | undefined {
  const active = episodes.filter((episode) => {
    const label = String(episode.tentrangthai ?? episode.tenTrangThai ?? '').toLocaleLowerCase('vi');
    return label.includes('đang theo dõi') || label.includes('dang theo doi') || episode.trangthai === 1;
  });
  return active.sort((left, right) => {
    const leftTime = Date.parse(String(left.ngaytao ?? left.ngayTao ?? left.createdAt ?? '')) || 0;
    const rightTime = Date.parse(String(right.ngaytao ?? right.ngayTao ?? right.createdAt ?? '')) || 0;
    if (leftTime !== rightTime) return leftTime - rightTime;
    return Number(left.idgxnt ?? 0) - Number(right.idgxnt ?? 0);
  }).at(-1);
}

export async function createPregnancyEpisode(
  request: APIRequestContext,
  baseUrl: string,
  applicationPayload: JsonRecord,
  headers: Med315ApiHeaders
): Promise<JsonRecord> {
  assertPregnancyMutationAllowed(baseUrl);
  const payload = await json(await request.post('/api/GoiXetNghiemThai', { data: applicationPayload, headers }), 'Pregnancy episode create');
  const episode = records(payload)[0] || {};
  expect(episode.idgxnt, 'Created episode must return dynamic idgxnt').toBeTruthy();
  return episode;
}

export async function getChecklistItems(
  request: APIRequestContext,
  idgxnt: unknown,
  idbnttc: unknown,
  headers: Med315ApiHeaders
): Promise<JsonRecord[]> {
  return records(await json(
    await request.get(`/api/CheckListDotThai/${encodeURIComponent(String(idgxnt))}?idBnTtc=${encodeURIComponent(String(idbnttc))}`, { headers }),
    'Pregnancy checklist read'
  ));
}

export function findGestationalBlock(blocks: JsonRecord[], expectedName: string): JsonRecord | undefined {
  const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const expected = normalize(expectedName);
  return blocks.find((block) => normalize(block.tendotkhamthai ?? block.tenDotKhamThai ?? block.tennhom) === expected);
}

export async function markChecklistItemCompleted(
  request: APIRequestContext,
  baseUrl: string,
  item: JsonRecord,
  headers: Med315ApiHeaders
): Promise<void> {
  assertPregnancyMutationAllowed(baseUrl);
  for (const field of ['idgxnt', 'idcheckdt', 'iddkt', 'nguoisua', 'tennguoisua']) {
    expect(item[field], `Checklist item requires current ${field}; unsafe minimal payload is refused`).toBeTruthy();
  }
  const now = new Date().toISOString();
  const payload = {
    idcheckdt: item.idcheckdt,
    idgxnt: item.idgxnt,
    iddkt: item.iddkt,
    trangthai: 1,
    checkkhongthuchien: 0,
    ngaysua: now,
    nguoisua: item.nguoisua,
    tennguoisua: item.tennguoisua,
    checktuvan: item.checktuvan,
    noidung: item.noidung ?? item.noiDung ?? '',
    noiDung: item.noidung ?? item.noiDung ?? '',
    ghiChu: item.noidung ?? item.noiDung ?? '',
    history: {
      idgxnt: item.idgxnt,
      iddkt: item.iddkt,
      idcheckdt: item.idcheckdt,
      trangthaicu: item.trangthai ?? 0,
      trangthaimoi: 1,
      ngaysua: now,
      nguoisua: item.nguoisua,
      tennguoisua: item.tennguoisua
    }
  };
  const query = item.machidinh ? `?maChiDinh=${encodeURIComponent(String(item.machidinh))}` : '';
  const response = await request.put(`/api/CheckListDotThai${query}`, { data: payload, headers });
  expect(response.ok(), `Checklist update should succeed (${response.status()})`).toBeTruthy();
}

export async function getDoctorRecommendations(request: APIRequestContext, idbnttc: unknown, headers: Med315ApiHeaders): Promise<JsonRecord[]> {
  const groups = records(await json(
    await request.get(`/api/DanhSachKhuyenNghiKham/GetDanhSachKhuyenNghiSauKham/${encodeURIComponent(String(idbnttc))}`, { headers }),
    'Doctor recommendation read'
  ));
  return groups.flatMap((group) => records(group.danhSachKhuyenNghiSauKhams ?? group.danhSachKhuyenNghiSauKham ?? []));
}
