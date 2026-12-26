# Hướng dẫn triển khai, cơ sở dữ liệu và sử dụng — TÍCH HỢP NĂNG LỰC SỐ - AI

*By your side, through thick and thin.*

## 1. Thiết lập biến môi trường

Sao chép `.env.example` và cấu hình các biến trên máy chủ:

```env
GEMINI_API_KEY="<API Key Gemini phía máy chủ - không đưa vào biến VITE_*>"
APP_URL="<URL triển khai ứng dụng>"
PORT=3000
```

> **Lưu ý bảo mật:** Khóa `GEMINI_API_KEY` chỉ được đọc tại máy chủ (`server.ts` / `server/services/aiEngine.ts`) qua `process.env.GEMINI_API_KEY` và không bao giờ được gửi xuống trình duyệt.

## 2. Cơ sở dữ liệu chuyên môn và lưu trữ

- **Cơ sở dữ liệu năng lực số & AI (`server/data/competencyDatabase.ts`):**
  - Chứa đầy đủ 6 miền năng lực số, 24 năng lực thành phần, toàn bộ chỉ báo mức `TC1` (Lớp 6–7) và `TC2` (Lớp 8–9) theo Công văn 3456/BGDĐT-GDPT.
  - Chứa đầy đủ mã YCCD AI theo 4 mạch `A, B, C, D` cho từng khối lớp `6, 7, 8, 9` (phân biệt mã cốt lõi và mã mở rộng `MR`).
  - Các chỉ báo/mã AI chưa có mô tả chi tiết trong tài liệu nguồn được gắn trạng thái `needs_review` (*Cần đối chiếu*).
- **Lưu trữ tệp lớn (tối đa 500 MB):**
  - Tệp giáo án tải lên theo luồng chuẩn hoặc chia phần (`/api/upload/init`, `/api/upload/chunk`, `/api/upload/complete`) được lưu theo từng phiên riêng biệt tại `storage/sessions/<sessionId>/<jobId>/`.
  - Hệ thống tự động dọn dẹp tệp tạm sau 2 giờ hoặc xóa ngay khi người dùng nhấn nút **Xóa giáo án khỏi hệ thống**.
  - Khi triển khai phân tán nhiều node, có thể thay thế lưu trữ đĩa cục bộ bằng Cloud Storage / GCS bucket và lưu trạng thái phiên trong Firestore hoặc PostgreSQL.

## 3. Triển khai ứng dụng

```bash
# Cài đặt thư viện
npm install

# Kiểm tra TypeScript và chạy bộ kiểm thử đơn vị + tích hợp
npm run lint
npx --yes tsx --test tests/pipeline.test.ts

# Chạy môi trường phát triển (cổng 3000)
npm run dev

# Xây dựng bản production và khởi chạy
npm run build
NODE_ENV=production npm start
```

> Khuyến nghị cài thêm **LibreOffice (`soffice`)** trên máy chủ Linux triển khai production để hỗ trợ chuyển đổi trực tiếp tệp `.doc` cũ và xuất `.pdf` giữ nguyên 100% bố cục từ Microsoft Word. Khi không có LibreOffice, ứng dụng sử dụng bộ xử lý OOXML thuần Node.js (`jszip` + `@xmldom/xmldom`) và bộ xuất PDF Unicode (`pdfkit` + font `Liberation Serif`).
