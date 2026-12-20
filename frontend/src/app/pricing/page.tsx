"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Crown,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  MessageSquare,
  FileText,
  Briefcase,
  ChevronLeft,
} from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { UserTier, type MoMoCreatePaymentResponse } from "@/lib/types";

export default function PricingPage() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { pick } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPro = user?.tier === UserTier.PRO;

  const handleMoMoPayment = async () => {
    if (!user) {
      router.push("/login?redirect=/pricing");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.post<MoMoCreatePaymentResponse>(
        "/api/v1/payment/momo/create"
      );
      if (res.data.pay_url) {
        window.location.href = res.data.pay_url;
      } else {
        setError(
          pick(
            "Không nhận được liên kết thanh toán từ MoMo. Vui lòng thử lại.",
            "Could not get a payment URL from MoMo. Please try again."
          )
        );
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      setError(
        errObj.response?.data?.detail ||
          pick("Lỗi khởi tạo cổng thanh toán MoMo.", "Failed to initialize MoMo checkout.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoToggle = async () => {
    if (!user) {
      router.push("/login?redirect=/pricing");
      return;
    }

    try {
      setDemoLoading(true);
      await apiClient.post("/api/v1/payment/upgrade-demo");
      await refreshUser();
    } catch {
      setError(pick("Không thể chuyển đổi gói dùng thử.", "Could not toggle demo plan."));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="max-w-6xl mx-auto relative z-10">
        {/* Top Back Navigation & Language Switcher */}
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href={user ? "/dashboard" : "/"}
            className="inline-flex items-center text-sm text-slate-600 hover:text-slate-800 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            {user
              ? pick("Quay lại bảng điều khiển", "Back to Dashboard")
              : pick("Quay lại trang chủ", "Back to Home")}
          </Link>
          <LanguageSwitcher />
        </div>

        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-700 text-xs font-semibold uppercase tracking-wider mb-4">
            {pick("Nâng cấp sự nghiệp của bạn", "Upgrade your career")}
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-4">
            {pick("Bảng giá đơn giản, ", "Simple pricing, ")}
            <span className="text-blue-700">
              {pick("tối đa hiệu quả ứng tuyển", "maximum application success")}
            </span>
          </h1>
          <p className="text-lg text-slate-600">
            {pick(
              "Trải nghiệm công nghệ AI thông minh phân tích CV và phỏng vấn giả lập tương tác giọng nói giúp bạn tự tin chinh phục nhà tuyển dụng.",
              "Experience smart AI CV analysis and voice-enabled mock interviews to impress recruiters with confidence."
            )}
          </p>
        </div>

        {error && (
          <div className="max-w-md mx-auto mb-8 p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-700 text-sm text-center">
            {error}
          </div>
        )}

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto items-stretch">
          {/* FREE PLAN */}
          <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between hover:border-slate-300 transition-colors">
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-slate-900">
                  {pick("Gói Tiêu Chuẩn", "Standard Plan")}
                </h3>
                <span className="px-3 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-full">
                  {pick("Khởi đầu", "Starter")}
                </span>
              </div>
              <p className="text-slate-600 text-sm mb-6">
                {pick(
                  "Phù hợp cho ứng viên bắt đầu theo dõi quá trình nộp hồ sơ việc làm.",
                  "Ideal for candidates getting started with organizing their job applications."
                )}
              </p>
              <div className="flex items-baseline gap-1 mb-8">
                <span className="text-4xl font-extrabold text-slate-900">0đ</span>
                <span className="text-slate-600 text-sm">{pick("/tháng", "/month")}</span>
              </div>

              <div className="space-y-4 text-sm text-slate-700 mb-8">
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pick("Quản lý không giới hạn hồ sơ ứng tuyển", "Unlimited job application tracking")}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pick("5 lượt phân tích CV & Thư xin việc AI / tháng", "5 AI CV Match & Cover Letter uses / month")}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pick("Thông báo email nhắc lịch phỏng vấn tự động", "Automatic interview reminder emails")}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pick("Tiện ích Chrome lưu việc 1 chạm từ TopCV, LinkedIn", "1-click Chrome Extension for TopCV & LinkedIn")}</span>
                </div>
                <div className="flex items-start gap-3 text-slate-500">
                  <span className="w-5 h-5 flex items-center justify-center font-bold text-xs shrink-0">—</span>
                  <span className="line-through">
                    {pick("Phỏng vấn thử AI tương tác giọng nói", "Voice-interactive AI Mock Interview")}
                  </span>
                </div>
              </div>
            </div>

            <button
              disabled={!isPro}
              className={`w-full py-3 px-4 rounded-xl font-medium text-sm transition-all text-center ${
                !isPro
                  ? "bg-slate-100 text-slate-600 cursor-default"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-900"
              }`}
            >
              {!isPro
                ? pick("Gói hiện tại của bạn", "Your current plan")
                : pick("Gói miễn phí", "Free plan")}
            </button>
          </div>

          {/* PRO PLAN */}
          <div className="relative bg-white border border-blue-200 rounded-xl p-8 flex flex-col justify-between shadow-sm">
            <div className="absolute -top-3.5 right-8 px-4 py-1 bg-blue-700 text-white text-xs font-bold uppercase tracking-wider rounded-full flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" />
              {pick("Khuyên dùng", "Recommended")}
            </div>

            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  {pick("Gói Chuyên Nghiệp (PRO)", "Professional Plan (PRO)")}
                </h3>
              </div>
              <p className="text-slate-600 text-sm mb-6">
                {pick(
                  "Dành cho ứng viên muốn bứt phá thu nhập với bộ công cụ AI thông minh.",
                  "Built for ambitious candidates who want to maximize interview results with AI."
                )}
              </p>
              <div className="flex items-baseline gap-2 mb-8">
                <span className="text-4xl font-extrabold text-blue-700">99.000đ</span>
                <span className="text-slate-600 text-sm">{pick("/tháng", "/month")}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 font-medium ml-2">
                  {pick("Tiết kiệm 40%", "Save 40%")}
                </span>
              </div>

              <div className="space-y-4 text-sm text-slate-700 mb-8">
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span className="font-semibold text-slate-900">
                    {pick("Tất cả tính năng của gói Miễn phí", "Everything in the Free plan")}
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">{pick("Không giới hạn", "Unlimited")}</strong>{" "}
                    {pick("phân tích độ phù hợp CV theo JD", "CV-to-JD Match Score analyses")}
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">{pick("Không giới hạn", "Unlimited")}</strong>{" "}
                    {pick("tạo Thư xin việc cá nhân hóa bằng AI", "AI-personalized Cover Letters")}
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span className="text-pink-700 font-medium">
                    {pick(
                      "Phỏng vấn thử AI: Phỏng vấn giọng nói 5 câu hỏi thực chiến & chấm điểm chi tiết",
                      "AI Mock Interview: 5 tailored voice questions & detailed STAR scoring"
                    )}
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>{pick("Huy hiệu PRO nổi bật trong giao diện quản lý", "PRO badge across your workspace")}</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>{pick("Ưu tiên băng thông và hỗ trợ kỹ thuật trực tiếp 24/7", "Priority processing & 24/7 technical support")}</span>
                </div>
              </div>
            </div>

            <div>
              {isPro ? (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-700 text-sm font-semibold text-center flex items-center justify-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  {pick("Bạn đang sử dụng gói PRO không giới hạn", "You are on the unlimited PRO plan")}
                </div>
              ) : (
                <button
                  onClick={handleMoMoPayment}
                  disabled={loading}
                  className="w-full py-3.5 px-6 rounded-xl font-bold text-white bg-pink-700 hover:bg-pink-800 transition-colors flex items-center justify-center gap-2 text-base cursor-pointer disabled:opacity-60"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <CreditCard className="w-5 h-5" />
                      <span>{pick("Thanh toán 99.000đ qua Ví MoMo", "Pay 99,000₫ with MoMo Wallet")}</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </>
                  )}
                </button>
              )}

              {/* Demo 1-click test button */}
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={handleDemoToggle}
                  disabled={demoLoading}
                  className="text-xs text-slate-600 hover:text-pink-700 underline decoration-dotted transition-colors"
                >
                  {demoLoading
                    ? pick("Đang chuyển đổi...", "Switching...")
                    : isPro
                    ? pick("👉 [Dùng thử] Chuyển về gói Miễn phí để kiểm tra hạn mức", "👉 [Demo] Switch back to FREE to test quota")
                    : pick("👉 [Dùng thử] Kích hoạt PRO ngay không cần quét mã", "👉 [Demo] Activate PRO instantly without scanning")}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Feature comparison highlights */}
        <div className="mt-20 border-t border-slate-200 pt-16">
          <h2 className="text-2xl font-bold text-center text-slate-900 mb-12">
            {pick("Tại sao ứng viên chọn nâng cấp gói PRO?", "Why candidates upgrade to PRO")}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-pink-500/10 text-pink-700 flex items-center justify-center mb-4">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                {pick("Tối ưu hóa CV theo từng JD", "Tailor your CV to every JD")}
              </h3>
              <p className="text-slate-600 text-sm">
                {pick(
                  "AI quét từng từ khóa trong mô tả công việc, chỉ ra kỹ năng thiếu sót và gợi ý bổ sung giúp CV vượt qua vòng lọc tự động ATS.",
                  "AI scans every keyword in the job description, flags missing skills, and helps your CV pass ATS filters."
                )}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-700 flex items-center justify-center mb-4">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                {pick("Phỏng vấn thử AI tương tác giọng nói", "Voice-Interactive AI Mock Interview")}
              </h3>
              <p className="text-slate-600 text-sm">
                {pick(
                  "Luyện tập phỏng vấn trực tiếp bằng micro giọng nói. AI đặt 5 câu hỏi thực tế và chấm điểm, gợi ý cải thiện theo cấu trúc STAR.",
                  "Practice speaking directly with your microphone. AI asks 5 realistic questions and evaluates them using the STAR method."
                )}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-700 flex items-center justify-center mb-4">
                <Briefcase className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                {pick("Thanh toán tiện lợi & an toàn qua MoMo", "Fast & secure checkout with MoMo")}
              </h3>
              <p className="text-slate-600 text-sm">
                {pick(
                  "Quét mã QR MoMo nhanh chóng trong 3 giây. Hóa đơn điện tử rõ ràng, kích hoạt tài khoản tức thì mà không cần thủ tục phức tạp.",
                  "Scan the MoMo QR code in 3 seconds. Clear billing and instant activation without complicated steps."
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
