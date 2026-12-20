"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, CircleDollarSign, Crown, Loader2, ShieldAlert, XCircle } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";

type PaymentState = "loading" | "success" | "pending" | "failed";
interface Confirmation { status: PaymentState; plan?: string; credits?: number; message?: string }

function PaymentResultContent() {
  const params = useSearchParams();
  const { refreshUser } = useAuth();
  const { pick } = useLanguage();
  const orderId = params.get("orderId") || params.get("order_id") || "";
  const resultCode = params.get("resultCode");
  const rawMessage = params.get("message") || "";
  const [state, setState] = useState<PaymentState>("loading");
  const [plan, setPlan] = useState("");
  const [credits, setCredits] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const creditPurchase = plan === "CREDIT_PACK_10";

  useEffect(() => {
    let active = true;
    async function confirmPayment() {
      if (!orderId) {
        setState("failed");
        setMessage(pick("Không tìm thấy mã đơn thanh toán.", "Could not find the payment order."));
        return;
      }
      try {
        const response = await apiClient.post<Confirmation>("/api/v1/payment/momo/confirm-return", null, {
          params: { order_id: orderId, result_code: resultCode === null ? 0 : Number(resultCode) },
        });
        if (!active) return;
        setState(response.data.status);
        setPlan(response.data.plan || "");
        setCredits(response.data.credits ?? null);
        setMessage(response.data.message || "");
        if (response.data.status === "success") await refreshUser();
      } catch {
        if (active) {
          setState("failed");
          setMessage(
            rawMessage ||
              pick("Không thể xác minh giao dịch này với MoMo.", "Could not verify this payment with MoMo.")
          );
        }
      }
    }
    void confirmPayment();
    return () => { active = false; };
  }, [orderId, resultCode, rawMessage, refreshUser, pick]);

  if (state === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 text-slate-700">
        <Loader2 className="mb-4 h-10 w-10 animate-spin text-indigo-600" />
        <p className="font-medium">
          {pick("Đang kiểm tra trạng thái thanh toán với MoMo…", "Checking payment status with MoMo…")}
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        {state === "success" ? (
          <>
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              {creditPurchase ? <CircleDollarSign className="h-9 w-9" /> : <CheckCircle2 className="h-9 w-9" />}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              {creditPurchase ? (
                pick("Lượt mở khóa nhà tuyển dụng", "Recruiter credits")
              ) : (
                <>
                  <Crown className="h-3.5 w-3.5" />
                  {pick("Thành viên PRO", "PRO membership")}
                </>
              )}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold">
              {pick("Thanh toán thành công", "Payment confirmed")}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {creditPurchase
                ? pick(
                    `Đã cộng 10 lượt mở khóa${credits !== null ? ` · Hiện có ${credits} lượt` : ""}.`,
                    `10 credits have been added${credits !== null ? ` · ${credits} available` : ""}.`
                  )
                : pick("Tài khoản của bạn đã được nâng cấp lên gói PRO.", "Your account is now on the PRO plan.")}
            </p>
            <div className="my-6 space-y-2 rounded-xl bg-slate-50 p-4 text-left text-xs text-slate-600">
              <div className="flex justify-between gap-3">
                <span>{pick("Mã đơn hàng", "Order")}</span>
                <span className="break-all font-mono text-slate-800">{orderId}</span>
              </div>
              <div className="flex justify-between">
                <span>{pick("Số tiền", "Amount")}</span>
                <span className="font-semibold text-slate-800">
                  {creditPurchase ? "199.000 VNĐ" : "99.000 VNĐ"}
                </span>
              </div>
              {message && <p>{message}</p>}
            </div>
            <Link
              href={creditPurchase ? "/recruiter/talent-pool" : "/dashboard/jobs"}
              className="btn btn-primary w-full"
            >
              {creditPurchase
                ? pick("Quay lại Kho Ứng Viên", "Return to Talent Pool")
                : pick("Tiếp tục vào bảng điều khiển", "Continue to dashboard")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        ) : state === "pending" ? (
          <>
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-700">
              <ShieldAlert className="h-9 w-9" />
            </div>
            <h1 className="text-2xl font-extrabold">
              {pick("Giao dịch đang được xử lý", "Payment is processing")}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {message ||
                pick(
                  "MoMo chưa xác nhận hoàn tất giao dịch này. Tài khoản của bạn sẽ tự động cập nhật ngay khi có xác nhận.",
                  "MoMo has not confirmed this payment yet. Your account will update after confirmation."
                )}
            </p>
            <p className="mt-4 break-all rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-700">{orderId}</p>
            <Link href="/dashboard" className="btn btn-ghost mt-5 w-full">
              {pick("Quay lại bảng điều khiển", "Back to dashboard")}
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-rose-700">
              <XCircle className="h-9 w-9" />
            </div>
            <h1 className="text-2xl font-extrabold">
              {pick("Thanh toán chưa hoàn tất", "Payment not completed")}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {message ||
                rawMessage ||
                pick(
                  "Giao dịch đã bị hủy hoặc không thể xác minh.",
                  "The transaction was canceled or could not be verified."
                )}
            </p>
            <Link href="/dashboard" className="btn btn-ghost mt-6 w-full">
              {pick("Quay lại bảng điều khiển", "Back to dashboard")}
            </Link>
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
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      }
    >
      <PaymentResultContent />
    </Suspense>
  );
}
