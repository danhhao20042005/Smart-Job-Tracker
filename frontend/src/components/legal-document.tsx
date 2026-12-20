"use client";

import Link from "next/link";
import { ChevronLeft, Lock, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";

interface LegalDocumentProps {
  kind: "terms" | "privacy";
}

export function LegalDocument({ kind }: LegalDocumentProps) {
  const { pick } = useLanguage();
  const isTerms = kind === "terms";

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4 mb-6">
          <Link
            href="/"
            className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            {pick("Quay lại trang chủ", "Back to home")}
          </Link>
          <LanguageSwitcher />
        </div>

        <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider mb-2">
          {isTerms ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          {isTerms ? pick("Pháp lý & Quy định", "Legal & Compliance") : pick("Quyền riêng tư", "Privacy")}
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 mb-6">
          {isTerms
            ? pick("Điều khoản sử dụng", "Terms of Service")
            : pick("Chính sách bảo mật", "Privacy Policy")}
        </h1>

        {isTerms ? (
          <div className="space-y-6 text-sm leading-7 text-slate-700">
            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("1. Phạm vi dịch vụ", "1. Scope of Service")}
              </h2>
              <p>
                {pick(
                  "Smart Job Tracker cung cấp nền tảng quản lý hồ sơ ứng tuyển, phân tích độ phù hợp CV-JD bằng AI, luyện phỏng vấn giả lập, đồng bộ lịch nhắc nhở và kết nối Kho Ứng Viên giữa ứng viên và nhà tuyển dụng.",
                  "Smart Job Tracker provides a platform for tracking job applications, AI CV-to-JD compatibility analysis, mock interviews, calendar reminders, and Talent Pool connections between candidates and recruiters."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("2. Tài khoản & Trách nhiệm người dùng", "2. Accounts & User Responsibilities")}
              </h2>
              <p>
                {pick(
                  "Người dùng chịu trách nhiệm bảo mật thông tin đăng nhập, mật khẩu và tính chính xác của CV/hồ sơ tải lên. Nghiêm cấm hành vi khai thác tự động trái phép, phát tán mã độc qua tệp đính kèm hoặc gửi tin nhắn rác tới ứng viên.",
                  "Users are responsible for keeping credentials secure and ensuring uploaded CV data is accurate. Unauthorized scraping, distributing malware via attachments, or spamming candidates is strictly prohibited."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("3. Gói dịch vụ & Thanh toán", "3. Plans & Billing")}
              </h2>
              <p>
                {pick(
                  "Các gói nâng cấp Pro và gói Lượt mở khóa nhà tuyển dụng được xử lý qua cổng thanh toán MoMo. Quyền lợi được kích hoạt tự động ngay sau khi giao dịch được xác thực thành công.",
                  "Pro upgrades and Recruiter Credit packs are processed via MoMo. Benefits are activated automatically once the transaction is verified."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("4. Liên hệ hỗ trợ", "4. Support Contact")}
              </h2>
              <p>
                {pick("Mọi thắc mắc về điều khoản sử dụng vui lòng liên hệ: ", "For questions regarding these terms, contact: ")}
                <a href="mailto:support@smartjobtracker.vn" className="text-indigo-600 underline">
                  support@smartjobtracker.vn
                </a>
                .
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-7 text-slate-700">
            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("1. Dữ liệu chúng tôi thu thập", "1. Data We Collect")}
              </h2>
              <p>
                {pick(
                  "Chúng tôi chỉ thu thập thông tin cần thiết để vận hành hệ thống: họ tên, email, thông tin đơn ứng tuyển, tệp CV bạn chủ động tải lên và các cấu hình thông báo (Telegram, Google Calendar) do bạn kết nối.",
                  "We only collect data necessary to operate the platform: your name, email, job applications, uploaded CV files, and notification integrations (Telegram, Google Calendar) that you connect."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("2. Bảo vệ quyền riêng tư trong Kho Ứng Viên", "2. Talent Pool Privacy")}
              </h2>
              <p>
                {pick(
                  "Hồ sơ của ứng viên chỉ xuất hiện trong Kho Ứng Viên khi bạn chủ động bật chế độ Sẵn sàng nhận việc. Email và số điện thoại cá nhân được ẩn danh hoàn toàn và chỉ hiển thị khi nhà tuyển dụng sử dụng lượt mở khóa hợp lệ.",
                  "Candidate profiles appear in the Talent Pool only when you enable Open to Work. Personal email and phone number remain masked until unlocked by a recruiter with valid credits."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("3. Bảo mật & Lưu trữ", "3. Security & Storage")}
              </h2>
              <p>
                {pick(
                  "Mật khẩu được băm bằng thuật toán bcrypt, phiên đăng nhập sử dụng JWT, kết nối được mã hóa qua HTTPS/TLS và dữ liệu PostgreSQL được sao lưu tự động hằng ngày.",
                  "Passwords are hashed with bcrypt, sessions use signed JWTs, traffic is encrypted via HTTPS/TLS, and PostgreSQL data is backed up daily."
                )}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-900 mb-2">
                {pick("4. Quyền xóa dữ liệu", "4. Data Deletion Rights")}
              </h2>
              <p>
                {pick(
                  "Bạn có quyền xóa CV, xóa đơn ứng tuyển hoặc yêu cầu xóa toàn bộ tài khoản bất cứ lúc nào bằng cách liên hệ ",
                  "You may delete your CVs, job applications, or request full account deletion at any time by contacting "
                )}
                <a href="mailto:privacy@smartjobtracker.vn" className="text-indigo-600 underline">
                  privacy@smartjobtracker.vn
                </a>
                .
              </p>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
