"use client";

import React from "react";
import { MagicCard } from "@/components/magicui/magic-card";
import { useI18n } from "@/components/i18n-provider";

const API_ROUTES = [
  { path: "/api/stack/health", method: "GET", badge: "text-emerald-400" },
  { path: "/api/llm/test", method: "POST", badge: "text-cyan-400" },
  { path: "/api/admin/explorer/tree", method: "GET (SUPER_ADMIN)", badge: "text-amber-300" },
  { path: "/api/admin/project-scan", method: "GET (SUPER_ADMIN)", badge: "text-amber-300" },
  { path: "/api/admin/users", method: "GET/POST/PATCH/DELETE", badge: "text-violet-300" },
  { path: "/api/admin/blacklist", method: "GET/POST/PATCH/DELETE", badge: "text-rose-300" },
];

export default function DashboardRoutesPage() {
  const { dict: t } = useI18n();
  return (
    <MagicCard className="p-5 space-y-4">
      <div>
        <h1 className="font-mono text-sm font-semibold text-zinc-100 dark:text-zinc-100">{t.routesTitle}</h1>
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">{t.routesDesc}</p>
      </div>
      <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/80 dark:bg-zinc-950/80 font-mono text-xs">
        {API_ROUTES.map((r) => (
          <div key={r.path} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="text-zinc-200 dark:text-zinc-200">{r.path}</span>
            <span className={r.badge}>{r.method}</span>
          </div>
        ))}
      </div>
    </MagicCard>
  );
}
