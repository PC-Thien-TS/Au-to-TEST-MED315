# MED315 Reception FULL_E2E — hợp đồng read-only QA

Trạng thái: **BLOCKED**. Chưa click xác nhận thanh toán. PAYMENT_PREVIEW đã PASS theo kết quả người dùng cung cấp; phép thăm dò `reception-readonly-contract.spec.ts` PASS trên `devmeta.315healthcare.com` và chỉ ghi API path, query key, HTTP status, tên cột và response key. Theo quyết định mới, FULL_E2E có thể `VERIFIED` bằng tab Phiếu thu trên HIS; không bắt buộc gọi từng GET bệnh nhân/lượt khám/phiếu thu.

## Nguồn bằng chứng

- Frontend QA đã build, tải bằng GET: `artifacts/reception-contract/index.js`, `Cashier.js`, `PhieuThu.js`. Đây là source frontend minified; không phải source backend hay bằng chứng một giao dịch đã chạy.
- Runtime read-only: attachment `qa-readonly-contract.json` trong `artifacts/test-results/ui-smoke/playwright-report.json`. Không chứa request body, query value hoặc dữ liệu bệnh nhân.
- Test hiện tại: `tests/ui_smoke/med315/reception/reception-create-patient-success.spec.ts` có `retries: 0`; FULL_E2E bị chặn trước submit. PAYMENT_PREVIEW không click nút xác nhận.

## Hợp đồng tạo bản ghi suy ra từ frontend bundle

| Thứ tự frontend | Hàm | Endpoint ứng viên | Request/response thấy trong bundle | Mức bằng chứng |
| --- | --- | --- | --- | --- |
| 1 | `postNewBN` khi chưa có `idbn` | `POST /api/BenhNhan` | Form bệnh nhân; action trả `idbn`. Nếu có `idbn`, frontend dùng `PUT /api/BenhNhan`. | Source frontend, chưa quan sát submit runtime |
| 2 | `postBNKham` | `POST /api/BenhNhanTTC` | Form lượt khám có `idbn`, `ngaykham`; `data.idbnttc` được dùng cho các bước sau. | Source frontend |
| 3 | `postBNDV` khi có dịch vụ khám | `POST /api/BenhNhanDichVu` | Mảng dịch vụ gồm `idbnttc`, mã/tên dịch vụ, giá, giảm giá, `tienthanhtoan`; response được map thành chi tiết dịch vụ. | Source frontend |
| 4 | `postBNPay` | `POST /api/BenhNhanThanhToan` | Payload thanh toán gồm `tienmat`, `pos`, `momo`, `vnpay`, `zalopay`, tổng tiền; frontend đọc `data.idbntt`, `data.idbnttc`, `data.tienThanhToan`. | Source frontend |
| 5 | `postDetailPay` | `POST /api/BenhNhanChiTietTT` | Chi tiết thanh toán liên kết `idbntt` và `idbnttchung`; frontend sau đó đọc thông tin thanh toán. | Source frontend |

Chuỗi trên nằm trong một saga frontend và không chứng minh backend thực hiện transaction nguyên tử. Nếu lỗi sau bước 1–4, có thể đã tồn tại bản ghi từng phần. Cần cơ chế tra cứu trạng thái theo run trước khi quyết định xử lý; không retry click xác nhận.

## Hợp đồng đọc lại

| Bản ghi | Endpoint từ bundle | Khóa đối soát dự kiến | Cần xác minh thêm |
| --- | --- | --- | --- |
| Bệnh nhân | `GET /api/BenhNhan/{idbn}`; `GET /api/BenhNhan/SearchBenhNhan` | `idbn`, `mabenhnhan`, định danh synthetic so sánh trong bộ nhớ | Response key, quyền truy cập và độ trễ sau ghi |
| Lượt tiếp nhận | `GET /api/BenhNhanTTC/GetByIDBNTTC?id={idbnttc}`; `GET /api/BenhNhanTTC/GetByIDBN?id={idbn}` | `idbnttc` liên kết `idbn`, chi nhánh, K.Phòng, ngày khám | Response key thật cho chi nhánh/K.Phòng/ngày khám |
| Dịch vụ | `GET /api/BenhNhanDichVu/GetBenhNhanDichVu/{idbnttc}` | Mã/tên dịch vụ, giá gốc, giảm giá, `tienthanhtoan` | Response schema runtime |
| Thanh toán | `GET /api/BenhNhanThanhToan/GetBenhNhanThanhToanByID/{id}` | `idbntt`, `tienmat` bằng số phải thu, các phương thức khác bằng 0 | Xác nhận `{id}` là `idbntt` hay ID khác |
| Phiếu thu | `GET /api/BenhNhanThongTinChung/GetThongTinPhieuThu?idbnttc={idbnttc}`; danh sách `GET /api/BenhNhanThongTinChung/GetDanhSachPhieuDaThuPage` | `maphieuthu`, `idbnttc`, `idbntt`, `mabenhnhan`, tổng tiền | Response schema của phiếu cụ thể; có thể lọc chính xác theo ID không |

Runtime QA xác nhận tab **Phiếu thu** có cột `Mã PT`, `Ngày thu`, `Chi nhánh`, `Tên BN`, `Mã BN`, `Tiền mặt`, `Tổng giảm`, `Thanh toán`. GET danh sách trả HTTP 200 với top-level `data`, `totalCount`, `pageNumber`, `pageSize`, `totalPages`, tổng các phương thức. Lần quan sát này `data` rỗng, nên row schema chưa được runtime xác minh. Query key ban đầu là `tuNgay`, `denNgay`, `idChiNhanhs`, `pageIndex`, `pageSize`; tìm kiếm qua ô `Tìm mã phiếu, tên bệnh nhân...` thêm key `keyword`. `reception-receipt-ui.ts` đã triển khai tìm theo tên synthetic duy nhất, kiểm tra ngày/chi nhánh, header động, số tiền và phân trang; trả `AMBIGUOUS` nếu có nhiều dòng khớp, `NOT_VERIFIED` nếu không có dòng khớp. Chưa chạy trên một phiếu mới được tạo.

## Điều kiện để FULL_E2E được bật

1. BE/DevOps xác nhận CASH trong luồng Thu ngân chỉ ghi nhận nội bộ và không gọi cổng tài chính thật; xác nhận QA không gửi SMS/ZNS/cuộc gọi tới người thật. Frontend có hàm SMS/ZNS và runtime gọi endpoint Omicall để đọc cấu hình người dùng; các dấu hiệu này không chứng minh thông báo đã tắt.
2. BE xác nhận endpoint và response schema của năm bước POST, tính nguyên tử hoặc cách phục hồi khi bản ghi từng phần, cùng idempotency/deduplication.
3. Khi đủ safety gate, dùng tab Phiếu thu để xác minh duy nhất dòng có tên synthetic chứa run ID, ngày thu sau submit, đúng chi nhánh, mã PT/mã BN có giá trị, CASH và cột Thanh toán bằng tổng phải thu, Tổng giảm khớp giảm giá đã quan sát. GET theo từng ID là phương án bổ sung khi điều tra, không bắt buộc cho PASS của bài này.
4. Sau khi có các bằng chứng trên, dùng helper PAYMENT_PREVIEW để chuẩn bị form, dịch vụ, tổng tiền, modal và CASH. Click nút xác nhận đúng một lần. Chỉ đặt `SUBMITTED` khi quan sát được request submit đã gửi; nếu click hoặc response timeout mà trạng thái request không rõ thì đặt `UNKNOWN`, không retry.
5. Chỉ đặt `VERIFIED` khi các GET/UI readback chứng minh bệnh nhân, lượt khám, dịch vụ, phiếu thu và phân bổ CASH liên kết đúng. Phản hồi lỗi rõ trước submit là `FAILED`; đã click nhưng không xác định được trạng thái lưu là `UNKNOWN`. Toast thành công không đủ để PASS.

Evidence được phép lưu: run ID ngẫu nhiên, các ID/mã bản ghi của QA, HTTP status, service code, số tiền và trạng thái. Không lưu tên, SĐT, CCCD, token, cookie hoặc response body đầy đủ.
