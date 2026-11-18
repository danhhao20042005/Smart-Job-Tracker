"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import {
  Briefcase,
  LayoutDashboard,
  ListTodo,
  LogOut,
  User,
  Loader2,
  Crown,
  Sparkles,
} from "lucide-react";
import { UserTier } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <div className="flex flex-col items-center gap-3 text-[var(--color-text-secondary)]">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          <p className="text-sm">Đang tải ứng dụng...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const navItems = [
    {
      label: "Tổng quan",
      href: "/dashboard",
      icon: LayoutDashboard,
      active: pathname === "/dashboard",
    },
    {
      label: "Đơn ứng tuyển",
      href: "/dashboard/jobs",
      icon: ListTodo,
      active: pathname.startsWith("/dashboard/jobs"),
    },
    {
      label: "Nâng cấp PRO (MoMo)",
      href: "/pricing",
      icon: Crown,
      active: pathname === "/pricing",
    },
  ];

  return (
    <div className="min-h-screen flex bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col justify-between shrink-0">
        <div>
          {/* Logo Brand */}
          <div className="p-6 flex items-center gap-3 border-b border-[var(--color-border)]">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="font-bold text-base tracking-tight leading-tight">JobTracker</h2>
              <span className="text-xs text-[var(--color-text-muted)]">Smart Career Hub</span>
            </div>
          </div>

          {/* Nav links */}
          <nav className="p-4 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200",
                    item.active
                      ? "bg-indigo-600/15 text-indigo-400 border border-indigo-500/30"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Info & Logout bottom */}
        <div className="p-4 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-3 mb-3 px-2 py-1">
            <div className="w-9 h-9 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 font-semibold text-sm">
              {user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar_url}
                  alt={user.full_name}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <User className="w-4 h-4" />
              )}
            </div>
            <div className="overflow-hidden flex-1">
              <p className="text-sm font-semibold truncate leading-tight">{user.full_name}</p>
              <p className="text-xs text-[var(--color-text-muted)] truncate">{user.email}</p>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full btn btn-ghost justify-start text-xs py-2 text-rose-400/90 hover:text-rose-400 hover:bg-rose-500/10 border-transparent hover:border-rose-500/20"
          >
            <LogOut className="w-3.5 h-3.5 mr-1" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-[var(--color-border)] px-8 flex items-center justify-between bg-[var(--color-surface)]/40 backdrop-blur-md sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
            <span>Bảng điều khiển</span>
            <span>/</span>
            <span className="text-[var(--color-text-primary)] font-medium">
              {pathname === "/dashboard/jobs" ? "Đơn ứng tuyển" : "Tổng quan"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {user.tier === UserTier.PRO ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-pink-500/15 text-pink-400 border border-pink-500/30">
                <Crown className="w-3.5 h-3.5 fill-pink-400" />
                Gói PRO (Không giới hạn)
              </span>
            ) : (
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700 hover:border-pink-500/50 hover:text-pink-300 transition-all"
              >
                <Sparkles className="w-3 h-3 text-pink-400" />
                Free: {user.ai_usage_count || 0}/5 AI
                <span className="text-pink-400 font-semibold ml-1">Nâng cấp PRO →</span>
              </Link>
            )}

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Sẵn sàng kết nối
            </span>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
