'use client';

import axios, { AxiosError } from 'axios';
import React, { useEffect, useState } from 'react';

export interface LayerScanReport {
  layer: string;
  path: string;
  exists: boolean;
  fileCount: number;
  lineCount?: number;
  extensions?: Record<string, number>;
  sampleFiles: string[];
  keyFindings: string[];
}

export interface ProjectCodeStats {
  totalLines: number;
  byExtension: Record<string, number>;
  byLayerLines: Record<string, number>;
  symbols: {
    nestControllers: string[];
    nestProviders: string[];
    httpRoutes: string[];
    nextRoutes: string[];
    uiComponents: string[];
  };
  envKeys: string[];
  staticFindings: string[];
}

export interface FullProjectScanResult {
  scannedAt: string;
  requestedBy: string;
  role: string;
  workspaceRoot: string;
  totalFilesScanned: number;
  stats?: ProjectCodeStats;
  layers: LayerScanReport[];
  contextSummary: {
    hasGateway: boolean;
    hasOrchestratorLayer: boolean;
    hasQueueLayer: boolean;
    hasDataLayer: boolean;
    hasSandboxLayer: boolean;
    hasBackendNest: boolean;
    hasFrontendNext: boolean;
    hasLiteLlm: boolean;
    hasNginx: boolean;
    analysisNotes: string[];
    recommendations: string[];
  };
}

export interface AiReviewFinding {
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  file?: string;
  detail: string;
  action: string;
}

export interface ProjectAiReviewResult {
  reviewedAt: string;
  requestedBy: string;
  role: string;
  model: string;
  summary: string;
  findings: AiReviewFinding[];
  architectureTakeaways: string[];
}

export interface AiPlanStep {
  order: number;
  title: string;
  targetFiles: string[];
  description: string;
}

export interface ProjectAiPlanResult {
  plannedAt: string;
  requestedBy: string;
  role: string;
  model: string;
  branchName: string;
  baseBranch: string;
  goal: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  targetFiles: string[];
  steps: AiPlanStep[];
  verificationChecks: string[];
  executionOptions: {
    autoPush: boolean;
    autoDeploy: boolean;
  };
}

interface ProjectLayerScannerProps {
  userRole?: string | null;
  userEmail?: string | null;
}

interface AiExecutionJobState {
  jobId: string;
  status: 'running' | 'succeeded' | 'failed';
  branchName: string;
  requestedBy?: string;
  startedAt?: string;
  finishedAt?: string;
  exitCode?: number | null;
  logTail?: string[];
  error?: string;
}

type ActionProgressState = {
  percent: number;
  label: string;
  phase: "idle" | "sending" | "waiting_llm" | "rendering" | "done" | "error";
};

function renderProgressBar(state: ActionProgressState, accentClass = "bg-amber-400") {
  if (state.phase === "idle") return null;

  const pct = Math.min(100, Math.max(0, Math.round(state.percent)));
  const isError =
    state.phase === "error" ||
    state.label.toLowerCase().includes("lỗi") ||
    state.label.toLowerCase().includes("error");
  const isDone = !isError && (state.phase === "done" || pct >= 100);
  const isRunning = !isError && !isDone;

  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const isEmeraldAccent = accentClass.includes("emerald");

  const ringStroke = isError
    ? "stroke-rose-400"
    : isDone
      ? isEmeraldAccent
        ? "stroke-emerald-400"
        : "stroke-amber-400"
      : isEmeraldAccent
        ? "stroke-cyan-400"
        : "stroke-amber-400";

  const pctColor = isError
    ? "text-rose-300"
    : isDone
      ? isEmeraldAccent
        ? "text-emerald-300"
        : "text-amber-300"
      : "text-cyan-200";

  const cardStyle = isError
    ? "border-rose-500/40 bg-rose-950/25 shadow-[0_0_24px_-10px_rgba(244,63,94,0.45)]"
    : isDone
      ? isEmeraldAccent
        ? "border-emerald-500/35 bg-zinc-900/80 dark:bg-zinc-900/80 shadow-[0_0_26px_-12px_rgba(16,185,129,0.5)]"
        : "border-amber-500/35 bg-zinc-900/80 dark:bg-zinc-900/80 shadow-[0_0_26px_-12px_rgba(245,158,11,0.45)]"
      : "border-cyan-500/30 bg-zinc-900/75 dark:bg-zinc-900/75 shadow-[0_0_28px_-10px_rgba(34,211,238,0.42)]";

  const phaseBadge = isError
    ? "ERROR"
    : isDone
      ? "DONE · 100%"
      : state.phase.replace(/_/g, " ").toUpperCase();

  return (
    <div
      className={`group relative mt-2 flex items-center gap-3.5 overflow-hidden rounded-2xl border p-3 backdrop-blur-md transition-all duration-300 sm:p-3.5 ${cardStyle}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl transition-opacity duration-500 ${
          isError
            ? "bg-rose-500/20 opacity-100"
            : isDone
              ? isEmeraldAccent
                ? "bg-emerald-400/20 opacity-100"
                : "bg-amber-400/20 opacity-100"
              : "bg-cyan-400/20 opacity-90"
        }`}
      />

      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center sm:h-14 sm:w-14">
        {isRunning && (
          <span
            aria-hidden="true"
            className="absolute inset-0.5 animate-ping rounded-full bg-cyan-400/15"
          />
        )}
        <svg
          viewBox="0 0 48 48"
          className="h-full w-full -rotate-90 overflow-visible"
          role="img"
          aria-label={`${state.label} ${pct}%`}
        >
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            strokeWidth="3.5"
            className="stroke-zinc-800/90"
          />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className={`transition-[stroke-dashoffset] duration-300 ease-out ${ringStroke}`}
          />
        </svg>
        <span
          className={`pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold tabular-nums sm:text-xs ${pctColor}`}
        >
          {pct}%
        </span>
      </div>

      <div className="relative min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/70 dark:border-zinc-700/70 bg-zinc-950/75 dark:bg-zinc-950/75 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-300 dark:text-zinc-300">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isError
                  ? "bg-rose-400"
                  : isDone
                    ? "bg-emerald-400"
                    : "animate-pulse bg-cyan-400"
              }`}
            />
            {phaseBadge}
          </span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-400 dark:text-zinc-400">
            {pct}%
          </span>
        </div>

        <p className="break-words text-xs font-medium leading-snug text-zinc-100 dark:text-zinc-100 sm:text-[13px]">
          {state.label}
        </p>
      </div>
    </div>
  );
}

export function ProjectLayerScanner({ userRole, userEmail }: ProjectLayerScannerProps) {
  const normalizedRole = (userRole || '').trim().toUpperCase();
  const isSuperAdmin = normalizedRole === 'SUPER_ADMIN' || normalizedRole === 'SUPERADMIN';

  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [planGoal, setPlanGoal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [reviewProgress, setReviewProgress] = useState<ActionProgressState>({
    percent: 0,
    label: "",
    phase: "idle",
  });
  const [planProgress, setPlanProgress] = useState<ActionProgressState>({
    percent: 0,
    label: "",
    phase: "idle",
  });
  const [scanProgress, setScanProgress] = useState<ActionProgressState>({ percent: 0, label: "", phase: "idle" });
  const [report, setReport] = useState<FullProjectScanResult | null>(null);
  const [aiReview, setAiReview] = useState<ProjectAiReviewResult | null>(null);
  const [aiPlan, setAiPlan] = useState<ProjectAiPlanResult | null>(null);

  const [execJob, setExecJob] = useState<AiExecutionJobState | null>(null);
  const [executingPlan, setExecutingPlan] = useState(false);
  const [autoPushExec, setAutoPushExec] = useState(false);
  const [autoDeployExec, setAutoDeployExec] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);

  const authHeaders = {
    'x-user-role': normalizedRole,
    ...(userEmail ? { 'x-user-email': userEmail } : {}),
  };

  const handleExecutePlan = async () => {
    if (!aiPlan || executingPlan) return;
    setExecutingPlan(true);
    setExecError(null);
    try {
      const res = await fetch('/api/admin/project-scan/ai-execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          plan: aiPlan,
          autoPush: autoPushExec,
          autoDeploy: autoDeployExec,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || data?.message || `Lỗi khởi chạy AI Plan (${res.status})`);
      }
      setExecJob(data as AiExecutionJobState);
    } catch (err: unknown) {
      setExecError(err instanceof Error ? err.message : 'Không thể thực thi AI Plan');
      setExecutingPlan(false);
    }
  };

  useEffect(() => {
    if (!execJob || execJob.status !== 'running') {
      if (execJob && execJob.status !== 'running') {
        setExecutingPlan(false);
      }
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/admin/project-scan/ai-execute?jobId=${encodeURIComponent(execJob.jobId)}`,
          {
            method: 'GET',
            headers: authHeaders,
            cache: 'no-store',
          },
        );
        const data = await res.json().catch(() => null);
        if (res.ok && data && typeof data.jobId === 'string') {
          setExecJob(data as AiExecutionJobState);
          if (data.status !== 'running') {
            setExecutingPlan(false);
          }
        }
      } catch {
        // Thử lại ở chu kỳ kế tiếp
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [execJob]);

  if (!isSuperAdmin) {
    return null;
  }

  const handleRunScan = async () => {
    setLoading(true);
    setError(null);
    let scanTimer: ReturnType<typeof setInterval> | null = null;
    setScanProgress({
      percent: 15,
      label: "Đang khởi tạo quét các tầng dự án...",
      phase: "sending",
    });

    scanTimer = setInterval(() => {
      setScanProgress((prev) => {
        if (prev.phase === "done" || prev.phase === "error" || prev.phase === "idle") {
          return prev;
        }
        const nextPct = prev.percent < 45 ? 45 : prev.percent < 78 ? 78 : Math.min(92, prev.percent + 4);
        const nextLabel =
          nextPct <= 45
            ? "Đang thu thập cấu trúc & layers..."
            : nextPct <= 78
            ? "Đang phân tích code stats & dependencies..."
            : "Đang tổng hợp báo cáo project layers...";
        return {
          percent: nextPct,
          label: nextLabel,
          phase: "waiting_llm",
        };
      });
    }, 650);

    try {
      const res = await axios.get<FullProjectScanResult>("/api/admin/project-scan", {
        headers: authHeaders,
        timeout: 25000,
      });
      setReport(res.data);
      setScanProgress({
        percent: 100,
        label: "Hoàn tất Scan All Project Layers",
        phase: "done",
      });
    } catch (err: unknown) {
      setScanProgress((prev) => ({
        percent: prev.percent > 0 ? prev.percent : 100,
        label: "Scan All Project Layers gặp lỗi",
        phase: "error",
      }));
      if (axios.isAxiosError(err)) {
        const axErr = err as AxiosError<{ error?: string; detail?: string }>;
        const errTitle = axErr.response?.data?.error || "Lỗi quét dự án";
        const errDetail = axErr.response?.data?.detail || axErr.message || "Không rõ nguyên nhân";
        const status = axErr.response?.status || "Mất kết nối";
        setError(`[${status}] ${errTitle}: ${errDetail}`);
      } else {
        setError(err instanceof Error ? err.message : "Đã xảy ra lỗi không mong muốn khi quét dự án");
      }
    } finally {
      if (scanTimer) clearInterval(scanTimer);
      setLoading(false);
    }
  };

  const handleRunAiReview = async () => {
    setAiLoading(true);
    setAiError(null);
    const taskId = `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    setReviewProgress({
      percent: 5,
      label: "Đang khởi tạo tiến trình Deep Review...",
      phase: "waiting_llm",
    });

    const pollStatus = async () => {
      try {
        const stRes = await fetch(
          `/api/admin/project-scan/ai-review?taskId=${encodeURIComponent(taskId)}`,
          { headers: authHeaders, cache: "no-store" },
        );
        if (!stRes.ok) return;
        const st = (await stRes.json()) as {
          status?: string;
          progress?: number;
          currentStep?: string;
        };
        if (typeof st.progress === "number" || typeof st.currentStep === "string") {
          setReviewProgress((prev) => ({
            ...prev,
            percent: typeof st.progress === "number" ? Math.max(prev.percent, Math.min(99, st.progress)) : prev.percent,
            label: st.currentStep || prev.label,
            phase: st.status === "completed" ? "done" : "waiting_llm",
          }));
        }
      } catch {
        // Bỏ qua lỗi tạm thời giữa các nhịp poll
      }
    };

    const pollTimer = setInterval(pollStatus, 900);
    void pollStatus();

    try {
      const res = await axios.post<ProjectAiReviewResult>(
        '/api/admin/project-scan/ai-review',
        {},
        {
          headers: {
            ...authHeaders,
            'x-ai-task-id': taskId,
          },
          timeout: 45000,
        },
      );
      setAiReview(res.data);
      setReviewProgress({
        percent: 100,
        label: "Hoàn tất AI Deep Review",
        phase: "done",
      });
    } catch (err: unknown) {
      setReviewProgress((prev) => ({
        ...prev,
        label: "AI Deep Review gặp lỗi",
        phase: "done",
      }));
      if (axios.isAxiosError(err)) {
        const axErr = err as AxiosError<{ error?: string; detail?: string }>;
        const errTitle = axErr.response?.data?.error || 'Lỗi AI Review';
        const errDetail = axErr.response?.data?.detail || axErr.message || 'Không rõ nguyên nhân';
        const status = axErr.response?.status || 'Mất kết nối';
        setAiError(`[${status}] ${errTitle}: ${errDetail}`);
      } else {
        setAiError(err instanceof Error ? err.message : 'Đã xảy ra lỗi không mong muốn khi chạy AI Review');
      }
    } finally {
      clearInterval(pollTimer);
      setAiLoading(false);
    }
  };

  const handleCreatePlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    const taskId = `pln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    setPlanProgress({
      percent: 5,
      label: "Đang khởi tạo tiến trình AI Plan...",
      phase: "waiting_llm",
    });

    const pollStatus = async () => {
      try {
        const stRes = await fetch(
          `/api/admin/project-scan/ai-plan?taskId=${encodeURIComponent(taskId)}`,
          { headers: authHeaders, cache: "no-store" },
        );
        if (!stRes.ok) return;
        const st = (await stRes.json()) as {
          status?: string;
          progress?: number;
          currentStep?: string;
        };
        if (typeof st.progress === "number" || typeof st.currentStep === "string") {
          setPlanProgress((prev) => ({
            ...prev,
            percent: typeof st.progress === "number" ? Math.max(prev.percent, Math.min(99, st.progress)) : prev.percent,
            label: st.currentStep || prev.label,
            phase: st.status === "completed" ? "done" : "waiting_llm",
          }));
        }
      } catch {
        // Bỏ qua lỗi tạm thời giữa các nhịp poll
      }
    };

    const pollTimer = setInterval(pollStatus, 900);
    void pollStatus();

    try {
      const res = await axios.post<ProjectAiPlanResult>(
        '/api/admin/project-scan/ai-plan',
        {
          ...(planGoal.trim() ? { goal: planGoal.trim() } : {}),
        },
        {
          headers: {
            ...authHeaders,
            'x-ai-task-id': taskId,
          },
          timeout: 45000,
        },
      );
      setAiPlan(res.data);
      setPlanProgress({
        percent: 100,
        label: "Hoàn tất Tạo AI Plan",
        phase: "done",
      });
    } catch (err: unknown) {
      setPlanProgress((prev) => ({
        ...prev,
        label: "Tạo AI Plan gặp lỗi",
        phase: "done",
      }));
      if (axios.isAxiosError(err)) {
        const axErr = err as AxiosError<{ error?: string; detail?: string }>;
        const errTitle = axErr.response?.data?.error || 'Lỗi AI Plan';
        const errDetail = axErr.response?.data?.detail || axErr.message || 'Không rõ nguyên nhân';
        const status = axErr.response?.status || 'Mất kết nối';
        setPlanError(`[${status}] ${errTitle}: ${errDetail}`);
      } else {
        setPlanError(err instanceof Error ? err.message : 'Đã xảy ra lỗi không mong muốn khi tạo AI Plan');
      }
    } finally {
      clearInterval(pollTimer);
      setPlanLoading(false);
    }
  };

  return (
    <section className="rounded-xl border border-neutral-800 dark:border-neutral-800 bg-neutral-950/80 dark:bg-neutral-950/80 p-4 text-neutral-100 dark:text-neutral-100 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-amber-400">
            SUPER_ADMIN ONLY • MULTI-LAYER CONTEXT SCAN
          </p>
          <h3 className="text-base font-semibold">
            Full Project Context, Code Stats &amp; AI Review
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunScan}
            disabled={loading}
            className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-neutral-950 dark:text-neutral-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {loading ? 'Đang quét các tầng...' : 'Scan All Project Layers'}
          </button>
          <button
            type="button"
            onClick={handleRunAiReview}
            disabled={aiLoading}
            className="rounded-lg border border-amber-400/50 bg-neutral-900 dark:bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-neutral-800 dark:bg-neutral-800 disabled:opacity-50"
          >
            {aiLoading ? 'Đang phân tích AI...' : 'Run AI Deep Review'}
          </button>
          <button
            type="button"
            onClick={handleCreatePlan}
            disabled={planLoading}
            className="rounded-lg border border-emerald-400/50 bg-neutral-900 dark:bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-neutral-800 dark:bg-neutral-800 disabled:opacity-50"
          >
            {planLoading ? 'Đang lập kế hoạch...' : 'Tạo AI Plan'}
          </button>
        </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {renderProgressBar(reviewProgress, "bg-amber-400")}
        {renderProgressBar(planProgress, "bg-emerald-400")}
      </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 text-xs">
        <input
          type="text"
          value={planGoal}
          onChange={(e) => setPlanGoal(e.target.value)}
          placeholder="Mục tiêu AI lập plan (để trống để tự phân tích các điểm ưu tiên từ scan/review)..."
          className="flex-1 rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 px-3 py-2 text-neutral-100 dark:text-neutral-100 placeholder:text-neutral-500 dark:text-neutral-500 focus:border-emerald-500/60 focus:outline-none"
        />
      </div>

      {renderProgressBar(scanProgress, "bg-cyan-400")}

      {error && (
        <div className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-xs text-red-200 flex items-start gap-2 shadow-lg">
          <span className="font-bold uppercase tracking-wider text-red-400 shrink-0">Lỗi Quét Dự Án:</span>
          <span className="break-words flex-1 font-mono leading-relaxed">{error}</span>
        </div>
      )}

      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 p-2.5">
              <div className="text-neutral-400 dark:text-neutral-400">Scanned At</div>
              <div className="font-mono mt-0.5 truncate">{report.scannedAt}</div>
            </div>
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 p-2.5">
              <div className="text-neutral-400 dark:text-neutral-400">Role</div>
              <div className="font-semibold text-amber-300 mt-0.5">{report.role}</div>
            </div>
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 p-2.5">
              <div className="text-neutral-400 dark:text-neutral-400">Layers Scanned</div>
              <div className="font-semibold mt-0.5">{report.layers.length}</div>
            </div>
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 p-2.5">
              <div className="text-neutral-400 dark:text-neutral-400">Safe Files Indexed</div>
              <div className="font-semibold mt-0.5">{report.totalFilesScanned}</div>
            </div>
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/70 dark:bg-neutral-900/70 p-2.5">
              <div className="text-neutral-400 dark:text-neutral-400">Inspected Lines</div>
              <div className="font-semibold text-emerald-300 mt-0.5">
                {report.stats?.totalLines ?? 0}
              </div>
            </div>
          </div>

          {report.stats && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/50 dark:bg-neutral-900/50 p-3 space-y-1.5">
                <div className="font-semibold text-neutral-200 dark:text-neutral-200">Files by Extension</div>
                {Object.entries(report.stats.byExtension).map(([ext, count]) => (
                  <div key={ext} className="flex justify-between text-neutral-300 dark:text-neutral-300 font-mono">
                    <span>{ext}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/50 dark:bg-neutral-900/50 p-3 space-y-1.5">
                <div className="font-semibold text-neutral-200 dark:text-neutral-200">Routes &amp; Controllers</div>
                <p className="text-neutral-400 dark:text-neutral-400">
                  Controllers: {report.stats.symbols.nestControllers.length} • Routes:{' '}
                  {report.stats.symbols.httpRoutes.length + report.stats.symbols.nextRoutes.length}
                </p>
                {report.stats.symbols.httpRoutes.slice(0, 5).map((r, i) => (
                  <p key={i} className="font-mono text-[11px] text-neutral-300 dark:text-neutral-300 truncate">
                    {r}
                  </p>
                ))}
                {report.stats.symbols.nextRoutes.slice(0, 4).map((r, i) => (
                  <p key={i} className="font-mono text-[11px] text-amber-200/90 truncate">
                    {r}
                  </p>
                ))}
              </div>

              <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/50 dark:bg-neutral-900/50 p-3 space-y-1.5">
                <div className="font-semibold text-neutral-200 dark:text-neutral-200">Env Keys &amp; Static Notes</div>
                <p className="font-mono text-[11px] text-neutral-300 dark:text-neutral-300 break-words">
                  {report.stats.envKeys.slice(0, 14).join(', ') || 'No process.env keys matched'}
                </p>
                {report.stats.staticFindings.slice(0, 4).map((f, i) => (
                  <p key={i} className="text-amber-300/90 text-[11px]">
                    • {f}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/50 dark:bg-neutral-900/50 p-3 space-y-1.5">
              <div className="font-semibold text-neutral-200 dark:text-neutral-200">Context Analysis</div>
              {report.contextSummary.analysisNotes.map((note, idx) => (
                <p key={idx} className="text-neutral-300 dark:text-neutral-300">
                  • {note}
                </p>
              ))}
            </div>
            <div className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/50 dark:bg-neutral-900/50 p-3 space-y-1.5">
              <div className="font-semibold text-neutral-200 dark:text-neutral-200">Architecture Recommendations</div>
              {report.contextSummary.recommendations.map((rec, idx) => (
                <p key={idx} className="text-neutral-300 dark:text-neutral-300">
                  • {rec}
                </p>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            {report.layers.map((item) => (
              <div
                key={item.layer}
                className="rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-900/60 dark:bg-neutral-900/60 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-neutral-100 dark:text-neutral-100">{item.layer}</span>
                  <span className="rounded bg-neutral-800 dark:bg-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-neutral-300 dark:text-neutral-300">
                    {item.exists ? `${item.fileCount} files` : 'missing'}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-neutral-400 dark:text-neutral-400 truncate">{item.path}</div>
                {item.keyFindings.map((f, i) => (
                  <p key={i} className="text-neutral-300 dark:text-neutral-300">
                    {f}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {aiError && (
        <div className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-xs text-red-200 flex items-start gap-2 shadow-lg">
          <span className="font-bold uppercase tracking-wider text-red-400 shrink-0">Lỗi AI Review:</span>
          <span className="break-words flex-1 font-mono leading-relaxed">{aiError}</span>
        </div>
      )}

      {aiReview && (
        <div className="rounded-lg border border-amber-500/30 bg-neutral-900/70 dark:bg-neutral-900/70 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-amber-300">
              AI Deep Context Review ({aiReview.model})
            </div>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300">LLM Response · 100%</span>
            <div className="font-mono text-[11px] text-neutral-400 dark:text-neutral-400">{aiReview.reviewedAt}</div>
          </div>
          <p className="text-neutral-200 dark:text-neutral-200 leading-relaxed">{aiReview.summary}</p>
          {aiReview.findings.length > 0 && (
            <div className="space-y-2">
              {aiReview.findings.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded border border-neutral-800 dark:border-neutral-800 bg-neutral-950/70 dark:bg-neutral-950/70 p-2.5 space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                      {item.severity}
                    </span>
                    <span className="font-semibold text-neutral-100 dark:text-neutral-100">{item.category}</span>
                    {item.file && (
                      <span className="font-mono text-[11px] text-neutral-400 dark:text-neutral-400 truncate">
                        {item.file}
                      </span>
                    )}
                  </div>
                  <p className="text-neutral-300 dark:text-neutral-300">{item.detail}</p>
                  <p className="text-emerald-300/90">Action: {item.action}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {planError && (
        <div className="rounded-lg border border-red-500/50 bg-red-950/60 p-3 text-xs text-red-200 flex items-start gap-2 shadow-lg">
          <span className="font-bold uppercase tracking-wider text-red-400 shrink-0">Lỗi AI Plan:</span>
          <span className="break-words flex-1 font-mono leading-relaxed">{planError}</span>
        </div>
      )}

      {aiPlan && (
        <div className="rounded-lg border border-emerald-500/35 bg-neutral-900/70 dark:bg-neutral-900/70 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-emerald-300">
                AI Execution Plan ({aiPlan.model})
              </span>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300">LLM Response · 100%</span>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                {aiPlan.branchName}
              </span>
              <span className="rounded bg-neutral-800 dark:bg-neutral-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                Risk: {aiPlan.riskLevel}
              </span>
            </div>
            <div className="font-mono text-[11px] text-neutral-400 dark:text-neutral-400">{aiPlan.plannedAt}</div>
          </div>

          <p className="text-neutral-200 dark:text-neutral-200 leading-relaxed">{aiPlan.summary}</p>

          {aiPlan.targetFiles.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-neutral-200 dark:text-neutral-200">Target Files</div>
              <div className="flex flex-wrap gap-1.5">
                {aiPlan.targetFiles.map((file, i) => (
                  <span
                    key={i}
                    className="rounded border border-neutral-800 dark:border-neutral-800 bg-neutral-950/80 dark:bg-neutral-950/80 px-2 py-0.5 font-mono text-[11px] text-neutral-300 dark:text-neutral-300"
                  >
                    {file}
                  </span>
                ))}
              </div>
            </div>
          )}

          {aiPlan.steps.length > 0 && (
            <div className="space-y-2">
              <div className="font-semibold text-neutral-200 dark:text-neutral-200">Implementation Steps</div>
              {aiPlan.steps.map((step, idx) => (
                <div
                  key={idx}
                  className="rounded border border-neutral-800 dark:border-neutral-800 bg-neutral-950/70 dark:bg-neutral-950/70 p-2.5 space-y-1"
                >
                  <div className="font-semibold text-neutral-100 dark:text-neutral-100">
                    {step.order}. {step.title}
                  </div>
                  <p className="text-neutral-300 dark:text-neutral-300">{step.description}</p>
                  {step.targetFiles?.length > 0 && (
                    <p className="font-mono text-[11px] text-neutral-400 dark:text-neutral-400">
                      Files: {step.targetFiles.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {aiPlan.verificationChecks.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-neutral-200 dark:text-neutral-200">Verification Checks</div>
              {aiPlan.verificationChecks.map((chk, idx) => (
                <p key={idx} className="text-emerald-300/90">
                  • {chk}
                </p>
              ))}
            </div>
          )}

          <div className="mt-3 rounded-lg border border-neutral-800 dark:border-neutral-800 bg-neutral-950/80 dark:bg-neutral-950/80 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-neutral-300 dark:text-neutral-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDeployExec}
                    onChange={(e) => setAutoDeployExec(e.target.checked)}
                    disabled={executingPlan}
                  />
                  <span>Tự động Deploy</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPushExec}
                    onChange={(e) => setAutoPushExec(e.target.checked)}
                    disabled={executingPlan}
                  />
                  <span>Tự động Git Push</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleExecutePlan}
                disabled={executingPlan || !aiPlan}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {executingPlan ? 'Đang thực thi Plan...' : 'Thực thi AI Plan'}
              </button>
            </div>

            {execError && (
              <div className="rounded border border-red-500/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200">
                {execError}
              </div>
            )}

            {execJob && (
              <div className="space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-neutral-300 dark:text-neutral-300">
                  <span>
                    Job <strong className="font-mono text-white">{execJob.jobId}</strong> · Nhánh{' '}
                    <strong className="font-mono text-emerald-300">{execJob.branchName}</strong>
                  </span>
                  <span
                    className={
                      execJob.status === 'succeeded'
                        ? 'rounded bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300'
                        : execJob.status === 'failed'
                        ? 'rounded bg-red-500/20 px-2 py-0.5 font-medium text-red-300'
                        : 'rounded bg-amber-500/20 px-2 py-0.5 font-medium text-amber-300'
                    }
                  >
                    {execJob.status.toUpperCase()}
                  </span>
                </div>

                {execJob.error && (
                  <div className="rounded border border-red-500/30 bg-red-950/40 p-2 text-red-200">
                    {execJob.error}
                  </div>
                )}

                <pre className="max-h-52 overflow-y-auto rounded bg-black/75 p-2 font-mono text-[11px] leading-relaxed text-neutral-200 dark:text-neutral-200 whitespace-pre-wrap">
                  {(execJob.logTail && execJob.logTail.length > 0
                    ? execJob.logTail
                    : ['Đang chờ log từ runner...']
                  ).join('\n')}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
