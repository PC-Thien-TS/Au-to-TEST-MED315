import { test } from '@playwright/test';
import { loginMed315 } from '../shared/auth';
import { openScreen } from '../shared/helpers';
import { otherScreens } from '../shared/smoke-data';

const screenMenus: Record<string, string> = {
  'Công ty': 'Khám đoàn',
  'Khách khám đoàn': 'Khám đoàn',
  'Chi tiết liên hệ': 'CRM',
  'Bệnh nhân': 'CRM',
  'Gói khám': 'CRM',
  'Gói khám khách hàng': 'CRM',
  'Công cụ': 'Tiện ích',
  'Cập nhật Tồn': 'Tiện ích',
  Download: 'Tiện ích',
  'Màn hình gọi bệnh': 'Tiện ích',
  'Hướng dẫn': 'Trợ giúp',
  'Ca làm việc': 'Tài chính',
  'Theo dõi sản phụ': 'Tài chính',
  'Xếp lịch theo NV': 'Tài chính',
  'Xếp lịch theo ca': 'Tài chính',
  'Tạo sự cố': 'Báo sự cố'
};

test.describe('MED315 Other smoke', () => {
  for (const screen of otherScreens) {
    test(`opens ${screen}`, async ({ page }) => {
      await loginMed315(page);
      await openScreen(page, screenMenus[screen], screen);
    });
  }
});
