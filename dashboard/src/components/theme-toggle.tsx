"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
      className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/90 px-2.5 font-mono text-xs text-zinc-200 transition hover:border-cyan-400/50 hover:text-cyan-300"
    >
      {isDark ? <Moon className="h-3.5 w-3.5 text-cyan-300" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
      <span>{isDark ? "DARK" : "LIGHT"}</span>
    </button>
  );
}
