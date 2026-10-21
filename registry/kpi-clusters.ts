export const KPI_CLUSTER_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'P', 'Q'] as const;
export type KpiClusterId = typeof KPI_CLUSTER_IDS[number];

export interface KpiClusterDefinition {
  id: KpiClusterId;
  managerName: string;
  permissionCode: `QHT${number}`;
  expectedClinicCount: number;
  clinics: readonly string[];
  accountReference?: string;
}

const cluster = (definition: KpiClusterDefinition): KpiClusterDefinition => Object.freeze({ ...definition, clinics: Object.freeze([...definition.clinics]) });

export const KPI_CLUSTERS: readonly KpiClusterDefinition[] = Object.freeze([
  cluster({ id: 'A', managerName: 'Hạnh Dung', permissionCode: 'QHT1013', expectedClinicCount: 9, accountReference: 'lt-nnhdung', clinics: [
    'Nhi 10 Lý Thường Kiệt', 'Nhi 173 Đặng Thúc Vịnh', 'Nhi 2/83A Lê Thị Hà', 'Nhi 28 Lê Văn Khương', 'Nhi 315 Dương Công Khi Hóc Môn', 'Nhi 550 Lê Trọng Tấn', 'Nhi 759 Nguyễn Ảnh Thủ', 'Sản 105 Lê Văn Khương', 'Sản 34A Lê Thị Hà'
  ] }),
  cluster({ id: 'B', managerName: 'Thanh Huyền', permissionCode: 'QHT1014', expectedClinicCount: 11, accountReference: 'lt-dtthuyen', clinics: [
    'Nhi 01 Tăng Nhơn Phú', 'Nhi 1247/1 Tỉnh Lộ 43', 'Nhi 180 Lã Xuân Oai', 'Nhi 603 Tô Ngọc Vân', 'Nhi 62 đường TL 27 Quận 12', 'Nhi 87 Lê Văn Việt', 'Nhi 896 Hà Huy Giáp', 'Sản 109 Hiệp Bình', 'Sản 175 Lê Văn Việt', 'Sản 680 Hà Huy Giáp', 'Sản full 106B Man Thiện'
  ] }),
  cluster({ id: 'C', managerName: 'Mỹ Lan', permissionCode: 'QHT1015', expectedClinicCount: 9, clinics: [
    'Nhi 143 Phan Đăng Lưu', 'Nhi 169 Đồng Đen', 'Nhi 234 Đinh Tiên Hoàng', 'Nhi 463 Hồ Học Lãm', 'Sản 167 Bình Phú', 'Sản 299 Nguyễn Oanh', 'Sản 300 Tân Sơn Nhì (Full)', 'Sản 372 Hồ Học Lãm', 'Sản Phan Đăng Lưu (Full)'
  ] }),
  cluster({ id: 'D', managerName: 'Thanh Loan', permissionCode: 'QHT1016', expectedClinicCount: 11, clinics: [
    'Nhi 187 Hậu Giang', 'Nhi 277 Minh Phụng', 'Nhi 308 Nguyễn Tri Phương', 'Nhi 357- 355/2-357E Tân Hoà Đông, Phường Bình Trị Đông (Bình Tân)', 'Nhi 394 Tân Sơn Nhì', 'Nhi 626 Lạc Long Quân', 'Nhi 638A Đinh Đức Thiện', 'Nhi 98 Nguyễn Sơn', 'Nhi Nguyễn Hữu Trí', 'Sản 17 Âu Cơ', 'Sản Full Đinh Đức Thiện'
  ] }),
  cluster({ id: 'E', managerName: 'Ngọc Hà', permissionCode: 'QHT1017', expectedClinicCount: 2, clinics: ['Nhi 179 Lê Văn Sỹ', 'Sản 292 Hoàng Văn Thụ'] }),
  cluster({ id: 'F', managerName: 'Khánh Như', permissionCode: 'QHT1018', expectedClinicCount: 11, clinics: [
    'Nhi 147 Nguyễn Xí', 'Nhi 179 Hiệp Bình', 'Nhi 199 Thống Nhất', 'Nhi 215 Nơ Trang Long', 'Nhi 246 Bạch Đằng', 'Nhi 294 Huỳnh Tấn Phát - Q7', 'Nhi 329 Hoàng Diệu', 'Nhi 566 Lê Quang Định', 'Nhi 902 Lê Văn Lương', 'Nhi 91 Trần Não', 'Sản 327 Hoàng Diệu'
  ] }),
  cluster({ id: 'G', managerName: 'Sú Loan', permissionCode: 'QHT1019', expectedClinicCount: 10, clinics: [
    'Nhi 106 Nguyễn Thị Thập', 'Nhi 1283 Tỉnh Lộ 10', 'Nhi 14-16 Tên Lửa', 'Nhi 482 Lê Văn Quới', 'Sản 10-12 Tên Lửa', 'Sản 129 Nguyễn Thị Thập', 'Sản 277 Lê Văn Quới', 'Sản 472 Trần Hưng Đạo', 'Sản full 313 Nguyễn Xí', 'Sản full 928 Tân Kỳ Tân Quý'
  ] }),
  cluster({ id: 'H', managerName: 'Thu Thảo', permissionCode: 'QHT1020', expectedClinicCount: 12, clinics: [
    'Nhi 179-181 Phan Huy Ích', 'Nhi 26 Phan Văn Hớn', 'Nhi 289 Nguyễn Oanh', 'Nhi 301 Dương Thị Mười', 'Nhi 38 Phan Văn Hùm', 'Nhi 485 Nguyễn Thị Tú', 'Sản 26/2 Phan Văn Hớn', 'Sản 41 Nguyễn Thái Sơn', 'Sản 427 Nguyễn Văn Quá (Full)', 'Sản 459 Nguyễn Thị Tú', 'Sản 483 Lê Trọng Tấn', 'Sản 917 Quang Trung'
  ] }),
  cluster({ id: 'I', managerName: 'Thu Hà', permissionCode: 'QHT1021', expectedClinicCount: 11, clinics: [
    'Nhi 1032 Kha Vạn Cân', 'Nhi 181 Nguyễn Duy Trinh', 'Nhi 2213C Huỳnh Tấn Phát, Nhà Bè', 'Nhi 37 Huỳnh Tấn Phát - Nhà Bè', 'Nhi 634 Nguyễn Thị Định', 'Sản 137-139 Lương Định Của', 'Sản 184 Đỗ Xuân Hợp', 'Sản 428 Nguyễn Thị Định', 'Sản 699 Nguyễn Duy Trinh', 'Sản 941 Kha Vạn Cân (Full)', 'Sản full 557 Kha Vạn Cân'
  ] }),
  cluster({ id: 'J', managerName: 'Trúc Nhi', permissionCode: 'QHT1022', expectedClinicCount: 11, clinics: [
    'Nhi 180 Hải Thượng Lãn Ông', 'Nhi 374 Tỉnh Lộ 8', 'Nhi 558 Phạm Thế Hiển', 'Nhi 898 Quốc Lộ 22', 'Nhi A29 Quốc Lộ 50', 'Nhi C10 Phạm Hùng', 'Sản 384 Tỉnh Lộ 8', 'Sản 595 CMT8 - Tây Ninh', 'Sản 71 Lý Thường Kiệt (Full)', 'Sản A12 Quốc Lộ 50', 'Sản C8 Phạm Hùng'
  ] }),
  cluster({ id: 'K', managerName: 'Ngọc Viên', permissionCode: 'QHT1023', expectedClinicCount: 12, clinics: [
    'Nhi 118-120 Nguyễn Tất Thành, Bà Rịa, TPHCM', 'Nhi 118D Phùng Hưng, An Phước, Đồng Nai', 'Nhi 14 Lý Thường Kiệt - Bình Dương', 'Nhi 24 đường 3/2 Trảng Bom Đồng Nai', 'Nhi 3 Quốc Lộ 1K Bình Dương', 'Nhi 376 Đại Lộ Bình Dương', 'Nhi 464 Nguyễn An Ninh - Bình Dương', 'Nhi C32 CMT8 - Bình Dương', 'Nhi Quốc Lộ 14 Bình Phước', 'Sản 174 Nguyễn Trãi - Bình Dương (Full)', 'Sản full 175A đường Lê Hồng Phong, Khu phố 5, phường Phú Lợi (Bình Dương)', 'Sản full D19/26 đường N9, phường Thuận Giao (Bình Dương)'
  ] }),
  cluster({ id: 'L', managerName: 'Huỳnh Như', permissionCode: 'QHT1024', expectedClinicCount: 9, clinics: [
    'Nhi 10A Ấp Bắc Tiền Giang', 'Nhi 17-19 Trần Huỳnh Bạc Liêu', 'Nhi 20 Trần Hưng Đạo Cà Mau', 'Nhi 86 Cao Văn Lầu Bạc Liêu', 'Nhi 97-99 Phạm Thái Bường Vĩnh Long', 'Nhi QL62 Long An', 'Nhi số 64/6M Trần Phú Vĩnh Long', 'Sản 17-19 Trần Huỳnh Bạc Liêu', 'Sản QL1 Long An'
  ] }),
  cluster({ id: 'M', managerName: 'Kiều Chi', permissionCode: 'QHT1025', expectedClinicCount: 5, clinics: [
    'Nhi 181 Nguyễn Trung Trực An Giang', 'Nhi 1994 Trần Hưng Đạo An Giang', 'Nhi 40 Nguyễn Đáng Trà Vinh', 'Nhi 52 Trần Hưng Đạo Sa Đéc Đồng Tháp', 'Nhi 6/10 Lê Triệu Kiết An Giang'
  ] }),
  cluster({ id: 'N', managerName: 'Thiên Ân', permissionCode: 'QHT1026', expectedClinicCount: 7, clinics: [
    'Nhi 02 Nguyễn Thái Học Hậu Giang', 'Nhi 1263 Tôn Đức Thắng Ô Môn Cần Thơ', 'Nhi 162 Trần Hưng Đạo Cần Thơ', 'Nhi 30/04 Cần Thơ', 'Nhi 403A QL91 Thốt Nốt Cần Thơ', 'Nhi 48/01 Lê Hồng Phong Cần Thơ', 'Nhi 57 Nguyễn Văn Thêm Cần Thơ'
  ] }),
  cluster({ id: 'P', managerName: 'Mai Anh', permissionCode: 'QHT1027', expectedClinicCount: 8, clinics: [
    'Nhi 15 Hoàng Diệu Đà Lạt', 'Nhi 168 Bà Triệu, Huế', 'Nhi 241 Trần Nhân Tông, Quảng Nam', 'Nhi 40 Núi Thành, Đà Nẵng', 'Nhi 76 Âu Cơ, Đà Nẵng', 'Sản 168 Bà Triệu, Huế', 'Sản 204 Nguyễn Công Trứ, Hà Tĩnh', 'Sản 561 Điện Biên Phủ, Đà Nẵng'
  ] }),
  cluster({ id: 'Q', managerName: 'Minh Huyền', permissionCode: 'QHT1028', expectedClinicCount: 5, clinics: [
    'Nhi 349 Nguyễn Văn Cừ - Hà Nội', 'Nhi 76 Lê Lợi, Quảng Ngãi', 'Sản 112 Nguyễn Thái Học, Bình Định', 'Sản 282 Nguyễn Văn Cừ - Nghệ An', 'Sản 41 Lê Lợi, Quảng Ngãi'
  ] })
]);

export function validateKpiClusterCatalog(): void {
  const ids = new Set<string>(); const codes = new Set<string>();
  for (const item of KPI_CLUSTERS) {
    if (!(KPI_CLUSTER_IDS as readonly string[]).includes(item.id) || ids.has(item.id)) throw new Error(`Invalid or duplicate KPI cluster ID: ${item.id}`);
    if (codes.has(item.permissionCode)) throw new Error(`Duplicate KPI cluster permission code: ${item.permissionCode}`);
    if (!item.managerName.trim()) throw new Error(`Cluster ${item.id} requires a manager display name.`);
    if (item.clinics.length !== item.expectedClinicCount || item.clinics.some(name => !name.trim())) throw new Error(`Cluster ${item.id} clinic catalog is invalid.`);
    ids.add(item.id); codes.add(item.permissionCode);
  }
  if (ids.size !== KPI_CLUSTER_IDS.length || ids.has('O')) throw new Error('KPI cluster catalog does not match the approved IDs.');
  KPI_CLUSTER_IDS.forEach((id, index) => {
    const expected = `QHT${1013 + index}`; const item = KPI_CLUSTERS.find(candidate => candidate.id === id);
    if (item?.permissionCode !== expected) throw new Error(`Cluster ${id} must map to ${expected}.`);
  });
}

export function getCluster(id: string): KpiClusterDefinition {
  const found = KPI_CLUSTERS.find(item => item.id === id);
  if (!found) throw new Error(`Unknown KPI cluster: ${id}`);
  return found;
}

validateKpiClusterCatalog();
