"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Briefcase, Mail, Lock, Loader2, ArrowRight } from "lucide-react";
import Link from "next/link";

interface LoginForm {
  email: string;
  password: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { pick } = useLanguage();
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loginSchema = useMemo(
    () =>
      z.object({
        email: z.string().email(pick("Email không hợp lệ", "Invalid email address")),
        password: z.string().min(6, pick("Mật khẩu tối thiểu 6 ký tự", "Password must be at least 6 characters")),
      }),
    [pick]
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setError("");
    setIsSubmitting(true);
    try {
      await login(data.email, data.password);
      router.push("/dashboard");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      setError(axiosErr.response?.data?.detail || pick("Đăng nhập thất bại", "Sign in failed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-8">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 mb-4">
            <Briefcase className="w-7 h-7 text-indigo-700" />
          </Link>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">
            {pick("Chào mừng trở lại", "Welcome back")}
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {pick("Đăng nhập vào Smart Job Tracker", "Sign in to Smart Job Tracker")}
          </p>
        </div>

        {/* Form */}
        <div className="card">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {error && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                <input
                  {...register("email")}
                  type="email"
                  placeholder="you@example.com"
                  className={`input pl-10 ${errors.email ? "input-error" : ""}`}
                />
              </div>
              {errors.email && (
                <p className="text-rose-700 text-xs mt-1">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                {pick("Mật khẩu", "Password")}
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                <input
                  {...register("password")}
                  type="password"
                  placeholder="••••••••"
                  className={`input pl-10 ${errors.password ? "input-error" : ""}`}
                />
              </div>
              {errors.password && (
                <p className="text-rose-700 text-xs mt-1">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary w-full py-2.5"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {pick("Đăng nhập", "Sign in")}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-[var(--color-text-secondary)]">
            {pick("Chưa có tài khoản?", "Don't have an account?")}{" "}
            <Link
              href="/register"
              className="text-indigo-700 hover:text-indigo-700 font-medium transition-colors"
            >
              {pick("Đăng ký ngay", "Sign up now")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
