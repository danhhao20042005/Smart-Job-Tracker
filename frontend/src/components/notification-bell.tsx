"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Loader2, MessageCircle } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import type { AppNotification } from "@/lib/types";
import { buildWebSocketUrl } from "@/lib/realtime";
import { formatDateTime } from "@/lib/utils";

interface NotificationResponse {
  items: AppNotification[];
  unread_count: number;
}

interface RealtimeEvent {
  type: string;
  notification?: AppNotification;
}

export function NotificationBell() {
  const { token } = useAuth();
  const { locale, pick } = useLanguage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ["notifications", token],
    queryFn: async () => (await apiClient.get<NotificationResponse>("/api/v1/notifications")).data,
    enabled: !!token,
  });

  const items = notificationsQuery.data?.items ?? [];
  const unread = notificationsQuery.data?.unread_count ?? 0;
  const loading = notificationsQuery.isLoading;

  useEffect(() => {
    if (!token) return;
    const wsUrl = buildWebSocketUrl(token);
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let heartbeat: number | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(wsUrl);
      socket.onopen = () => {
        heartbeat = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send("ping"), 30000);
      };
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as RealtimeEvent;
          if (!payload.notification) return;
          const incoming = payload.notification;
          queryClient.setQueryData<NotificationResponse>(["notifications", token], (previous) => {
            const existing = previous?.items ?? [];
            const alreadyPresent = existing.some((item) => item.id === incoming.id);
            const nextItems = [incoming, ...existing.filter((item) => item.id !== incoming.id)].slice(0, 30);
            const nextUnread = (previous?.unread_count ?? 0) + (!alreadyPresent && !incoming.is_read ? 1 : 0);
            return { items: nextItems, unread_count: nextUnread };
          });
        } catch {
          // Ignore malformed or keepalive frames.
        }
      };
      socket.onclose = () => {
        if (heartbeat) window.clearInterval(heartbeat);
        if (!disposed) timer = window.setTimeout(connect, 2500);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      disposed = true;
      if (timer) window.clearTimeout(timer);
      if (heartbeat) window.clearInterval(heartbeat);
      socket?.close();
    };
  }, [queryClient, token]);

  const markAllRead = async () => {
    await apiClient.patch("/api/v1/notifications/read-all");
    queryClient.setQueryData<NotificationResponse>(["notifications", token], (previous) => ({
      items: (previous?.items ?? []).map((item) => ({ ...item, is_read: true })),
      unread_count: 0,
    }));
  };

  const openNotification = async (item: AppNotification) => {
    if (!item.is_read) {
      await apiClient.patch(`/api/v1/notifications/${item.id}/read`);
      queryClient.setQueryData<NotificationResponse>(["notifications", token], (previous) => ({
        items: (previous?.items ?? []).map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)),
        unread_count: Math.max(0, (previous?.unread_count ?? 0) - 1),
      }));
    }
    setOpen(false);
    if (item.type === "MESSAGE" || item.type === "INVITATION") router.push("/dashboard/messages");
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void notificationsQuery.refetch();
        }}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-slate-100"
        aria-label={pick(
          `Thông báo${unread ? `, ${unread} chưa đọc` : ""}`,
          `Notifications${unread ? `, ${unread} unread` : ""}`
        )}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
            <h2 className="text-sm font-semibold">{pick("Thông báo", "Notifications")}</h2>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={!unread}
              className="inline-flex items-center gap-1 text-xs text-indigo-700 disabled:text-slate-400"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {pick("Đánh dấu đã đọc hết", "Mark all read")}
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center p-8 text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : items.length ? (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openNotification(item)}
                  className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${
                    item.is_read ? "" : "bg-indigo-50/60"
                  }`}
                >
                  <span className="mt-0.5 rounded-full bg-indigo-100 p-2 text-indigo-700">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{item.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-600">{item.message}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">
                      {formatDateTime(item.created_at, locale)}
                    </span>
                  </span>
                  {!item.is_read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                </button>
              ))
            ) : (
              <p className="p-8 text-center text-sm text-slate-500">
                {pick("Chưa có thông báo nào.", "No notifications yet.")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
