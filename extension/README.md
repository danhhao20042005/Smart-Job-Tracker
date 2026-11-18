# Smart Job Tracker – Chrome Extension (1-Click Job Saver)

Tiện ích mở rộng Google Chrome (Manifest V3) giúp bạn trích xuất và lưu thông tin tuyển dụng từ các website việc làm hàng đầu (TopCV, VietnamWorks, LinkedIn...) vào hệ thống **Smart Job Tracker** chỉ với 1 cú click chuột.

---

## 🚀 Tính năng nổi bật
- **Tự động bóc tách DOM thông minh**: Tự nhận diện Vị trí tuyển dụng, Tên công ty, Mức lương, Địa điểm, URL và Nội dung mô tả công việc (JD).
- **Lưu 1-Click vào PostgreSQL**: Gửi trực tiếp dữ liệu qua RESTful API `/api/v1/jobs` với xác thực Bearer Token an toàn.
- **Hỗ trợ đa nền tảng**: TopCV, VietnamWorks, LinkedIn và tự động fallback cho mọi website việc làm bất kỳ.
- **Đồng bộ trạng thái**: Chọn trạng thái `SAVED` hoặc `APPLIED` ngay tại popup.

---

## 📦 Hướng dẫn cài đặt vào trình duyệt (Chrome / Brave / Edge / Cốc Cốc)

1. Mở trình duyệt và truy cập vào đường dẫn:
   - Trên Chrome/Brave: `chrome://extensions/`
   - Trên Edge: `edge://extensions/`
2. Bật công tắc **"Chế độ dành cho nhà phát triển" (Developer mode)** ở góc trên bên phải.
3. Nhấp vào nút **"Tải tiện ích đã giải nén" (Load unpacked)**.
4. Chọn thư mục `extension` trong mã nguồn dự án:
   `c:\Users\DELL\Documents\GitHub\Smart Job Tracker\extension`
5. Tiện ích **Smart Job Tracker - 1-Click Job Saver** sẽ xuất hiện trên thanh công cụ của trình duyệt. Ghim (Pin) tiện ích lên thanh tác vụ để tiện sử dụng!

---

## 🎯 Cách sử dụng

1. **Đăng nhập**: Mở popup tiện ích, nhập Email & Mật khẩu tài khoản Smart Job Tracker của bạn để lưu phiên đăng nhập.
2. **Lưu tin tuyển dụng**:
   - Mở bất kỳ bài tuyển dụng nào trên TopCV, VietnamWorks hoặc LinkedIn.
   - Nhấp vào biểu tượng tiện ích: thông tin công việc sẽ được tự động điền sẵn vào biểu mẫu.
   - Kiểm tra nhanh và bấm **"🚀 Lưu vào Smart Job Tracker"**.
3. **Quản lý**: Nhấp vào nút **"🌐 Mở Dashboard theo dõi"** để xem và theo dõi lộ trình phỏng vấn!

