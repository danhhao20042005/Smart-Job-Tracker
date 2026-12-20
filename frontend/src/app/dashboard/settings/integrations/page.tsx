"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, ExternalLink, Loader2, RefreshCw, Unplug } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { UserRole } from "@/lib/types";

interface CalendarStatus { connected: boolean; sync_enabled: boolean }
interface SyncResult { pulled: number; pushed: number; removed: number }

export default function IntegrationsPage() {
  const { user } = useAuth();
  const { pick } = useLanguage();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [googleParam] = useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("google");
    }
    return null;
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const statusQuery = useQuery({
    queryKey: ["google-calendar-status"],
    queryFn: async () => (await apiClient.get<CalendarStatus>("/api/v1/calendar/google/status")).data,
    enabled: user?.role === UserRole.CANDIDATE,
  });

  const status = statusQuery.data;
  const loading = statusQuery.isLoading;
  const queryError = statusQuery.error
    ? ((statusQuery.error as { response?: { data?: { detail?: string } } }).response?.data?.detail
      || pick("Không thể tải trạng thái tích hợp.", "Could not load integration status."))
    : "";

  const connect = async () => {
    setSaving(true); setError("");
    try {
      const response = await apiClient.get<{ url: string }>("/api/v1/calendar/google/auth-url");
      window.location.href = response.data.url;
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể bắt đầu đăng nhập Google.", "Could not start Google sign-in."));
      setSaving(false);
    }
  };

  const syncNow = async () => {
    setSyncing(true); setError(""); setNotice("");
    try {
      const response = await apiClient.post<SyncResult>("/api/v1/calendar/google/sync");
      const { pulled, pushed, removed } = response.data;
      setNotice(
        pick(
          `Đồng bộ hai chiều hoàn tất: đẩy lên ${pushed}, cập nhật ${pulled}, gỡ bỏ ${removed}.`,
          `Two-way sync complete: ${pushed} pushed, ${pulled} updated, ${removed} removed.`
        )
      );
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể đồng bộ Lịch Google.", "Could not synchronize Google Calendar."));
    } finally { setSyncing(false); }
  };

  const disconnect = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      await apiClient.delete("/api/v1/calendar/google/connection");
      queryClient.setQueryData<CalendarStatus>(["google-calendar-status"], { connected: false, sync_enabled: false });
      setNotice(pick("Đã ngắt kết nối Google Calendar.", "Google Calendar has been disconnected."));
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể ngắt kết nối Google Calendar.", "Could not disconnect Google Calendar."));
    } finally { setSaving(false); }
  };

  if (!user || user.role !== UserRole.CANDIDATE) return null;

  const paramError =
    googleParam === "error"
      ? pick("Không thể kết nối Google Calendar. Vui lòng thử lại.", "Google Calendar could not be connected. Please try again.")
      : "";
  const paramNotice =
    googleParam === "connected"
      ? pick(
          "Đã kết nối Google Calendar. Lịch phỏng vấn mới sẽ tự động được đồng bộ.",
          "Google Calendar is connected. New interview dates will sync automatically."
        )
      : "";

  const displayError = error || queryError || paramError;
  const displayNotice = notice || paramNotice;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">
          {pick("Tích hợp", "Integrations")}
        </p>
        <h1 className="mt-1 text-3xl font-bold">
          {pick("Ứng dụng đã kết nối", "Connected apps")}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {pick(
            "Kết nối lịch của bạn để luôn đồng bộ các buổi phỏng vấn tự động.",
            "Connect your calendar to keep interview dates in sync."
          )}
        </p>
      </header>
      {displayError && (
        <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">
          {displayError}
        </div>
      )}
      {displayNotice && (
        <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
          {displayNotice}
        </div>
      )}
      <section className="card space-y-5">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
            <CalendarDays className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Google Calendar</h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {pick(
                "Các lịch phỏng vấn bạn thêm hoặc chỉnh sửa trong Smart Job Tracker sẽ tự động được tạo, cập nhật hoặc xóa trên Google Calendar chính của bạn.",
                "Interview dates you add or change in Smart Job Tracker will be created, updated, or removed in your primary Google Calendar."
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-border)] p-3 text-sm">
          <span className={`h-2.5 w-2.5 rounded-full ${status?.connected ? "bg-emerald-500" : "bg-slate-400"}`} />
          <span>
            {loading
              ? pick("Đang kiểm tra kết nối…", "Checking connection…")
              : status?.connected
              ? pick("Đã kết nối · tự động đồng bộ đang bật", "Connected · automatic sync enabled")
              : pick("Chưa kết nối", "Not connected")}
          </span>
          {status?.connected && <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-600" />}
        </div>
        {status?.connected ? (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={syncing || saving} onClick={() => void syncNow()}>
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {pick("Đồng bộ ngay", "Sync now")}
            </button>
            <button type="button" className="btn btn-ghost border border-[var(--color-border)]" disabled={saving || syncing} onClick={() => void disconnect()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />}
              {pick("Ngắt kết nối Google Calendar", "Disconnect Google Calendar")}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" disabled={saving || loading} onClick={() => void connect()}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
            {pick("Kết nối Google Calendar", "Connect Google Calendar")}
          </button>
        )}
      </section>
    </div>
  );
}
