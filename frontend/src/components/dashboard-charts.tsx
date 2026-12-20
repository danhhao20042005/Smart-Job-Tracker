"use client";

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
import { useLanguage } from "@/context/language-context";

export interface ChartStatusItem {
  name: string;
  key: string;
  count: number;
  fill: string;
}

interface DashboardChartsProps {
  statusData: ChartStatusItem[];
  totalApplications: number;
  mounted: boolean;
}

export default function DashboardCharts({
  statusData,
  totalApplications,
  mounted,
}: DashboardChartsProps) {
  const { pick } = useLanguage();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Doughnut / Pie Chart */}
      <div className="card lg:col-span-1 flex flex-col">
        <h2 className="text-base font-semibold mb-1 text-[var(--color-text-primary)]">
          {pick("Phân bố trạng thái", "Status Distribution")}
        </h2>
        <p className="text-xs text-[var(--color-text-muted)] mb-4">
          {pick("Tỷ lệ đơn theo từng chặng tuyển dụng", "Applications by hiring stage")}
        </p>

        <div className="h-64 w-full flex items-center justify-center">
          {mounted && totalApplications > 0 ? (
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
            <p className="text-xs text-[var(--color-text-muted)]">
              {pick("Chưa có dữ liệu thống kê", "No statistics available yet")}
            </p>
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
          {pick("Chi tiết số lượng ứng tuyển", "Applications Breakdown")}
        </h2>
        <p className="text-xs text-[var(--color-text-muted)] mb-4">
          {pick("Biểu đồ cột trực quan theo từng tiến trình", "Visual breakdown across stages")}
        </p>

        <div className="h-72 w-full">
          {mounted && totalApplications > 0 ? (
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
                <Bar dataKey="count" name={pick("Số lượng", "Count")} radius={[6, 6, 0, 0]}>
                  {statusData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[var(--color-text-muted)]">
              {pick("Chưa có dữ liệu ứng tuyển", "No application data yet")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
