"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";
import type { AnalyticsOverviewResponse } from "@/lib/types";
import { getStatusColor, getStatusLabel, formatDate } from "@/lib/utils";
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
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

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
        <p className="text-sm">Đang nạp dữ liệu thống kê...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card text-center py-12">
        <p className="text-rose-700 mb-2 font-medium">Không thể tải dữ liệu phân tích</p>
        <p className="text-xs text-[var(--color-text-muted)]">
          Vui lòng kiểm tra lại kết nối với API backend.
        </p>
      </div>
    );
  }

  const statusData = Object.entries(data.status_counts || {}).map(
    ([statusKey, count]) => ({
      name: getStatusLabel(statusKey),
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
    return `${Math.floor(hours / 24)} ngày`;
  }

  const statCards = [
    {
      title: "Tổng số đơn",
      value: data.total_applications,
      icon: Briefcase,
      borderClass: "stat-card-indigo",
      iconColor: "text-indigo-700",
      bgColor: "bg-indigo-500/10",
      description: "Tổng hồ sơ đã tạo",
    },
    {
      title: "Đang phỏng vấn",
      value: data.status_counts?.INTERVIEWING || 0,
      icon: Users,
      borderClass: "stat-card-amber",
      iconColor: "text-amber-700",
      bgColor: "bg-amber-500/10",
      description: "Cơ hội đang trao đổi",
    },
    {
      title: "Nhận Offer",
      value: data.status_counts?.OFFERED || 0,
      icon: Award,
      borderClass: "stat-card-emerald",
      iconColor: "text-emerald-700",
      bgColor: "bg-emerald-500/10",
      description: "Thành công đạt mục tiêu",
    },
    {
      title: "Tỷ lệ vào phỏng vấn",
      value: `${(data.interview_rate * 100).toFixed(1)}%`,
      icon: TrendingUp,
      borderClass: "stat-card-violet",
      iconColor: "text-violet-700",
      bgColor: "bg-violet-500/10",
      description: "Tỷ lệ chuyển đổi hồ sơ",
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Tổng quan chiến dịch tìm việc
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Theo dõi hiệu suất ứng tuyển, trạng thái vòng phỏng vấn và phản hồi tuyển dụng.
          </p>
        </div>

        <Link
          href="/dashboard/jobs"
          className="btn btn-primary self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          Thêm đơn ứng tuyển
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

      {/* Analytics Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Doughnut / Pie Chart */}
        <div className="card lg:col-span-1 flex flex-col">
          <h2 className="text-base font-semibold mb-1 text-[var(--color-text-primary)]">
            Phân bố trạng thái
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mb-4">
            Tỷ lệ đơn theo từng chặng tuyển dụng
          </p>

          <div className="h-64 w-full flex items-center justify-center">
            {mounted && data.total_applications > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-surface)",
                      borderColor: "var(--color-border)",
                      borderRadius: "8px",
                      color: "var(--color-text-primary)",
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: "var(--color-text-primary)" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-[var(--color-text-muted)]">Chưa có dữ liệu thống kê</p>
            )}
          </div>

          {/* Status indicators */}
          <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-[var(--color-border)]">
            {statusData.map((s) => (
              <div key={s.key} className="flex items-center gap-2 text-xs">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: s.fill }}
                />
                <span className="text-[var(--color-text-secondary)] truncate">
                  {s.name}:
                </span>
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {s.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bar Chart */}
        <div className="card lg:col-span-2 flex flex-col">
          <h2 className="text-base font-semibold mb-1 text-[var(--color-text-primary)]">
            Chi tiết số lượng ứng tuyển
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mb-4">
            Biểu đồ cột trực quan theo từng tiến trình
          </p>

          <div className="h-72 w-full">
            {mounted && data.total_applications > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--color-border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    stroke="var(--color-text-muted)"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="var(--color-text-muted)"
                    fontSize={11}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-surface)",
                      borderColor: "var(--color-border)",
                      borderRadius: "8px",
                      color: "var(--color-text-primary)",
                      fontSize: "12px",
                    }}
                    cursor={{ fill: "rgba(255, 255, 255, 0.03)" }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {statusData.map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--color-text-muted)]">
                Chưa có dữ liệu ứng tuyển
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Applications Section */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Đơn ứng tuyển gần đây
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              5 hồ sơ được cập nhật mới nhất
            </p>
          </div>

          <Link
            href="/dashboard/jobs"
            className="text-xs font-medium text-indigo-700 hover:text-indigo-700 flex items-center gap-1 transition-colors"
          >
            Xem tất cả
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.recent_applications && data.recent_applications.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] uppercase">
                  <th className="py-3 px-4">Công ty</th>
                  <th className="py-3 px-4">Vị trí</th>
                  <th className="py-3 px-4">Mức lương</th>
                  <th className="py-3 px-4">Ngày tạo</th>
                  <th className="py-3 px-4">Trạng thái</th>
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
                      {job.salary_range || "Thoả thuận"}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--color-text-muted)] text-xs">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                          {formatDate(job.created_at)}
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
                      <span
                        className={`badge ${getStatusColor(job.status)}`}
                      >
                        {getStatusLabel(job.status)}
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
              Bạn chưa có đơn ứng tuyển nào được ghi lại.
            </p>
            <Link href="/dashboard/jobs" className="btn btn-primary text-xs py-2">
              <Plus className="w-3.5 h-3.5" />
              Tạo đơn ứng tuyển đầu tiên
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
