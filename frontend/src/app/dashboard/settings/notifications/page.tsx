"use client";

import { useState } from "react";
import { Bell, Check, Copy, Loader2, Send, Briefcase } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import apiClient from "@/lib/api-client";
import { UserRole } from "@/lib/types";

interface LinkCode { code: string; expires_in_seconds: number; bot_username?: string | null }

export default function NotificationSettingsPage() {
  const { user, refreshUser } = useAuth();
  const [code, setCode] = useState<LinkCode | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const phoneNumber = phoneDraft ?? user?.phone_number ?? "";

  const updateSetting = async (setting: "is_open_to_work" | "telegram_notifications_enabled", value: boolean) => {
    setSaving(true); setError(""); setNotice("");
    try {
      await apiClient.patch("/api/v1/notifications/settings", { [setting]: value });
      await refreshUser();
      setNotice("Đã cập nhật cài đặt.");
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Không thể cập nhật cài đặt.");
    } finally { setSaving(false); }
  };

  const savePhoneNumber = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      await apiClient.patch("/api/v1/notifications/settings", { phone_number: phoneNumber.trim() || null });
      await refreshUser();
      setPhoneDraft(null);
      setNotice("Đã lưu số điện thoại vào hồ sơ riêng tư.");
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Không thể lưu số điện thoại.");
    } finally { setSaving(false); }
  };

  const createLinkCode = async () => {
    setLoading(true); setError(""); setNotice("");
    try {
      const response = await apiClient.post<LinkCode>("/api/v1/notifications/telegram/link-code");
      setCode(response.data);
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Không tạo được mã liên kết Telegram.");
    } finally { setLoading(false); }
  };

  const copyCode = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(`/start ${code.code}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (!user) return null;
  const botLink = code?.bot_username ? `https://t.me/${code.bot_username}?start=${code.code}` : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div><h1 className="text-2xl font-bold">Cài đặt hồ sơ & thông báo</h1><p className="mt-1 text-sm text-[var(--color-text-secondary)]">Quản lý khả năng hiển thị hồ sơ và nhắc lịch qua Telegram.</p></div>
      {error && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</div>}

      {user.role === UserRole.CANDIDATE && <section className="card space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3"><div className="mt-1 rounded-lg bg-emerald-500/10 p-2 text-emerald-700"><Briefcase className="h-5 w-5" /></div><div><h2 className="font-semibold">Sẵn sàng nhận cơ hội</h2><p className="mt-1 max-w-xl text-sm text-[var(--color-text-secondary)]">Bật Open to Work để recruiter tìm thấy hồ sơ ẩn danh, kỹ năng và kinh nghiệm của bạn. Email và số điện thoại không được chia sẻ.</p></div></div>
        <button disabled={saving} onClick={() => updateSetting("is_open_to_work", !user.is_open_to_work)} aria-pressed={user.is_open_to_work} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${user.is_open_to_work ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-800"}`}>{user.is_open_to_work ? "Đang bật" : "Đang tắt"}</button>
        </div>
        <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-end"><label className="flex-1 text-xs text-[var(--color-text-secondary)]">Số điện thoại riêng tư<input className="input mt-1 w-full" type="tel" maxLength={40} value={phoneNumber} onChange={(event) => setPhoneDraft(event.target.value)} placeholder="+84…" /></label><button type="button" className="btn btn-ghost border border-[var(--color-border)]" onClick={() => void savePhoneNumber()} disabled={saving}>Lưu số điện thoại</button></div>
      </section>}

      <section className="card space-y-4">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-sky-500/10 p-2 text-sky-700"><Send className="h-5 w-5" /></div><div><h2 className="font-semibold">Kết nối Telegram</h2><p className="mt-1 text-sm text-[var(--color-text-secondary)]">Nhận nhắc lịch phỏng vấn trước 24 giờ và 1 giờ, đồng thời tra cứu lịch bằng bot.</p></div></div>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-border)] p-3 text-sm">
          <span className={`h-2.5 w-2.5 rounded-full ${user.telegram_chat_id ? "bg-emerald-400" : "bg-slate-500"}`} />
          <span>{user.telegram_chat_id ? "Đã liên kết Telegram" : "Chưa liên kết Telegram"}</span>
          {user.telegram_chat_id && <span className="ml-auto text-xs text-[var(--color-text-muted)]">Chat ID được lưu riêng tư</span>}
        </div>
        {user.telegram_chat_id && <label className="flex items-center justify-between gap-4 rounded-lg border border-[var(--color-border)] p-3"><span className="flex items-center gap-2 text-sm"><Bell className="h-4 w-4 text-amber-700" />Nhắc lịch tự động</span><input type="checkbox" checked={user.telegram_notifications_enabled} disabled={saving} onChange={(event) => updateSetting("telegram_notifications_enabled", event.target.checked)} className="h-4 w-4 accent-indigo-500" /></label>}
        {!user.telegram_chat_id && <div className="space-y-3"><button onClick={createLinkCode} disabled={loading} className="btn btn-primary">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Tạo mã liên kết 5 phút</button>
          {code && <div className="space-y-3 rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4"><p className="text-sm">Mở bot{code.bot_username ? <> <a className="text-indigo-700 underline" href={botLink!} target="_blank" rel="noreferrer">@{code.bot_username}</a></> : " Telegram"} và gửi lệnh này trước khi hết hạn:</p><div className="flex items-center gap-2"><code className="flex-1 rounded-lg bg-slate-50 px-3 py-2 text-lg font-bold tracking-widest">/start {code.code}</code><button onClick={copyCode} className="btn btn-ghost px-3">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Đã sao chép" : "Sao chép"}</button></div><p className="text-xs text-[var(--color-text-muted)]">Mã hết hạn sau {Math.round(code.expires_in_seconds / 60)} phút. Sau khi bot xác nhận, tải lại trang để xem trạng thái.</p></div>}
        </div>}
      </section>
      <section className="card"><h2 className="font-semibold">Lệnh bot</h2><ul className="mt-2 space-y-1 text-sm text-[var(--color-text-secondary)]"><li><code>/upcoming</code> — lịch phỏng vấn trong 7 ngày.</li><li><code>/stats</code> — tổng số đơn, phỏng vấn và offer.</li></ul></section>
    </div>
  );
}
