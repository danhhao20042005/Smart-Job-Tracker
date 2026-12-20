"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessageCircle, Send } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import type { ChatMessage, ConversationSummary } from "@/lib/types";
import { buildWebSocketUrl } from "@/lib/realtime";
import { formatDateTime } from "@/lib/utils";

interface ConversationResponse { items: ConversationSummary[]; total: number }
interface MessageResponse { items: ChatMessage[]; total: number; page: number; limit: number; total_pages: number }

export default function MessagesPage() {
  const { user, token } = useAuth();
  const { locale, pick } = useLanguage();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const conversationsQuery = useQuery({
    queryKey: ["chat-conversations"],
    queryFn: async () => (await apiClient.get<ConversationResponse>("/api/v1/chat/conversations")).data,
    enabled: !!user,
  });
  const conversations = useMemo(
    () => conversationsQuery.data?.items ?? [],
    [conversationsQuery.data?.items],
  );
  const effectiveActiveId = activeId === undefined ? (conversations[0]?.id ?? null) : activeId;

  const active = useMemo(
    () => conversations.find((item) => item.id === effectiveActiveId) ?? null,
    [effectiveActiveId, conversations],
  );
  const messagesQuery = useQuery({
    queryKey: ["chat-messages", effectiveActiveId],
    queryFn: async () => (await apiClient.get<MessageResponse>(
      `/api/v1/chat/conversations/${effectiveActiveId}/messages`,
      { params: { page: 1, limit: 100 } },
    )).data,
    enabled: !!effectiveActiveId,
  });
  const messages = useMemo(
    () => messagesQuery.data?.items ?? [],
    [messagesQuery.data?.items],
  );

  useEffect(() => {
    if (!token) return;
    const endpoint = buildWebSocketUrl(token);
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let heartbeat: number | undefined;
    let disposed = false;
    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(endpoint);
      socket.onopen = () => { heartbeat = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send("ping"), 30000); };
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as { type?: string; message?: ChatMessage };
          if (data.type === "invitation.created") void queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
          if (data.type === "message.created") {
            void queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            if (data.message?.conversation_id === effectiveActiveId) {
              void queryClient.invalidateQueries({ queryKey: ["chat-messages", effectiveActiveId] });
            }
          }
        } catch { /* Ignore malformed frames. */ }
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
  }, [effectiveActiveId, queryClient, token]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!effectiveActiveId || !content || sending) return;
    setSending(true);
    setSendError("");
    try {
      const response = await apiClient.post<ChatMessage>(`/api/v1/chat/conversations/${effectiveActiveId}/messages`, { content });
      queryClient.setQueryData<MessageResponse>(["chat-messages", effectiveActiveId], (previous) => previous
        ? { ...previous, items: [...previous.items.filter((item) => item.id !== response.data.id), response.data] }
        : { items: [response.data], total: 1, page: 1, limit: 100, total_pages: 1 });
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
    } catch (error: unknown) {
      const apiError = error as { response?: { data?: { detail?: string } } };
      setSendError(apiError.response?.data?.detail || pick("Không thể gửi tin nhắn của bạn.", "Could not send your message."));
    } finally { setSending(false); }
  };

  if (!user) return null;
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">
          {pick("Tin nhắn", "Messages")}
        </p>
        <h1 className="mt-1 text-3xl font-bold">
          {pick("Cuộc trò chuyện của bạn", "Your conversations")}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {pick(
            "Trao đổi trực tiếp giữa ứng viên và nhà tuyển dụng sau khi có lời mời phỏng vấn.",
            "Talk with candidates and recruiters after an interview invitation."
          )}
        </p>
      </header>
      <section className="grid min-h-[38rem] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-sm md:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className={`border-b border-[var(--color-border)] md:border-b-0 md:border-r ${active && "hidden md:block"}`}>
          <div className="border-b border-[var(--color-border)] px-4 py-4">
            <h2 className="font-semibold">{pick("Hội thoại", "Conversations")}</h2>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {conversations.length} {pick("đang hoạt động", "active")}
            </p>
          </div>
          {conversationsQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-indigo-700" /></div>
          ) : conversations.length ? (
            <div className="max-h-[35rem] overflow-y-auto">
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => setActiveId(conversation.id)}
                  className={`w-full border-b border-slate-100 px-4 py-4 text-left transition-colors hover:bg-slate-50 ${
                    conversation.id === effectiveActiveId ? "bg-indigo-50" : ""
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{conversation.participant_name}</span>
                    {conversation.unread_count > 0 && (
                      <span className="rounded-full bg-indigo-700 px-2 py-0.5 text-[10px] font-bold text-white">
                        {conversation.unread_count}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block truncate text-xs text-slate-500">
                    {conversation.position_title} · {conversation.company_name}
                  </span>
                  <span className="mt-2 block truncate text-xs text-slate-600">
                    {conversation.last_message ||
                      pick("Lời mời phỏng vấn đã được gửi. Hãy bắt đầu trò chuyện.", "Interview invitation sent. Start the conversation.")}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <MessageCircle className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium">{pick("Chưa có hội thoại nào", "No conversations yet")}</p>
              <p className="mt-1 text-xs text-slate-500">
                {pick(
                  "Hội thoại sẽ tự động tạo khi nhà tuyển dụng gửi lời mời phỏng vấn.",
                  "A conversation starts when a recruiter sends an interview invitation."
                )}
              </p>
            </div>
          )}
        </aside>

        <div className={`${active ? "flex" : "hidden md:flex"} min-h-[38rem] min-w-0 flex-col`}>
          {active ? (
            <>
              <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="rounded-lg p-2 hover:bg-slate-100 md:hidden"
                  aria-label={pick("Quay lại danh sách hội thoại", "Back to conversations")}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{active.participant_name}</h2>
                  <p className="truncate text-xs text-slate-500">
                    {active.position_title} · {active.company_name}
                  </p>
                </div>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-6">
                {messagesQuery.isLoading ? (
                  <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-indigo-700" /></div>
                ) : messages.length ? (
                  messages.map((message) => {
                    const mine = message.sender_id === user.id;
                    return (
                      <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[70%] ${mine ? "rounded-br-md bg-indigo-700 text-white" : "rounded-bl-md border border-slate-200 bg-white text-slate-800"}`}>
                          <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
                          <p className={`mt-1 text-right text-[10px] ${mine ? "text-indigo-100" : "text-slate-400"}`}>
                            {formatDateTime(message.created_at, locale)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                    <MessageCircle className="h-9 w-9 text-slate-300" />
                    <p className="mt-3 text-sm font-medium">{pick("Bắt đầu cuộc trò chuyện", "Start the conversation")}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {pick("Gửi tin nhắn để trao đổi về lịch phỏng vấn hoặc các bước tiếp theo.", "Send a message about the interview or next steps.")}
                    </p>
                  </div>
                )}
                <div ref={endRef} />
              </div>
              <form onSubmit={(event) => void sendMessage(event)} className="border-t border-[var(--color-border)] bg-white p-3 sm:p-4">
                {sendError && <p className="mb-2 text-xs text-rose-700">{sendError}</p>}
                <div className="flex items-end gap-2">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    rows={1}
                    maxLength={5000}
                    placeholder={pick("Nhập tin nhắn…", "Write a message…")}
                    className="input max-h-32 min-h-11 flex-1 resize-y"
                  />
                  <button type="submit" disabled={!draft.trim() || sending} className="btn btn-primary h-11 shrink-0 px-4">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span className="hidden sm:inline">{pick("Gửi", "Send")}</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="hidden flex-1 flex-col items-center justify-center text-center md:flex">
              <MessageCircle className="h-12 w-12 text-slate-300" />
              <h2 className="mt-4 font-semibold">{pick("Chọn một cuộc hội thoại", "Select a conversation")}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {pick("Nội dung tin nhắn sẽ hiển thị tại đây.", "Your messages will appear here.")}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
