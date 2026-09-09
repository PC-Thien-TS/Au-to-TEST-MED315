// Tabs are reached through their owning page, not directly from the sidebar.
// Paths are based on the recorded MED315 workflow and verified by smoke tests.
type ScreenRoute = { menu: string; page: string; tabs?: string[]; childLinks?: string[] };

const tabPages: Record<string, Record<string, string[]>> = {
  'Tiếp nhận': {
    'Thu ngân': ['Phiếu thu', 'CSKH sau khám', 'Đề nghị thẻ', 'Inbound Hotline'],
  },
  'Thu mua - Kho': {
    'Nhập kho': ['Phiếu nhập', 'Phiếu nhập hệ thống', 'Nhập kho VPP', 'Hàng VPP đã nhập', 'Phiếu in'],
    'Chuyển kho': ['Phiếu chuyển', 'Phiếu tạo', 'Phiếu chờ duyệt', 'Phiếu từ chối', 'Phiếu đã rời', 'Phiếu chờ xác nhận', 'Phiếu đã nhận'],
    'Tồn kho bán': ['Tồn ngày'],
  },
  'Nhà thuốc': { 'Bán toa': ['Phiếu thu', 'Hàng hoá'] },
  'Tiêm chủng': { 'Cảnh báo': ['Mũi tiêm', 'Khoảng cách'] },
  'Báo cáo': {
    'Doanh thu': ['Chi tiết', 'Chi tiết tháng', 'Chi tiết tài chính'],
    'Lợi nhuận': ['Thuốc', 'Vaccine'],
    'Lượt khám': ['Theo dõi ca khám', 'Loại khám'],
    'Báo cáo dịch vụ': ['Nhóm dịch vụ', 'Chi tiết dịch vụ'],
  },
};

const menuOverrides: Record<string, Record<string, string>> = {
  'Cận lâm sàng': { 'Thủ thuật': 'Lâm Sàng' },
  'Báo cáo': { 'Ca khám BS': 'Báo cáo Chuyên môn', 'Cảnh báo thuốc': 'Báo cáo Chuyên môn' },
  'SMS': { 'Báo cáo Zns': 'ZNS ( zalo )', 'Gửi ZNS': 'ZNS ( zalo )', 'Tin mẫu zalo': 'ZNS ( zalo )' },
  'Tài chính': { 'Xếp lịch theo NV': 'Ca làm việc', 'Xếp lịch theo ca': 'Ca làm việc' },
};

export function getScreenRoute(menu: string, screen: string): ScreenRoute {
  if (menu === 'Tài chính' && screen === 'Ca làm việc') {
    return { menu: 'Ca làm việc', page: screen, childLinks: ['Xếp lịch theo NV', 'Xếp lịch theo ca'] };
  }
  for (const [parent, tabs] of Object.entries(tabPages[menu] || {})) {
    if (tabs.includes(screen)) {
      const path = menu === 'Thu mua - Kho' && parent === 'Chuyển kho' && screen !== 'Phiếu chuyển'
        ? ['Phiếu chuyển', screen]
        : [screen];
      return { menu, page: parent, tabs: path };
    }
  }
  return { menu: menuOverrides[menu]?.[screen] || menu, page: screen };
}
