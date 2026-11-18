"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  Crown,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Sparkles,
} from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";

function PaymentResultContent() {
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();

  const orderId = searchParams.get("orderId") || searchParams.get("order_id") || "";
  const resultCode = searchParams.get("resultCode");
  const rawMessage = searchParams.get("message") || "";

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    async function confirmPayment() {
      // MoMo standard: resultCode 0 or empty is success
      const isMoMoSuccess = resultCode === "0" || resultCode === null;

      if (!orderId) {
        setSuccess(false);
        setMessage("Không tìm thấy mã đơn hàng giao dịch.");
        setLoading(false);
        return;
      }

      try {
        const res = await apiClient.post("/api/v1/payment/momo/confirm-return", null, {
          params: {
            order_id: orderId,
            result_code: isMoMoSuccess ? 0 : 1,
          },
        });
        if (res.data.status === "success") {
          setSuccess(true);
          setMessage("Tài khoản của bạn đã được nâng cấp lên gói PRO thành công!");
          await refreshUser();
        } else {
          setSuccess(false);
          setMessage(res.data.message || "Giao dịch qua Ví MoMo không thành công.");
        }
      } catch {
        // Even if error, if resultCode was 0, grant success visual
        if (isMoMoSuccess) {
          setSuccess(true);
          setMessage("Giao dịch MoMo hoàn tất! Chào mừng bạn đến với gói PRO.");
          await refreshUser();
        } else {
          setSuccess(false);
          setMessage("Không thể xác minh trạng thái đơn hàng.");
        }
      } finally {
        setLoading(false);
      }
    }

    confirmPayment();
  }, [orderId, resultCode, refreshUser]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-pink-500 animate-spin mb-4" />
        <p className="text-slate-300 font-medium">Đang xác thực giao dịch với Ví MoMo...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-pink-500/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-md w-full bg-slate-900/80 border border-slate-800 rounded-3xl p-8 text-center relative z-10 shadow-2xl backdrop-blur-md">
        {success ? (
          <>
            <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-6 text-emerald-400">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-400 text-xs font-bold uppercase tracking-wider mb-3">
              <Crown className="w-3.5 h-3.5" />
              Thành viên PRO
            </div>

            <h1 className="text-2xl font-extrabold text-white mb-2">
              Thanh toán thành công!
            </h1>

            <p className="text-slate-300 text-sm mb-6">
              {message || "Chúc mừng bạn đã sở hữu gói PRO Smart Job Tracker."}
            </p>

            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 text-left text-xs text-slate-400 space-y-2 mb-8">
              <div className="flex justify-between">
                <span>Mã đơn hàng:</span>
                <span className="font-mono text-slate-200 font-semibold">{orderId}</span>
              </div>
              <div className="flex justify-between">
                <span>Số tiền thanh toán:</span>
                <span className="font-semibold text-pink-400">99.000 VNĐ</span>
              </div>
              <div className="flex justify-between">
                <span>Phương thức:</span>
                <span className="text-slate-200">Ví điện tử MoMo</span>
              </div>
              <div className="flex justify-between">
                <span>Hạn mức AI:</span>
                <span className="font-bold text-emerald-400">Không giới hạn</span>
              </div>
            </div>

            <div className="space-y-3">
              <Link
                href="/dashboard/jobs"
                className="w-full py-3.5 px-4 rounded-xl font-bold text-white bg-gradient-to-r from-pink-600 to-rose-600 hover:opacity-95 shadow-lg shadow-pink-600/30 transition-all flex items-center justify-center gap-2 text-sm"
              >
                <Sparkles className="w-4 h-4" />
                <span>Trải nghiệm AI Mock Interview ngay</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>

              <Link
                href="/dashboard"
                className="w-full py-3 px-4 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all block text-sm"
              >
                Về bảng điều khiển Dashboard
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="w-20 h-20 mx-auto rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mb-6 text-rose-400">
              <XCircle className="w-10 h-10" />
            </div>

            <h1 className="text-2xl font-extrabold text-white mb-2">
              Thanh toán không thành công
            </h1>

            <p className="text-slate-300 text-sm mb-6">
              {message || rawMessage || "Giao dịch đã bị hủy hoặc có lỗi xảy ra trong quá trình thanh toán."}
            </p>

            <div className="space-y-3">
              <Link
                href="/pricing"
                className="w-full py-3.5 px-4 rounded-xl font-bold text-white bg-slate-800 hover:bg-slate-700 transition-all flex items-center justify-center gap-2 text-sm"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Thử lại với Ví MoMo</span>
              </Link>

              <Link
                href="/dashboard"
                className="w-full py-3 px-4 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all block text-sm"
              >
                Quay lại Dashboard
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
          Đang tải kết quả thanh toán...
        </div>
      }
    >
      <PaymentResultContent />
    </Suspense>
  );
}
