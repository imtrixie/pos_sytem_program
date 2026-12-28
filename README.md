# Trixie POS

Ứng dụng quản lý bán hàng tại quầy (Point of Sale), gồm giao diện web React và chương trình POS dòng lệnh Python ban đầu.

## Tính năng

- Bán hàng tại quầy: giỏ hàng, chiết khấu, thanh toán và hóa đơn.
- Quản lý sản phẩm, khách hàng và tồn kho; tự cập nhật tồn sau khi bán.
- Thống kê doanh thu và phân tích ML: phân cụm khách hàng, dự báo tồn kho.
- Tài khoản cửa hàng nội bộ.

## Chạy ứng dụng web

**Yêu cầu:** Node.js 20.19+ hoặc 22.12+.

```bash
npm install --legacy-peer-deps
npm run dev
```

Mở địa chỉ được Vite hiển thị (mặc định `http://localhost:3000`). Để tạo bản production và chạy thử bản build:

```bash
npm run build
npm run preview
```

Nếu TypeScript cần được kiểm tra riêng:

```bash
npm run lint
```

> Dùng `--legacy-peer-deps` khi cài dependencies để xử lý ràng buộc peer dependency giữa phiên bản Vite và esbuild hiện được khai báo trong dự án.

## Lưu trữ dữ liệu

Tài khoản và dữ liệu cửa hàng hiện được lưu cục bộ trong trình duyệt bằng `localStorage`; dữ liệu không tự đồng bộ giữa các trình duyệt hoặc thiết bị. Đây là bản chạy thử, không nên dùng để lưu dữ liệu kinh doanh nhạy cảm nếu chưa triển khai backend và cơ chế sao lưu phù hợp.

## Chương trình Python ban đầu

Tệp `pos_sytem.py` là phiên bản POS chạy trên dòng lệnh, hỗ trợ quản lý sản phẩm, khách hàng và tính tổng đơn hàng. Chạy bằng Python 3:

```bash
python3 pos_sytem.py
```
