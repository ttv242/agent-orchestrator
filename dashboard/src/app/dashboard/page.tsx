"use client";

import React from "react";
import { Activity, Cpu, Server } from "lucide-react";
import { MagicCard } from "@/components/magicui/magic-card";
import { useI18n } from "@/components/i18n-provider";

export default function DashboardOverviewPage() {
  const { dict: t } = useI18n();
  const [healthLabel, setHealthLabel] = React.useState("CHECKING");
  const [latencyMs, setLatencyMs] = React.useState<number | null>(null);

  React.useEffect(() => {
    let active = true;
    const t0 = performance.now();
    fetch("/api/stack/health", { cache: "no-store" })
      .then(async (res) => {
        const dt = Math.round(performance.now() - t0);
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        setLatencyMs(dt);
        setHealthLabel(
          res.ok ? String(data?.status || "ONLINE").toUpperCase() : `HTTP ${res.status}`,
        );
      })
      .catch(() => {
        if (!active) return;
        setLatencyMs(Math.round(performance.now() - t0));
        setHealthLabel("DEGRADED");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <MagicCard className="p-5">
        <div className="flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-400">
          <Activity className="h-4 w-4 text-emerald-400" />
          <span className="font-mono uppercase tracking-wider">{t.healthCardTitle}</span>
        </div>
        <div className="mt-3 font-mono text-xl font-bold text-emerald-300">
          {healthLabel}
        </div>
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">{t.healthCardDesc}</p>
      </MagicCard>

      <MagicCard className="p-5">
        <div className="flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-400">
          <Cpu className="h-4 w-4 text-cyan-400" />
          <span className="font-mono uppercase tracking-wider">{t.latencyCardTitle}</span>
        </div>
        <div className="mt-3 font-mono text-xl font-bold text-cyan-300">
          {latencyMs !== null ? `${latencyMs} ms` : "..."}
        </div>
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">{t.latencyCardDesc}</p>
      </MagicCard>

      <MagicCard className="p-5">
        <div className="flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-400">
          <Server className="h-4 w-4 text-violet-400" />
          <span className="font-mono uppercase tracking-wider">{t.workspaceCardTitle}</span>
        </div>
        <div className="mt-3 font-mono text-sm font-semibold text-zinc-100 dark:text-zinc-100">
          /root/workspaces
        </div>
        <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">{t.workspaceCardDesc}</p>
      </MagicCard>
    </div>
  );
}
