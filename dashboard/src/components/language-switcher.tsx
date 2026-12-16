"use client";

import React from "react";
import { Languages } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, toggleLocale, dict } = useI18n();
  const nextLabel = locale === "vi" ? "EN" : "VI";

  return (
    <div className={`flex shrink-0 items-center gap-1.5 ${className}`.trim()}>
      <NotificationBell />
      <ThemeToggle />
      <button
        type="button"
        onClick={toggleLocale}
        title={dict.localeSwitchTitle}
        aria-label={dict.localeSwitchTitle}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700/80 bg-zinc-900/90 px-2.5 font-mono text-xs text-zinc-200 transition hover:border-cyan-400/50 hover:text-cyan-300"
      >
        <Languages className="h-3.5 w-3.5 text-cyan-300" />
        <span className="uppercase">{locale}</span>
        <span className="text-zinc-500">→</span>
        <span className="text-cyan-300">{nextLabel}</span>
      </button>
    </div>
  );
}
