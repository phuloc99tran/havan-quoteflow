# Havan QuoteFlow

Webapp báo giá/hóa đơn cho Havan với backend file-based chạy bằng Node.js built-in modules.

## Tính năng hiện có

- xác thực số điện thoại nội bộ qua backend để mở quyền nhập tay,
- nạp dữ liệu JSON từ n8n,
- lưu hồ sơ khách hàng qua backend,
- lưu báo giá qua backend và tạo link chia sẻ theo `quoteId`,
- giữ bản nháp cục bộ bằng `localStorage`,
- xuất PDF qua giao diện in của trình duyệt.

## Cách chạy

```bash
npm start
```

Sau đó mở [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Deploy lên Render

Repo đã có sẵn [render.yaml](/Users/tranloc/Documents/Tài%20liệu%20-%20New/Codex/Codex%20PRDH%20-%20PRDH%20Assistant/render.yaml) cho Render Blueprint.

Checklist deploy:

1. Push repo này lên GitHub/GitLab.
2. Trong Render, chọn `New +` → `Blueprint`.
3. Kết nối repo và sync `render.yaml`.
4. Xác nhận web service:
   - `buildCommand`: `npm install`
   - `startCommand`: `npm start`
   - `healthCheckPath`: `/api/health`
5. Giữ disk mount path là `/opt/render/project/src/data`.
6. Sau deploy, mở URL `onrender.com` của service.

Lưu ý:

- App này cần **Persistent Disk**, nên không phù hợp với web service free không có disk.
- Khi có disk, Render không còn zero-downtime deploy cho service đó.
- Dữ liệu runtime sẽ nằm trong disk mount vào thư mục `data/`.

## API hiện có

- `GET /api/health`
- `POST /api/auth/verify-phone`
- `GET /api/auth/session`
- `POST /api/auth/logout`
- `GET /api/customers`
- `POST /api/customers`
- `POST /api/quotes`
- `GET /api/quotes/:id`

## Cấu trúc dữ liệu n8n

Payload hỗ trợ các nhóm field:

```json
{
  "customer": {
    "name": "Công ty ABC",
    "email": "contact@abc.vn",
    "phone": "0900000000",
    "address": "TP. Hồ Chí Minh"
  },
  "invoice": {
    "quoteNumber": "HAVAN-QT-001",
    "date": "2026-04-17"
  },
  "items": [
    {
      "description": "Thiết kế social campaign",
      "detail": "3 bài social + 1 KV",
      "quantity": 1,
      "unitPrice": 15000000
    }
  ],
  "summary": {
    "taxRate": 8,
    "discount": 0
  },
  "payment": {
    "notes": "Thanh toán 50/50"
  }
}
```

## Lưu trữ dữ liệu

- Backend lưu vào file `data/db.json`.
- Frontend vẫn giữ `localStorage` cho draft đang nhập và fallback khi backend chưa chạy.

## Giới hạn hiện tại

- Whitelist số điện thoại hiện đã chuyển sang backend session-based nhưng chưa có OTP/SMS thực.
- Backend hiện dùng file JSON thay cho database thực thụ để triển khai nhanh bước đầu.
- Webhook `n8n` vẫn là bước kế tiếp.
