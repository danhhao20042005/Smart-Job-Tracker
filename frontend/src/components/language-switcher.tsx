"use client";

import { Globe } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";

interface LanguageSwitcherProps {
  className?: string;
}

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, setLocale } = useLanguage();

  return (
    <div
      role="group"
      aria-label={locale === "vi" ? "Chọn ngôn ngữ" : "Select language"}
      className={cn(
        "inline-flex items-center rounded-lg border border-[var(--color-border)] bg-white p-0.5 text-xs font-semibold shadow-xs",
        className
      )}
    >
      <span className="flex items-center px-1.5 text-[var(--color-text-muted)]" aria-hidden="true">
        <Globe className="h-3.5 w-3.5" />
      </span>
      <button
        type="button"
        onClick={() => setLocale("vi")}
        aria-pressed={locale === "vi"}
        title="Tiếng Việt"
        className={cn(
          "rounded-md px-2 py-1 transition-colors cursor-pointer",
          locale === "vi"
            ? "bg-indigo-600 text-white"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        )}
      >
        VI
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        aria-pressed={locale === "en"}
        title="English"
        className={cn(
          "rounded-md px-2 py-1 transition-colors cursor-pointer",
          locale === "en"
            ? "bg-indigo-600 text-white"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        )}
      >
        EN
      </button>
    </div>
  );
}
