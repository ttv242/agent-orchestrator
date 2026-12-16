"use client";

import React from "react";
import { Check, Copy, Play, RefreshCw, Terminal as TerminalIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

type ProgressInfo = {
  percent: number;
  title: string;
};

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

function extractNestProgress(data: unknown, fallbackTitle: string, fallbackPercent: number): ProgressInfo {
  if (!data || typeof data !== "object") {
    return { percent: fallbackPercent, title: fallbackTitle };
  }
  const obj = data as Record<string, unknown>;
  const rawPercent =
    typeof obj.percent === "number"
      ? obj.percent
      : typeof obj.progress === "number"
        ? obj.progress
        : fallbackPercent;
  const percent = Math.max(0, Math.min(100, Math.round(rawPercent)));

  const titleCandidate =
    typeof obj.stageTitle === "string" && obj.stageTitle.trim()
      ? obj.stageTitle.trim()
      : typeof obj.stage === "string" && obj.stage.trim()
        ? obj.stage.trim()
        : typeof obj.step === "string" && obj.step.trim()
          ? obj.step.trim()
          : typeof obj.status === "string" && obj.status.trim()
            ? obj.status.trim()
            : fallbackTitle;

  return { percent, title: titleCandidate };
}

function CircularProgress({ percent, title }: { percent: number; title: string }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, percent)) / 100) * circumference;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-zinc-900/80 px-3.5 py-2.5">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40">
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="text-zinc-800"
          />
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="text-emerald-400 transition-all duration-300"
          />
        </svg>
        <span className="absolute font-mono text-[10px] font-semibold text-emerald-300">
          {percent}%
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-mono text-xs font-medium text-zinc-100">{title}</div>
        <div className="font-mono text-[11px] text-zinc-400">NestJS Orchestrator</div>
      </div>
      <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-emerald-400" />
    </div>
  );
}

export default function DashboardConsolePage() {
  const { dict: t } = useI18n();
  const [model, setModel] = React.useState("fast-llm");
  const [prompt, setPrompt] = React.useState("");
  const [fullOutput, setFullOutput] = React.useState("");
  const [streamedOutput, setStreamedOutput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [progress, setProgress] = React.useState<ProgressInfo>({
    percent: 0,
    title: "Ready",
  });
  const [logs, setLogs] = React.useState<string[]>([
    "[console] Ready on /dashboard/console -> POST /api/llm/test",
  ]);
  const [running, setRunning] = React.useState(false);

  React.useEffect(() => {
    if (!fullOutput) {
      setStreamedOutput("");
      setStreaming(false);
      return;
    }

    let idx = 0;
    setStreamedOutput("");
    setStreaming(true);

    const timer = window.setInterval(() => {
      idx += 2;
      if (idx >= fullOutput.length) {
        setStreamedOutput(fullOutput);
        setStreaming(false);
        window.clearInterval(timer);
        return;
      }
      setStreamedOutput(fullOutput.slice(0, idx));
    }, 18);

    return () => window.clearInterval(timer);
  }, [fullOutput]);

  async function handleCopy() {
    const contentToCopy = streamedOutput || fullOutput;
    if (!contentToCopy) return;
    try {
      await navigator.clipboard.writeText(contentToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = contentToCopy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || running) return;
    setRunning(true);
    setFullOutput("");
    setStreamedOutput("");
    setProgress({ percent: 10, title: "Dispatching request to NestJS..." });

    const ts = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${ts}] POST /api/llm/test (model=${model})`]);

    try {
      const res = await fetch("/api/llm/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: model.trim() || "fast-llm", prompt: prompt.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      const nestProg = extractNestProgress(
        data,
        res.ok ? "NestJS response received" : `NestJS HTTP ${res.status}`,
        res.ok ? 100 : 100
      );
      setProgress(nestProg);

      const text = extractLlmOutput(data) || `HTTP ${res.status}`;
      setFullOutput(text);
      setLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] HTTP ${res.status} ${res.ok ? "OK" : "ERROR"} (${nestProg.title} · ${nestProg.percent}%)`,
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      setProgress({ percent: 100, title: "Request failed" });
      setFullOutput(msg);
      setLogs((prev) => [...prev, `[error] ${msg}`]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Ô LLM Response luôn mở */}
      <section className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-zinc-950">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/80 px-4 py-2.5 font-mono text-xs text-emerald-400">
          <div className="flex items-center gap-2">
            <span>llm.response ({model})</span>
            {running && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                {progress.percent}% · {progress.title}
              </span>
            )}
            {!running && streaming && (
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                streaming
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!(streamedOutput || fullOutput)}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-zinc-300 transition hover:bg-zinc-800 hover:text-emerald-300 disabled:opacity-40"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFullOutput("");
                setStreamedOutput("");
                setProgress({ percent: 0, title: "Ready" });
              }}
              className="rounded px-2 py-0.5 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              {t.consoleClearBtn}
            </button>
          </div>
        </div>

        <div className="p-4 font-mono text-xs text-zinc-200">
          {running && (
            <div className="mb-3">
              <CircularProgress percent={progress.percent} title={progress.title} />
            </div>
          )}

          {streamedOutput ? (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap leading-6 text-zinc-200">
              {streamedOutput}
              {streaming && <span className="ml-0.5 inline-block animate-pulse text-emerald-400">▍</span>}
            </pre>
          ) : !running ? (
            <div className="py-6 text-center text-zinc-500">
              {t.consolePromptPlaceholder}
            </div>
          ) : null}
        </div>
      </section>

      <form
        onSubmit={handleRun}
        className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-3 sm:flex-row sm:items-end"
      >
        <div className="shrink-0 sm:w-44">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            {t.consoleModelLabel}
          </label>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="min-h-10 w-full rounded-xl border border-zinc-700/90 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            {t.consolePromptLabel}
          </label>
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.consolePromptPlaceholder}
            className="min-h-10 w-full rounded-xl border border-zinc-700/90 bg-zinc-950 px-3.5 py-2 font-mono text-xs text-zinc-100"
          />
        </div>
        <button
          type="submit"
          disabled={running}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 font-mono text-xs font-semibold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50"
        >
          {running ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{running ? t.consoleRunningBtn : t.consoleRunBtn}</span>
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-950">
        <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/70 px-4 py-2.5 font-mono text-xs text-zinc-400">
          <span className="flex items-center gap-2">
            <TerminalIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span>console.log</span>
          </span>
          <span>
            {logs.length} {t.consoleLinesSuffix}
          </span>
        </div>
        <div className="h-72 overflow-y-auto p-4 font-mono text-xs leading-6 text-zinc-300">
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
