"use client";

import React from "react";
import { Play, RefreshCw, Terminal as TerminalIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

function extractLlmOutput(data: unknown): string {
  if (typeof data === "string") return data;
  if (!data || typeof data !== "object") return "";
  const obj = data as Record<string, unknown>;
  for (const key of ["output", "response", "text", "content", "result", "message", "error"]) {
    const v = obj[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  return JSON.stringify(data, null, 2);
}

export default function DashboardConsolePage() {
  const { dict: t } = useI18n();
  const [model, setModel] = React.useState("fast-llm");
  const [prompt, setPrompt] = React.useState("");
  const [output, setOutput] = React.useState("");
  const [logs, setLogs] = React.useState<string[]>([
    "[console] Ready on /dashboard/console -> POST /api/llm/test",
  ]);
  const [running, setRunning] = React.useState(false);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || running) return;
    setRunning(true);
    const ts = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${ts}] POST /api/llm/test (model=${model})`]);
    try {
      const res = await fetch("/api/llm/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: model.trim() || "fast-llm", prompt: prompt.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      const text = extractLlmOutput(data);
      setOutput(text || `HTTP ${res.status}`);
      setLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] HTTP ${res.status} ${res.ok ? "OK" : "ERROR"}`,
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      setOutput(msg);
      setLogs((prev) => [...prev, `[error] ${msg}`]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-4">
      {output && (
        <section className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-zinc-950 dark:bg-zinc-950">
          <div className="flex items-center justify-between border-b border-zinc-800/80 dark:border-zinc-800/80 bg-zinc-900/80 dark:bg-zinc-900/80 px-4 py-2.5 font-mono text-xs text-emerald-400">
            <span>llm.response ({model})</span>
            <button
              type="button"
              onClick={() => setOutput("")}
              className="rounded px-2 py-0.5 text-[11px] text-zinc-400 dark:text-zinc-400 hover:bg-zinc-800 dark:bg-zinc-800 hover:text-zinc-200 dark:text-zinc-200"
            >
              {t.consoleClearBtn}
            </button>
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs text-zinc-200 dark:text-zinc-200">
            {output}
          </pre>
        </section>
      )}

      <form
        onSubmit={handleRun}
        className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/75 dark:bg-zinc-900/75 p-3 sm:flex-row sm:items-end"
      >
        <div className="shrink-0 sm:w-44">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-400">
            {t.consoleModelLabel}
          </label>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="min-h-10 w-full rounded-xl border border-zinc-700/90 dark:border-zinc-700/90 bg-zinc-950 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-400">
            {t.consolePromptLabel}
          </label>
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.consolePromptPlaceholder}
            className="min-h-10 w-full rounded-xl border border-zinc-700/90 dark:border-zinc-700/90 bg-zinc-950 dark:bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100"
          />
        </div>
        <button
          type="submit"
          disabled={running}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 hover:bg-emerald-300 disabled:opacity-50"
        >
          {running ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{running ? t.consoleRunningBtn : t.consoleRunBtn}</span>
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-950 dark:bg-zinc-950">
        <div className="flex items-center justify-between border-b border-zinc-800/80 dark:border-zinc-800/80 bg-zinc-900/70 dark:bg-zinc-900/70 px-4 py-2.5 font-mono text-xs text-zinc-400 dark:text-zinc-400">
          <span className="flex items-center gap-2">
            <TerminalIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span>console.log</span>
          </span>
          <span>
            {logs.length} {t.consoleLinesSuffix}
          </span>
        </div>
        <div className="h-72 overflow-y-auto p-4 font-mono text-xs leading-6 text-zinc-300 dark:text-zinc-300">
          {logs.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap break-all">
              {line}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
