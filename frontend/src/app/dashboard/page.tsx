"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";
import type { AnalyticsOverviewResponse } from "@/lib/types";
import { getStatusColor, getStatusLabel, formatDate } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import {
  Briefcase,
  Users,
  Award,
  TrendingUp,
  ArrowUpRight,
  Plus,
  Loader2,
  Calendar,
  Building,
  Clock,
} from "lucide-react";

const DashboardCharts = dynamic(() => import("@/components/dashboard-charts"), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="card lg:col-span-1 h-80 animate-pulse bg-slate-100/60" />
      <div className="card lg:col-span-2 h-80 animate-pulse bg-slate-100/60" />
    </div>
  ),
});

const STATUS_COLORS: Record<string, string> = {
  SAVED: "#64748b",
  APPLIED: "#3b82f6",
  INTERVIEWING: "#f59e0b",
  OFFERED: "#10b981",
  REJECTED: "#ef4444",
};

const emptySubscribe = () => () => {};

export default function DashboardOverviewPage() {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [now] = useState(() => Date.now());
  const { locale, pick } = useLanguage();

  const { data, isLoading, error } = useQuery<AnalyticsOverviewResponse>({
    queryKey: ["analytics-overview"],
    queryFn: async () => {
      const res = await apiClient.get<AnalyticsOverviewResponse>(
        "/api/v1/analytics/overview"
      );
      return res.data;
    },
  });

  if (isLoading) {
    return (
      <div className="h-96 flex flex-col items-center justify-center gap-3 text-[var(--color-text-secondary)]">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
        <p className="text-sm">{pick("Đang nạp dữ liệu thống kê...", "Loading analytics...")}</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card text-center py-12">
        <p className="text-rose-700 mb-2 font-medium">
          {pick("Không thể tải dữ liệu phân tích", "Unable to load analytics data")}
        </p>
        <p className="text-xs text-[var(--color-text-muted)]">
          {pick("Vui lòng kiểm tra lại kết nối với máy chủ API.", "Please check your connection to the API server.")}
        </p>
      </div>
    );
  }

  const statusData = Object.entries(data.status_counts || {}).map(
    ([statusKey, count]) => ({
      name: getStatusLabel(statusKey, locale),
      key: statusKey,
      count: count,
      fill: STATUS_COLORS[statusKey] || "#8b5cf6",
    })
  );

  function getInterviewCountdown(interviewDate: string | null): string | null {
    if (!interviewDate) return null;
    const diff = new Date(interviewDate).getTime() - now;
    if (diff <= 0) return null;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return pick(`${days} ngày`, `${days}d`);
  }

  const statCards = [
    {
      title: pick("Tổng số đơn", "Total Applications"),
      value: data.total_applications,
      icon: Briefcase,
      borderClass: "stat-card-indigo",
      iconColor: "text-indigo-700",
      bgColor: "bg-indigo-500/10",
      description: pick("Tổng hồ sơ đã tạo", "Total profiles tracked"),
    },
    {
      title: pick("Đang phỏng vấn", "Interviewing"),
      value: data.status_counts?.INTERVIEWING || 0,
      icon: Users,
      borderClass: "stat-card-amber",
      iconColor: "text-amber-700",
      bgColor: "bg-amber-500/10",
      description: pick("Cơ hội đang trao đổi", "Active interview rounds"),
    },
    {
      title: pick("Nhận Offer", "Offers Received"),
      value: data.status_counts?.OFFERED || 0,
      icon: Award,
      borderClass: "stat-card-emerald",
      iconColor: "text-emerald-700",
      bgColor: "bg-emerald-500/10",
      description: pick("Thành công đạt mục tiêu", "Goals achieved"),
    },
    {
      title: pick("Tỷ lệ vào phỏng vấn", "Interview Rate"),
      value: `${(data.interview_rate * 100).toFixed(1)}%`,
      icon: TrendingUp,
      borderClass: "stat-card-violet",
      iconColor: "text-violet-700",
      bgColor: "bg-violet-500/10",
      description: pick("Tỷ lệ chuyển đổi hồ sơ", "Application conversion rate"),
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {pick("Tổng quan chiến dịch tìm việc", "Job Search Overview")}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {pick(
              "Theo dõi hiệu suất ứng tuyển, trạng thái vòng phỏng vấn và phản hồi tuyển dụng.",
              "Monitor application performance, interview stages, and recruiter responses."
            )}
          </p>
        </div>

        <Link
          href="/dashboard/jobs"
          className="btn btn-primary self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          {pick("Thêm đơn ứng tuyển", "Add application")}
        </Link>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className={`card stat-card ${card.borderClass} flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-[var(--color-text-secondary)]">
                  {card.title}
                </span>
                <div
                  className={`w-9 h-9 rounded-lg ${card.bgColor} flex items-center justify-center`}
                >
                  <Icon className={`w-5 h-5 ${card.iconColor}`} />
                </div>
              </div>

              <div>
                <div className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
                  {card.value}
                </div>
                <p className="text-xs text-[var(--color-text-muted)] mt-1">
                  {card.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Charts Section (lazy-loaded) */}
      <DashboardCharts
        statusData={statusData}
        totalApplications={data.total_applications}
        mounted={mounted}
      />

      {/* Recent Applications Section */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              {pick("Đơn ứng tuyển gần đây", "Recent Applications")}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {pick("5 hồ sơ được cập nhật mới nhất", "5 most recently updated applications")}
            </p>
          </div>

          <Link
            href="/dashboard/jobs"
            className="text-xs font-medium text-indigo-700 hover:text-indigo-700 flex items-center gap-1 transition-colors"
          >
            {pick("Xem tất cả", "View all")}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.recent_applications && data.recent_applications.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] uppercase">
                  <th className="py-3 px-4">{pick("Công ty", "Company")}</th>
                  <th className="py-3 px-4">{pick("Vị trí", "Position")}</th>
                  <th className="py-3 px-4">{pick("Mức lương", "Salary")}</th>
                  <th className="py-3 px-4">{pick("Ngày tạo", "Created")}</th>
                  <th className="py-3 px-4">{pick("Trạng thái", "Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {data.recent_applications.map((job) => (
                  <tr
                    key={job.id}
                    className="hover:bg-[var(--color-surface-hover)] transition-colors"
                  >
                    <td className="py-3.5 px-4 font-medium text-[var(--color-text-primary)] flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                        <Building className="w-3.5 h-3.5 text-indigo-700" />
                      </div>
                      <span className="truncate">{job.company_name}</span>
                    </td>
                    <td className="py-3.5 px-4 text-[var(--color-text-secondary)]">
                      {job.position_title}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--color-text-muted)] text-xs">
                      {job.salary_range || pick("Thỏa thuận", "Negotiable")}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--color-text-muted)] text-xs">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                          {formatDate(job.created_at, locale)}
                        </div>
                        {getInterviewCountdown(job.interview_date) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 border border-amber-500/30 w-fit">
                            <Clock className="w-2.5 h-2.5" />
                            {getInterviewCountdown(job.interview_date)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`badge ${getStatusColor(job.status)}`}>
                        {getStatusLabel(job.status, locale)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-10">
            <p className="text-sm text-[var(--color-text-secondary)] mb-3">
              {pick("Bạn chưa có đơn ứng tuyển nào được ghi lại.", "You haven't recorded any job applications yet.")}
            </p>
            <Link href="/dashboard/jobs" className="btn btn-primary text-xs py-2">
              <Plus className="w-3.5 h-3.5" />
              {pick("Tạo đơn ứng tuyển đầu tiên", "Create your first application")}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
