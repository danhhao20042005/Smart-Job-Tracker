import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Locale } from "@/context/language-context";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateStr: string | null, locale: Locale = "vi"): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTime(dateStr: string | null, locale: Locale = "vi"): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleString(locale === "en" ? "en-US" : "vi-VN");
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    SAVED: "bg-slate-500/15 text-slate-400 border-slate-500/30",
    APPLIED: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    INTERVIEWING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    OFFERED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    REJECTED: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    INVITED: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  };
  return colors[status] || "bg-gray-500/15 text-gray-400 border-gray-500/30";
}

export function getStatusLabel(status: string, locale: Locale = "vi"): string {
  const labelsVi: Record<string, string> = {
    SAVED: "Đã lưu",
    APPLIED: "Đã nộp",
    INTERVIEWING: "Phỏng vấn",
    OFFERED: "Nhận Offer",
    REJECTED: "Từ chối",
    INVITED: "Được mời",
  };
  const labelsEn: Record<string, string> = {
    SAVED: "Saved",
    APPLIED: "Applied",
    INTERVIEWING: "Interviewing",
    OFFERED: "Offered",
    REJECTED: "Rejected",
    INVITED: "Invited",
  };
  const map = locale === "en" ? labelsEn : labelsVi;
  return map[status] || status;
}
