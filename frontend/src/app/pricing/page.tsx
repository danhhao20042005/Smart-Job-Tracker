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
import { UserTier, type MoMoCreatePaymentResponse } from "@/lib/types";

export default function PricingPage() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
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
        setError("Không nhận được liên kết thanh toán từ MoMo. Vui lòng thử lại.");
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      setError(
        errObj.response?.data?.detail || "Lỗi khởi tạo cổng thanh toán MoMo."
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
      setError("Không thể chuyển đổi gói demo.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glowing gradients */}


      <div className="max-w-6xl mx-auto relative z-10">
        {/* Top Back Navigation */}
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="inline-flex items-center text-sm text-slate-600 hover:text-slate-800 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Quay lại Dashboard
          </Link>
        </div>

        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-700 text-xs font-semibold uppercase tracking-wider mb-4">

            Nâng cấp sự nghiệp của bạn
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-4">
            Bảng giá đơn giản,{" "}
            <span className="text-blue-700">
              tối đa hiệu quả ứng tuyển
            </span>
          </h1>
          <p className="text-lg text-slate-600">
            Trải nghiệm công nghệ AI thông minh phân tích CV và phỏng vấn giả lập
            tương tác giọng nói giúp bạn tự tin chinh phục nhà tuyển dụng.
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
                <h3 className="text-xl font-bold text-slate-900">Gói Tiêu Chuẩn</h3>
                <span className="px-3 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-full">
                  Khởi đầu
                </span>
              </div>
              <p className="text-slate-600 text-sm mb-6">
                Phù hợp cho ứng viên bắt đầu theo dõi quá trình nộp hồ sơ việc làm.
              </p>
              <div className="flex items-baseline gap-1 mb-8">
                <span className="text-4xl font-extrabold text-slate-900">0đ</span>
                <span className="text-slate-600 text-sm">/tháng</span>
              </div>

              <div className="space-y-4 text-sm text-slate-700 mb-8">
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Quản lý không giới hạn hồ sơ ứng tuyển</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>5 lượt phân tích CV & Cover Letter AI / tháng</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Thông báo email nhắc lịch phỏng vấn tự động</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Chrome Extension lưu việc 1-click từ TopCV, LinkedIn</span>
                </div>
                <div className="flex items-start gap-3 text-slate-500">
                  <span className="w-5 h-5 flex items-center justify-center font-bold text-xs shrink-0">—</span>
                  <span className="line-through">Phỏng vấn thử AI tương tác giọng nói</span>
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
              {!isPro ? "Gói hiện tại của bạn" : "Gói miễn phí"}
            </button>
          </div>

          {/* PRO PLAN */}
          <div className="relative bg-white border border-blue-200 rounded-xl p-8 flex flex-col justify-between shadow-sm">
            {/* Featured Badge */}
            <div className="absolute -top-3.5 right-8 px-4 py-1 bg-blue-700 text-white text-xs font-bold uppercase tracking-wider rounded-full flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" />
              Khuyên dùng
            </div>

            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  Gói Chuyên Nghiệp (PRO)

                </h3>
              </div>
              <p className="text-slate-600 text-sm mb-6">
                Dành cho ứng viên muốn bứt phá thu nhập với bộ công cụ AI thông minh.
              </p>
              <div className="flex items-baseline gap-2 mb-8">
                <span className="text-4xl font-extrabold text-blue-700">
                  99.000đ
                </span>
                <span className="text-slate-600 text-sm">/tháng</span>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 font-medium ml-2">
                  Tiết kiệm 40%
                </span>
              </div>

              <div className="space-y-4 text-sm text-slate-700 mb-8">
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span className="font-semibold text-slate-900">
                    Tất cả tính năng của gói Miễn phí
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">Không giới hạn</strong> phân tích độ phù hợp CV (Match Score)
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">Không giới hạn</strong> tạo Cover Letter cá nhân hóa bằng AI
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span className="text-pink-700 font-medium">
                    AI Mock Interview: Phỏng vấn thử giọng nói tương tác 5 câu hỏi thực chiến & chấm điểm chi tiết
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>Huy hiệu PRO nổi bật trong giao diện quản lý</span>
                </div>
                <div className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-pink-700 shrink-0 mt-0.5" />
                  <span>Ưu tiên băng thông và hỗ trợ kỹ thuật trực tiếp 24/7</span>
                </div>
              </div>
            </div>

            <div>
              {isPro ? (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-700 text-sm font-semibold text-center flex items-center justify-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  Bạn đang sử dụng gói PRO không giới hạn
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
                      <span>Thanh toán 99.000đ qua Ví MoMo</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </>
                  )}
                </button>
              )}

              {/* Demo 1-click test button for evaluator */}
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={handleDemoToggle}
                  disabled={demoLoading}
                  className="text-xs text-slate-600 hover:text-pink-700 underline decoration-dotted transition-colors"
                >
                  {demoLoading
                    ? "Đang chuyển đổi..."
                    : isPro
                    ? "👉 [Demo] Chuyển về gói FREE để test hạn mức"
                    : "👉 [Demo] Kích hoạt PRO ngay không cần quét mã"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Feature comparison highlights */}
        <div className="mt-20 border-t border-slate-200 pt-16">
          <h2 className="text-2xl font-bold text-center text-slate-900 mb-12">
            Tại sao ứng viên chọn nâng cấp gói PRO?
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-pink-500/10 text-pink-700 flex items-center justify-center mb-4">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Tối ưu hóa CV theo từng JD
              </h3>
              <p className="text-slate-600 text-sm">
                AI quét từng từ khóa trong mô tả công việc, chỉ ra kỹ năng thiếu
                sót và gợi ý bổ sung giúp CV vượt qua vòng lọc tự động ATS.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-700 flex items-center justify-center mb-4">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                AI Mock Interview Tương Tác Giọng Nói
              </h3>
              <p className="text-slate-600 text-sm">
                Luyện tập phỏng vấn trực tiếp bằng micro giọng nói. AI đặt 5 câu hỏi
                thực tế và chấm điểm, sửa lỗi phát âm và cấu trúc câu trả lời STAR.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-700 flex items-center justify-center mb-4">
                <Briefcase className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Thanh toán tiện lợi & an toàn qua MoMo
              </h3>
              <p className="text-slate-600 text-sm">
                Quét mã QR MoMo nhanh chóng trong 3 giây. Hóa đơn điện tử rõ ràng,
                kích hoạt tài khoản tức thì mà không cần thủ tục phức tạp.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

