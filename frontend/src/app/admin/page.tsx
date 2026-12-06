"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowUpRight, CircleDollarSign, Loader2, LogOut, Search,
  ShieldCheck, Users, UserRoundCheck,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { UserRole, type AdminOverview, type AdminPayment, type AdminUser, UserTier } from "@/lib/types";

interface UsersResponse { items: AdminUser[]; total: number; page: number; limit: number }
interface PaymentsResponse { items: AdminPayment[]; total: number; page: number; limit: number }

const money = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);
const shortMonth = (value: string) => {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("vi-VN", { month: "short" });
};

export default function AdminPage() {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
    else if (!isLoading && user && user.role !== UserRole.ADMIN) router.replace("/dashboard");
  }, [isLoading, user, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const overviewQuery = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => (await apiClient.get<AdminOverview>("/api/v1/admin/overview")).data,
    enabled: user?.role === UserRole.ADMIN,
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", query, page],
    queryFn: async () => (await apiClient.get<UsersResponse>("/api/v1/admin/users", { params: { search: query || undefined, page, limit: 10 } })).data,
    enabled: user?.role === UserRole.ADMIN,
  });
  const paymentsQuery = useQuery({
    queryKey: ["admin-payments"],
    queryFn: async () => (await apiClient.get<PaymentsResponse>("/api/v1/admin/payments", { params: { page: 1, limit: 10 } })).data,
    enabled: user?.role === UserRole.ADMIN,
  });
  const overview = overviewQuery.data;

  const updateUser = async (target: AdminUser, update: Partial<Pick<AdminUser, "role" | "is_active">>) => {
    setError("");
    try {
      await apiClient.patch(`/api/v1/admin/users/${target.id}`, update);
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Could not update this account.");
    }
  };

  if (isLoading || !user || user.role !== UserRole.ADMIN) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-indigo-700" /></div>;
  }

  const metrics = [
    { label: "Monthly revenue", value: money(overview?.monthly_revenue_vnd ?? 0), note: "Successful MoMo payments this month", icon: CircleDollarSign, color: "text-emerald-700 bg-emerald-50" },
    { label: "Total users", value: (overview?.total_users ?? 0).toLocaleString(), note: `${overview?.candidates ?? 0} candidates · ${overview?.recruiters ?? 0} recruiters`, icon: Users, color: "text-blue-700 bg-blue-50" },
    { label: "PRO users", value: (overview?.pro_users ?? 0).toLocaleString(), note: `${overview?.pro_conversion_rate ?? 0}% conversion`, icon: UserRoundCheck, color: "text-violet-700 bg-violet-50" },
    { label: "Gemini AI calls", value: (overview?.gemini_ai_calls ?? 0).toLocaleString(), note: "Recorded usage", icon: Activity, color: "text-amber-700 bg-amber-50" },
  ];

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-4 sm:px-6 lg:px-8"><div className="flex items-center gap-3"><span className="rounded-lg bg-indigo-100 p-2 text-indigo-700"><ShieldCheck className="h-5 w-5" /></span><div><p className="text-sm font-bold">Smart Job Tracker</p><p className="text-[11px] text-slate-500">System administration</p></div></div><div className="flex items-center gap-3"><span className="hidden text-sm text-slate-600 sm:block">{user.full_name}</span><button type="button" onClick={logout} className="btn btn-ghost text-sm"><LogOut className="h-4 w-4" />Sign out</button></div></div></header>
    <main className="mx-auto max-w-[90rem] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-700">Admin analytics</p><h1 className="mt-1 text-3xl font-bold">System overview</h1><p className="mt-1 text-sm text-slate-600">Monitor platform growth, payments and AI usage.</p></div><div className="text-xs text-slate-500">Updated {new Date().toLocaleDateString()}</div></div>
      {(error || overviewQuery.error || usersQuery.error || paymentsQuery.error) && <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{error || "Some admin data could not be loaded."}</div>}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => { const Icon = metric.icon; return <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-sm text-slate-500">{metric.label}</p><p className="mt-2 text-2xl font-bold">{overviewQuery.isLoading ? "—" : metric.value}</p></div><span className={`rounded-xl p-2.5 ${metric.color}`}><Icon className="h-5 w-5" /></span></div><p className="mt-3 text-xs text-slate-500">{metric.note}</p></article>; })}</section>

      <section className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-semibold">Revenue</h2><p className="text-xs text-slate-500">Successful MoMo payments, last six months</p></div><ArrowUpRight className="h-5 w-5 text-slate-400" /></div><div className="h-64">{overview && <ResponsiveContainer width="100%" height="100%"><AreaChart data={overview.revenue_trend.map((item) => ({ ...item, label: shortMonth(item.month) }))}><defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4f46e5" stopOpacity={0.25} /><stop offset="95%" stopColor="#4f46e5" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} /><YAxis tickFormatter={(value) => `${Math.round(value / 1000)}k`} tickLine={false} axisLine={false} width={50} /><Tooltip formatter={(value) => money(Number(value))} /><Area type="monotone" dataKey="value" name="Revenue" stroke="#4f46e5" strokeWidth={2.5} fill="url(#revenueFill)" /></AreaChart></ResponsiveContainer>}</div></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-semibold">User growth</h2><p className="text-xs text-slate-500">New accounts created each month</p></div><Users className="h-5 w-5 text-slate-400" /></div><div className="h-64">{overview && <ResponsiveContainer width="100%" height="100%"><BarChart data={overview.user_growth.map((item) => ({ ...item, label: shortMonth(item.month) }))}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} width={35} /><Tooltip /><Legend /><Bar dataKey="value" name="Users" fill="#0ea5e9" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer>}</div></article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-semibold">User management</h2><p className="text-xs text-slate-500">Assign roles and enable or disable accounts.</p></div><label className="relative block w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" className="input w-full pl-9" /></label></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Plan</th><th className="px-5 py-3">AI calls</th><th className="px-5 py-3">Credits</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{usersQuery.isLoading ? <tr><td colSpan={7} className="px-5 py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-700" /></td></tr> : usersQuery.data?.items.map((account) => <tr key={account.id} className="hover:bg-slate-50/70"><td className="px-5 py-3"><p className="font-medium">{account.full_name}</p><p className="text-xs text-slate-500">{account.email}</p></td><td className="px-5 py-3"><select aria-label={`Role for ${account.email}`} value={account.role} onChange={(event) => void updateUser(account, { role: event.target.value as UserRole })} className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"><option value={UserRole.CANDIDATE}>Candidate</option><option value={UserRole.RECRUITER}>Recruiter</option><option value={UserRole.ADMIN}>Admin</option></select></td><td className="px-5 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${account.tier === UserTier.PRO ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>{account.tier}</span></td><td className="px-5 py-3">{account.ai_usage_count}</td><td className="px-5 py-3">{account.recruiter_credits}</td><td className="px-5 py-3"><span className={`inline-flex items-center gap-1.5 text-xs ${account.is_active ? "text-emerald-700" : "text-rose-700"}`}><span className={`h-2 w-2 rounded-full ${account.is_active ? "bg-emerald-500" : "bg-rose-500"}`} />{account.is_active ? "Active" : "Disabled"}</span></td><td className="px-5 py-3"><button type="button" onClick={() => void updateUser(account, { is_active: !account.is_active })} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${account.is_active ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}>{account.is_active ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table></div>
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500"><span>{usersQuery.data?.total ?? 0} accounts</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-200 px-3 py-1.5 disabled:opacity-40">Previous</button><span className="px-2 py-1.5">Page {page}</span><button type="button" disabled={!usersQuery.data || page * usersQuery.data.limit >= usersQuery.data.total} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-200 px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-200 p-5"><h2 className="text-lg font-semibold">MoMo transaction history</h2><p className="text-xs text-slate-500">Latest payment and credit pack orders</p></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Account</th><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Date</th></tr></thead><tbody className="divide-y divide-slate-100">{paymentsQuery.isLoading ? <tr><td colSpan={6} className="px-5 py-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-700" /></td></tr> : paymentsQuery.data?.items.map((payment) => <tr key={payment.id}><td className="px-5 py-3 font-mono text-xs">{payment.momo_order_id}</td><td className="px-5 py-3">{payment.user_email}</td><td className="px-5 py-3">{payment.plan === "CREDIT_PACK_10" ? "10 credits" : payment.plan}</td><td className="px-5 py-3 font-medium">{money(payment.amount)}</td><td className="px-5 py-3"><span className={`rounded-full px-2 py-1 text-xs ${payment.status === "SUCCESS" ? "bg-emerald-50 text-emerald-700" : payment.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>{payment.status}</span></td><td className="px-5 py-3 text-xs text-slate-500">{new Date(payment.created_at).toLocaleString()}</td></tr>)}</tbody></table></div><div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">Showing {paymentsQuery.data?.items.length ?? 0} of {paymentsQuery.data?.total ?? 0} transactions</div></section>
    </main>
  </div>;
}
