"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/auth-context";
import {
  Sparkles,
  ArrowRight,
  Check,
  Target,
  Mic,
  Puzzle,
  BellRing,
  ChevronDown,
  ShieldCheck,
  Briefcase,
  LayoutDashboard,
} from "lucide-react";

const FEATURES = [
  {
    icon: Target,
    title: "AI Match Score & Resume Builder",
    description:
      "Chấm điểm độ tương thích CV-JD tức thì bằng Gemini AI, gợi ý kỹ năng còn thiếu và tạo CV chuẩn ATS chỉ trong 10 giây.",
    accent: "bg-indigo-50 text-indigo-600 border-indigo-100",
  },
  {
    icon: Mic,
    title: "AI Mock Interview",
    description:
      "Luyện tập phỏng vấn 1-1 theo từng vị trí thực tế. Nhận đánh giá chi tiết theo cấu trúc STAR và điểm số cải thiện từng câu trả lời.",
    accent: "bg-violet-50 text-violet-600 border-violet-100",
  },
  {
    icon: Puzzle,
    title: "Chrome Extension 1-Click",
    description:
      "Lưu tin tuyển dụng trực tiếp từ LinkedIn, TopCV, ITviec về bảng quản lý chỉ với một cú nhấp chuột, không cần copy-paste thủ công.",
    accent: "bg-emerald-50 text-emerald-600 border-emerald-100",
  },
  {
    icon: BellRing,
    title: "Telegram & Google Calendar Sync",
    description:
      "Tự động nhắc lịch phỏng vấn qua Telegram Bot và đồng bộ hai chiều lên Google Calendar để bạn không bao giờ bỏ lỡ cơ hội.",
    accent: "bg-amber-50 text-amber-600 border-amber-100",
  },
];

const FAQS = [
  {
    q: "Smart Job Tracker có miễn phí không?",
    a: "Có. Gói Free hoàn toàn miễn phí trọn đời cho việc quản lý đơn ứng tuyển không giới hạn, lưu CV và nhận 5 lượt phân tích AI mỗi tháng.",
  },
  {
    q: "AI Match Score hoạt động như thế nào?",
    a: "Bạn chỉ cần tải lên CV (.pdf, .docx) và dán mô tả công việc (JD). Hệ thống dùng Gemini AI để đối chiếu kỹ năng, kinh nghiệm và trả về điểm phù hợp kèm gợi ý chỉnh sửa.",
  },
  {
    q: "Dữ liệu CV của tôi có an toàn trong Talent Pool không?",
    a: "Tuyệt đối an toàn. Hồ sơ của bạn chỉ hiển thị với nhà tuyển dụng khi bạn chủ động bật Open to Work, và email/SĐT được ẩn danh hoàn toàn cho đến khi được mở khóa hợp lệ.",
  },
  {
    q: "Tôi có thể thanh toán gói Pro bằng cách nào?",
    a: "Hệ thống hỗ trợ thanh toán trực tuyến qua cổng MoMo API v2 với xác thực chữ ký số và kích hoạt gói Pro tự động ngay lập tức.",
  },
];

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* ── Navbar ────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Briefcase className="h-5 w-5" />
            </span>
            <span className="text-lg tracking-tight">Smart Job Tracker</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-indigo-600 transition-colors">
              Tính năng
            </a>
            <a href="#pricing" className="hover:text-indigo-600 transition-colors">
              Bảng giá
            </a>
            <a href="#faq" className="hover:text-indigo-600 transition-colors">
              Hỏi đáp
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {!isLoading && user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                <LayoutDashboard className="h-4 w-4" />
                Vào Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-semibold text-slate-700 hover:text-indigo-600 px-3 py-2 transition-colors"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                >
                  Bắt đầu miễn phí
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ── Hero Section ────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700 mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Trợ lý AI toàn diện cho hành trình tìm việc IT
            </div>

            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl leading-tight">
              Quản lý ứng tuyển thông minh,{" "}
              <span className="text-indigo-600">chinh phục Offer mơ ước</span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed">
              Theo dõi mọi đơn ứng tuyển trên một bảng duy nhất, chấm điểm CV-JD bằng Gemini AI,
              luyện phỏng vấn giả lập và đồng bộ nhắc lịch tự động qua Telegram &amp; Google Calendar.
            </p>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href={user ? "/dashboard" : "/register"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 py-3.5 text-base font-semibold text-white shadow-md hover:bg-indigo-700 transition-all"
              >
                {user ? "Mở Dashboard của bạn" : "Bắt đầu miễn phí"}
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                href="/pricing"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-7 py-3.5 text-base font-semibold text-slate-700 hover:bg-slate-100 transition-all"
              >
                Xem bảng giá
              </Link>
            </div>

            {/* Dashboard Preview Mockup */}
            <div className="mt-14 mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-2 sm:p-3 shadow-xl">
              <div className="relative overflow-hidden rounded-xl border border-slate-100 bg-slate-900">
                <Image
                  src="/og-cover.svg"
                  alt="Smart Job Tracker Dashboard Preview"
                  width={1200}
                  height={630}
                  priority
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── Feature Showcase (4 Pillars) ────────────────────────────────── */}
        <section id="features" className="py-20 bg-white border-y border-slate-200">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                4 Trụ cột công nghệ
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">
                Tất cả công cụ bạn cần để vượt qua vòng lọc CV &amp; Phỏng vấn
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-7 hover:border-indigo-300 hover:bg-white transition-all"
                  >
                    <div
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${feature.accent} mb-5`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">{feature.title}</h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {feature.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Pricing Preview ─────────────────────────────────────────────── */}
        <section id="pricing" className="py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                Bảng giá minh bạch
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">
                Linh hoạt cho Ứng viên &amp; Nhà tuyển dụng
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Free Tier */}
              <div className="rounded-2xl border border-slate-200 bg-white p-7 flex flex-col">
                <h3 className="text-lg font-bold text-slate-900">Free</h3>
                <p className="mt-1 text-sm text-slate-500">Khởi đầu quản lý ứng tuyển khoa học</p>
                <p className="mt-5 text-3xl font-extrabold text-slate-900">
                  0₫ <span className="text-sm font-normal text-slate-500">/ mãi mãi</span>
                </p>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 flex-1">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    Theo dõi đơn ứng tuyển không giới hạn
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    5 lượt AI Match Score &amp; Cover Letter / tháng
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    Chrome Extension 1-Click &amp; Upload CV
                  </li>
                </ul>
                <Link
                  href="/register"
                  className="mt-7 inline-flex items-center justify-center rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Đăng ký miễn phí
                </Link>
              </div>

              {/* Pro Tier */}
              <div className="rounded-2xl border-2 border-indigo-600 bg-white p-7 shadow-lg flex flex-col relative">
                <span className="absolute -top-3 right-6 rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-bold text-white">
                  Phổ biến nhất
                </span>
                <h3 className="text-lg font-bold text-slate-900">Pro Candidate</h3>
                <p className="mt-1 text-sm text-slate-500">Tối đa hóa tỷ lệ đậu phỏng vấn với AI</p>
                <p className="mt-5 text-3xl font-extrabold text-indigo-600">
                  99.000₫ <span className="text-sm font-normal text-slate-500">/ tháng</span>
                </p>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 flex-1">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-indigo-600 shrink-0" />
                    AI Match Score, Cover Letter &amp; Resume Builder không giới hạn
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-indigo-600 shrink-0" />
                    Luyện AI Mock Interview &amp; chấm điểm STAR
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-indigo-600 shrink-0" />
                    Đồng bộ Telegram Bot &amp; Google Calendar
                  </li>
                </ul>
                <Link
                  href="/pricing"
                  className="mt-7 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
                >
                  Nâng cấp ngay qua MoMo
                </Link>
              </div>

              {/* B2B Recruiter Credits */}
              <div className="rounded-2xl border border-slate-200 bg-white p-7 flex flex-col">
                <h3 className="text-lg font-bold text-slate-900">Recruiter Credits (B2B)</h3>
                <p className="mt-1 text-sm text-slate-500">Tiếp cận nhân tài đang Open to Work</p>
                <p className="mt-5 text-3xl font-extrabold text-slate-900">
                  199.000₫ <span className="text-sm font-normal text-slate-500">/ 10 credits</span>
                </p>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 flex-1">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    Tìm kiếm ứng viên theo kỹ năng &amp; độ phù hợp
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    Mở khóa email/SĐT trực tiếp (1 credit/hồ sơ)
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    Gửi lời mời phỏng vấn &amp; Chat Real-time
                  </li>
                </ul>
                <Link
                  href="/pricing"
                  className="mt-7 inline-flex items-center justify-center rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Tìm hiểu gói B2B
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ Accordion ───────────────────────────────────────────────── */}
        <section id="faq" className="py-20 bg-white border-t border-slate-200">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                Câu hỏi thường gặp
              </p>
              <h2 className="mt-2 text-3xl font-extrabold text-slate-900">
                Giải đáp nhanh về Smart Job Tracker
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-100/70 transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-slate-200 bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-indigo-400" />
            <span>© 2026 Smart Job Tracker. Liên hệ: support@smartjobtracker.vn</span>
          </div>
          <div className="flex items-center gap-6 text-sm">
            <Link href="/pricing" className="hover:text-white transition-colors">
              Bảng giá
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Điều khoản sử dụng
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Chính sách bảo mật
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
