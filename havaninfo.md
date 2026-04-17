# Havan Invoice / Quotation — Webapp Project

## Bản chất dự án

Đây là một **webapp** (ứng dụng web chạy trên trình duyệt) để tạo báo giá và hóa đơn cho **Havan Media & Communication**. Không phải static HTML đơn giản — cần tối ưu cho:

1. **Nhập liệu thủ công** — người dùng điền trực tiếp trên trang
2. **Tích hợp n8n** — nhận/gửi dữ liệu qua automation workflow
3. **Xuất PDF** — in hoặc xuất file từ trình duyệt

## Thông tin công ty

| Trường | Giá trị |
|--------|---------|
| Tên công ty | CÔNG TY TNHH DỊCH VỤ VÀ ĐẦU TƯ HÀ VĂN |
| Mã số thuế | 0317228317 |
| Địa chỉ | 32 Đường số 9, Phường Phước Long, TP. Hồ Chí Minh, Việt Nam |
| Điện thoại | 0902 519 826 |
| Email | havanmedia.vn@gmail.com |
| Số tài khoản | 6229 299 999 — Ngân Hàng Quân Đội MB |

## Tài nguyên thương hiệu

- **Logo PNG**: `LOGO/Logo-Havan.png`
- **Logo SVG**: `LOGO/Logo Havan.svg` *(ưu tiên SVG)*
- **Design reference**: `dfddaa2af2ffdb08e8db5bfdb6838828.jpg` *(chuẩn layout bắt buộc)*

## Rules — đọc tất cả trước khi thay đổi

| File | Phạm vi |
|------|---------|
| [layout-reference.md](.claude/rules/layout-reference.md) | **Bắt buộc** — chuẩn layout từ design gốc + quy trình so sánh |
| [design-system.md](.claude/rules/design-system.md) | Màu sắc, typography, spacing |
| [invoice-structure.md](.claude/rules/invoice-structure.md) | Cấu trúc nội dung các section |
| [webapp-ux.md](.claude/rules/webapp-ux.md) | UX nhập liệu, keyboard, validation |
| [n8n-integration.md](.claude/rules/n8n-integration.md) | Field naming, JSON schema, webhook |
| [output-format.md](.claude/rules/output-format.md) | Định dạng file, print CSS |

## Quy trình thay đổi bắt buộc

```
1. Đọc layout-reference.md trước khi thay đổi bất kỳ thứ gì về UI
2. Thực hiện thay đổi
3. Nếu là thay đổi lớn (layout, spacing, màu sắc cấu trúc):
   → Chụp screenshot file HTML
   → So sánh với dfddaa2af2ffdb08e8db5bfdb6838828.jpg
   → Ghi nhận delta (khác biệt có chủ đích vs. sai lệch)
4. Đảm bảo data-field attributes vẫn đúng (n8n compatibility)
```
