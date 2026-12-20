"use client";

import { Suspense, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import {
  Briefcase,
  LayoutDashboard,
  ListTodo,
  LogOut,
  User,
  Loader2,
  Crown,
  Bell,
  Search,
  MessageSquare,
  CalendarDays,
} from "lucide-react";
import { UserRole, UserTier } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/notification-bell";

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();
  const { pick } = useLanguage();

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
    if (!isLoading && user?.role === UserRole.ADMIN) router.replace("/admin");
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <div className="flex flex-col items-center gap-3 text-[var(--color-text-secondary)]">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--color-accent)]" />
          <p className="text-sm">{pick("Đang tải ứng dụng...", "Loading application...")}</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  if (user.role === UserRole.ADMIN) return null;

  const navItems = [
    { label: pick("Tổng quan", "Overview"), href: "/dashboard", icon: LayoutDashboard, active: pathname === "/dashboard" },
    { label: pick("Đơn ứng tuyển", "Applications"), href: "/dashboard/jobs", icon: ListTodo, active: pathname.startsWith("/dashboard/jobs") },
    { label: pick("Tin nhắn", "Messages"), href: "/dashboard/messages", icon: MessageSquare, active: pathname.startsWith("/dashboard/messages") },
    {
      label: user.role === UserRole.RECRUITER
        ? pick("Kho Ứng Viên", "Talent Pool")
        : pick("Thông báo & hồ sơ", "Notifications & Profile"),
      href: user.role === UserRole.RECRUITER ? "/recruiter/talent-pool" : "/dashboard/settings/notifications",
      icon: user.role === UserRole.RECRUITER ? Search : Bell,
      active: pathname.startsWith(user.role === UserRole.RECRUITER ? "/recruiter" : "/dashboard/settings/notifications"),
    },
    ...(user.role === UserRole.CANDIDATE
      ? [{ label: pick("Lịch Google", "Google Calendar"), href: "/dashboard/settings/integrations", icon: CalendarDays, active: pathname.startsWith("/dashboard/settings/integrations") }]
      : []),
    ...(user.role === UserRole.CANDIDATE
      ? [{ label: pick("Gói dịch vụ", "Pricing & Plans"), href: "/pricing", icon: Crown, active: pathname === "/pricing" }]
      : []),
  ];
  const pageTitle = navItems.find((item) => item.active)?.label || pick("Tổng quan", "Overview");

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-3" aria-label={pick("JobTracker, về tổng quan", "JobTracker, go to overview")}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[var(--color-accent)]">
        <Briefcase className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-sm font-bold leading-tight tracking-tight">JobTracker</span>
        <span className="block text-xs text-[var(--color-text-muted)]">
          {pick("Quản lý hành trình nghề nghiệp", "Manage your career journey")}
        </span>
      </span>
    </Link>
  );

  const userSummary = (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-600">
        {user.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar_url} alt={user.full_name} className="h-full w-full object-cover" />
        ) : (
          <User className="h-4 w-4" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.full_name}</p>
        <p className="truncate text-xs text-[var(--color-text-muted)]">{user.email}</p>
      </div>
    </div>
  );

  const linkClass = (active: boolean) => cn(
    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
    active
      ? "bg-blue-50 text-blue-800"
      : "text-[var(--color-text-secondary)] hover:bg-slate-50 hover:text-[var(--color-text-primary)]",
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[var(--color-border)] bg-white lg:flex">
        <div>
          <div className="border-b border-[var(--color-border)] px-5 py-5">{brand}</div>
          <nav aria-label={pick("Điều hướng chính", "Main navigation")} className="space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={linkClass(item.active)} aria-current={item.active ? "page" : undefined}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="space-y-4 border-t border-[var(--color-border)] p-4">
          {userSummary}
          <button onClick={logout} className="btn btn-ghost w-full justify-start text-sm">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {pick("Đăng xuất", "Sign out")}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-white">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden">{brand}</div>
              <div className="hidden items-center gap-2 text-sm text-[var(--color-text-muted)] lg:flex">
                <span>{pick("Bảng điều khiển", "Dashboard")}</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[var(--color-text-primary)]">{pageTitle}</span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <LanguageSwitcher />
              <NotificationBell />
              {user.tier === UserTier.PRO ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" /> {pick("Gói Pro", "Pro Plan")}
                </span>
              ) : user.role === UserRole.CANDIDATE ? (
                <Link href="/pricing" className="hidden items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-slate-50 sm:inline-flex">
                  <span>
                    {pick(
                      `${Math.max(0, 5 - (user.ai_usage_count || 0))}/5 lượt phân tích còn lại`,
                      `${Math.max(0, 5 - (user.ai_usage_count || 0))}/5 AI credits left`
                    )}
                  </span>
                  <span className="font-semibold text-[var(--color-accent)]">
                    {pick("Xem gói Pro", "Upgrade Pro")}
                  </span>
                </Link>
              ) : null}
              <button onClick={logout} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-slate-100 lg:hidden" aria-label={pick("Đăng xuất", "Sign out")}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <nav aria-label={pick("Điều hướng chính", "Main navigation")} className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={cn(linkClass(item.active), "shrink-0 whitespace-nowrap px-3 py-2 text-xs")} aria-current={item.active ? "page" : undefined}>
                  <Icon className="h-4 w-4" aria-hidden="true" />{item.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-bg)]" />}>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}
