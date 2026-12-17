import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Lock } from "lucide-react";

export const metadata: Metadata = {
  title: "Chính sách bảo mật",
  description: "Chính sách bảo mật dữ liệu cá nhân và CV trên Smart Job Tracker.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 shadow-sm">
        <Link
          href="/"
          className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-700 mb-6"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Quay lại trang chủ
        </Link>

        <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider mb-2">
          <Lock className="w-4 h-4" />
          Quyền riêng tư
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 mb-6">
          Chính sách bảo mật (Privacy Policy)
        </h1>

        <div className="space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">1. Dữ liệu chúng tôi thu thập</h2>
            <p>
              Chúng tôi chỉ thu thập thông tin cần thiết để vận hành hệ thống: họ tên, email, thông tin đơn ứng tuyển,
              tệp CV bạn chủ động tải lên và các cấu hình thông báo (Telegram, Google Calendar) do bạn kết nối.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">2. Bảo vệ quyền riêng tư trong Talent Pool</h2>
            <p>
              Hồ sơ của ứng viên chỉ xuất hiện trong Talent Pool khi bạn chủ động bật chế độ <strong>Open to Work</strong>.
              Email và số điện thoại cá nhân được ẩn danh hoàn toàn và chỉ hiển thị khi nhà tuyển dụng sử dụng credit mở khóa hợp lệ.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">3. Bảo mật & Lưu trữ</h2>
            <p>
              Mật khẩu được băm bằng thuật toán bcrypt, phiên đăng nhập sử dụng JWT, kết nối được mã hóa qua HTTPS/TLS
              và dữ liệu PostgreSQL được sao lưu tự động hằng ngày.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">4. Quyền xóa dữ liệu</h2>
            <p>
              Bạn có quyền xóa CV, xóa đơn ứng tuyển hoặc yêu cầu xóa toàn bộ tài khoản bất cứ lúc nào bằng cách liên hệ{" "}
              <a href="mailto:privacy@smartjobtracker.vn" className="text-indigo-600 underline">
                privacy@smartjobtracker.vn
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
