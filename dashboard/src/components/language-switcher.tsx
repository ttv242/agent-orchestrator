"use client";

import React from "react";
import { Languages } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, dict, toggleLocale } = useI18n();

  return (
    <button
      type="button"
      data-testid="language-switcher"
      data-locale={locale}
      onClick={toggleLocale}
      title={dict.localeSwitchTitle}
      aria-label={dict.localeSwitchTitle}
      className={`relative z-30 pointer-events-auto touch-manipulation select-none inline-flex min-h-10 items-center justify-between gap-2 rounded-xl border border-cyan-500/35 bg-zinc-900/95 px-3 py-2 font-mono text-xs font-semibold text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.12)] transition hover:border-cyan-400/60 hover:bg-zinc-800 hover:text-cyan-200 active:scale-[0.98] cursor-pointer ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <Languages className="h-3.5 w-3.5 text-cyan-400" />
        <span>{locale.toUpperCase()}</span>
      </span>
      <span className="text-[10px] text-zinc-400">
        {locale === "vi" ? "VI → EN" : "EN → VI"}
      </span>
    </button>
  );
}
