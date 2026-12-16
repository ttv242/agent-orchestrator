"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { MagicCard } from "@/components/magicui/magic-card";
import { useI18n } from "@/components/i18n-provider";

export default function DashboardTelemetryPage() {
  const { dict: t } = useI18n();
  const [status, setStatus] = React.useState("IDLE");
  const [latency, setLatency] = React.useState(0);
  const [layers, setLayers] = React.useState<string[]>([]);
  const [rawJson, setRawJson] = React.useState("");

  async function runCheck() {
    const t0 = performance.now();
    try {
      const res = await fetch("/api/stack/health", { cache: "no-store" });
      setLatency(Math.round(performance.now() - t0));
      const txt = await res.text();
      setRawJson(txt);
      try {
        const parsed = JSON.parse(txt) as { status?: string; layers?: string[] };
        setStatus(
          res.ok
            ? (parsed.status || "HEALTHY").toUpperCase()
            : `HTTP ${res.status}`,
        );
        setLayers(Array.isArray(parsed.layers) ? parsed.layers : []);
      } catch {
        setStatus(res.ok ? "HEALTHY" : `HTTP ${res.status}`);
      }
    } catch (err) {
      setLatency(Math.round(performance.now() - t0));
      setStatus("DEGRADED");
      setRawJson(err instanceof Error ? err.message : "Health check error");
    }
  }

  React.useEffect(() => {
    void runCheck();
  }, []);

  return (
    <MagicCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-sm font-semibold text-zinc-100 dark:text-zinc-100">
            {t.telemetryTitle}
          </h1>
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">
            {t.telemetryDesc}{" "}
            <code className="text-zinc-200 dark:text-zinc-200">/api/stack/health</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runCheck()}
          className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-cyan-400 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 hover:bg-cyan-300"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t.runHealthCheck}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/90 dark:bg-zinc-950/90 p-3.5 font-mono text-xs">
          <span className="text-zinc-400 dark:text-zinc-400">{t.statusLabel}</span>
          <p className="mt-1 font-semibold text-emerald-400">{status}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/90 dark:bg-zinc-950/90 p-3.5 font-mono text-xs">
          <span className="text-zinc-400 dark:text-zinc-400">{t.roundTripLabel}</span>
          <p className="mt-1 font-semibold text-cyan-300">{latency} ms</p>
        </div>
        <div className="rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/90 dark:bg-zinc-950/90 p-3.5 font-mono text-xs">
          <span className="text-zinc-400 dark:text-zinc-400">{t.layersLabel}</span>
          <p className="mt-1 font-semibold text-violet-300">
            {layers.length > 0 ? layers.join(" · ") : "default"}
          </p>
        </div>
      </div>

      {rawJson && (
        <pre className="max-h-64 overflow-auto rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950 dark:bg-zinc-950 p-3.5 font-mono text-xs text-zinc-300 dark:text-zinc-300">
          {rawJson}
        </pre>
      )}
    </MagicCard>
  );
}
