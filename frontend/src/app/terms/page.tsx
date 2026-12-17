import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng",
  description: "Điều khoản sử dụng dịch vụ Smart Job Tracker cho ứng viên và nhà tuyển dụng.",
};

export default function TermsPage() {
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
          <ShieldCheck className="w-4 h-4" />
          Pháp lý & Quy định
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 mb-6">
          Điều khoản sử dụng (Terms of Service)
        </h1>

        <div className="space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">1. Phạm vi dịch vụ</h2>
            <p>
              Smart Job Tracker cung cấp nền tảng quản lý hồ sơ ứng tuyển, phân tích độ phù hợp CV-JD bằng AI,
              luyện phỏng vấn giả lập, đồng bộ lịch nhắc nhở và kết nối Talent Pool giữa ứng viên và nhà tuyển dụng.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">2. Tài khoản & Trách nhiệm người dùng</h2>
            <p>
              Người dùng chịu trách nhiệm bảo mật thông tin đăng nhập, mật khẩu và tính chính xác của CV/hồ sơ tải lên.
              Nghiêm cấm hành vi khai thác tự động trái phép, phát tán mã độc qua file đính kèm hoặc spam ứng viên.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">3. Gói dịch vụ & Thanh toán</h2>
            <p>
              Các gói nâng cấp Pro và gói Recruiter Credits được xử lý qua cổng thanh toán MoMo. Quyền lợi được kích hoạt
              tự động ngay sau khi giao dịch được xác thực thành công.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-2">4. Liên hệ hỗ trợ</h2>
            <p>
              Mọi thắc mắc về điều khoản sử dụng vui lòng liên hệ:{" "}
              <a href="mailto:support@smartjobtracker.vn" className="text-indigo-600 underline">
                support@smartjobtracker.vn
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
