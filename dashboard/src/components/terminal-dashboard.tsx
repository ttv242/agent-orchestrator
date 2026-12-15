"use client";

import React, { useEffect, useRef, useState } from "react";
import { ProjectLayerScanner } from './admin/project-layer-scanner';
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Activity,
  Check,
  Copy,
  Cpu,
  KeyRound,
  LogOut,
  Menu,
  Play,
  RefreshCw,
  Route,
  Server,
  ShieldCheck,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { NumberTicker } from "@/components/ui/number-ticker";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  appendLog,
  clearSessionState,
  hydrateSession,
  setHealthResult,
  setLatencyMs,
  setModel,
  setPrompt,
  setRunning,
  setUser,
  type UserInfo,
} from "@/store/orchestratorSlice";

export type { UserInfo };

type NavSection = "console" | "telemetry" | "routes" | "project-scan";

const VIRTUAL_LOAD_LINES = [
  "[stage 1/3] Dispatching prompt payload to /api/llm/test...",
  "[stage 2/3] Proxying request through Nginx -> agent-orchestrator...",
  "[stage 3/3] Waiting for LLM completion & preparing stream buffer...",
];

function MagicSpotlightCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setCoords({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group relative overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/75 backdrop-blur-md transition-colors hover:border-cyan-500/35 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(240px circle at ${coords.x}px ${coords.y}px, rgba(34, 211, 238, 0.14), transparent 72%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "console",
    label: "Terminal Console",
    shortLabel: "Console",
    desc: "LLM test & live stream logs",
    icon: TerminalIcon,
  },
  {
    id: "telemetry",
    label: "Stack Telemetry",
    shortLabel: "Telemetry",
    desc: "Latency, health & runtime stats",
    icon: Activity,
  },
  {
    id: "routes",
    label: "Routes & Session",
    shortLabel: "Routes",
    desc: "Proxy paths & auth status",
    icon: Route,
  },
  {
    id: "project-scan",
    label: "Project Scan",
    shortLabel: "Scan",
    desc: "SUPER_ADMIN multi-layer project scan",
    icon: Route,
  },
];


function getScanSessionMeta(): { role: string | null; email: string | null } {
  if (typeof document === "undefined") return { role: null, email: null };
  const map: Record<string, string> = {};
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      map[decodeURIComponent(trimmed.slice(0, eq))] = decodeURIComponent(trimmed.slice(eq + 1));
    }
  }
  return {
    role: map.user_role || map.role || null,
    email: map.user_email || map.email || null,
  };
}

function extractLlmMarkdown(rawText: string): string {
  try {
    const parsed = JSON.parse(rawText);
    const candidate =
      typeof parsed?.output === "string"
        ? parsed.output
        : typeof parsed?.response === "string"
        ? parsed.response
        : typeof parsed?.message === "string"
        ? parsed.message
        : rawText;

    return candidate
      .replace(/\r\n/g, "\n")
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "  ")
      .trim();
  } catch {
    return rawText
      .replace(/\r\n/g, "\n")
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "  ")
      .trim();
  }
}

function SmallCopyButton({ text, title = "Copy" }: { text: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      title={title}
      aria-label={title}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-800/90 px-2 font-mono text-[11px] text-zinc-200 transition hover:border-cyan-500/40 hover:bg-zinc-700/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-400" />
          <span className="text-emerald-300">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3 text-zinc-300" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function VirtualLoadingLines({
  activeModel,
  visibleCount,
}: {
  activeModel: string;
  visibleCount: number;
}) {
  const lines = VIRTUAL_LOAD_LINES.slice(0, Math.max(1, visibleCount));

  return (
    <div className="space-y-2 p-4 font-mono text-xs sm:p-5">
      <div className="mb-2 flex items-center gap-2 text-cyan-300">
        <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
        <span>Preparing output stream ({activeModel || "default"})...</span>
      </div>
      {lines.map((line, idx) => {
        const isLast = idx === lines.length - 1;
        return (
          <div
            key={line}
            className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 text-zinc-300"
          >
            <span className="truncate">{line}</span>
            <span
              className={`shrink-0 text-[11px] ${
                isLast ? "text-amber-300" : "text-emerald-400"
              }`}
            >
              {isLast ? "running..." : "done"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function MarkdownOutputView({
  content,
  isTyping = false,
}: {
  content: string;
  isTyping?: boolean;
}) {
  return (
    <div className="max-h-[420px] overflow-y-auto p-4 text-sm leading-7 text-zinc-100 sm:p-5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mb-3 border-b border-zinc-800 pb-2 text-lg font-bold text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-5 mb-2 text-base font-bold text-emerald-400">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-4 mb-1.5 text-sm font-semibold tracking-wide text-cyan-300">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-3 mb-1 text-sm font-semibold text-zinc-200">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="my-2 break-words leading-7 text-zinc-200">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-white">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-zinc-300">{children}</em>
          ),
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1.5 pl-5 text-zinc-200">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-zinc-200">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="break-words leading-7 text-zinc-200">{children}</li>
          ),
          hr: () => <hr className="my-4 border-zinc-800" />,
          pre: ({ children }) => {
            const rawCode = React.Children.toArray(children)
              .map((child) => {
                if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
                  const inner = child.props.children;
                  return Array.isArray(inner) ? inner.join("") : String(inner ?? "");
                }
                return String(child ?? "");
              })
              .join("")
              .trimEnd();

            return (
              <div className="my-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/95">
                <div className="flex items-center justify-end border-b border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1">
                  <SmallCopyButton text={rawCode} title="Copy code block" />
                </div>
                <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-5 text-emerald-300">
                  {children}
                </pre>
              </div>
            );
          },
          code: ({ className, children, ...props }) => {
            if (className) {
              return (
                <code className={`font-mono text-xs ${className}`} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-xs text-amber-300"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-zinc-800 bg-zinc-900 px-3 py-2 font-mono font-semibold text-zinc-200">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-zinc-800/60 px-3 py-2 text-zinc-300">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
      {isTyping && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-emerald-400 align-middle"
        />
      )}
    </div>
  );
}


function readSessionRoleAndEmail(): { role: string | null; email: string | null } {
  if (typeof document === "undefined") return { role: null, email: null };
  const cookies = Object.fromEntries(
    document.cookie
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const eq = part.indexOf("=");
        if (eq === -1) return [part, ""];
        return [decodeURIComponent(part.slice(0, eq)), decodeURIComponent(part.slice(eq + 1))];
      })
  );
  return {
    role: cookies.user_role || cookies.role || null,
    email: cookies.user_email || cookies.email || null,
  };
}

export function TerminalDashboard({
  initialUser,
  authError,
  forceLoginFirst = true,
}: {
  initialUser: UserInfo | null;
  authError?: string;
  forceLoginFirst?: boolean;
}) {
  const [activeScanTab, setActiveScanTab] = React.useState<'default' | 'project-scan'>('default');
  const dispatch = useAppDispatch();
  const {
    user,
    healthStatus,
    latencyMs,
    prompt,
    model,
    running,
    terminalLogs,
  } = useAppSelector((state) => state.orchestrator);

  const [activeNav, setActiveNav] = useState<NavSection>("console");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [responseBoxOpen, setResponseBoxOpen] = useState(false);
  const [virtualStep, setVirtualStep] = useState(0);
  const [fullLlmOutput, setFullLlmOutput] = useState<string>("");
  const [displayedLlmOutput, setDisplayedLlmOutput] = useState<string>("");
  const [isStreamingText, setIsStreamingText] = useState(false);

  const virtualTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const runGenerationRef = useRef(0);

  function clearVirtualTimer() {
    if (virtualTimerRef.current) {
      clearInterval(virtualTimerRef.current);
      virtualTimerRef.current = null;
    }
  }

  function clearStreamTimer() {
    if (streamTimerRef.current) {
      clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }

  function resetResponsePanel() {
    runGenerationRef.current += 1;
    clearVirtualTimer();
    clearStreamTimer();
    setIsStreamingText(false);
    setVirtualStep(0);
    setFullLlmOutput("");
    setDisplayedLlmOutput("");
    setResponseBoxOpen(false);
  }

  function startStreamMarkdown(markdownText: string, genId: number) {
    clearStreamTimer();
    if (!markdownText) {
      setDisplayedLlmOutput("");
      setIsStreamingText(false);
      return;
    }

    setDisplayedLlmOutput("");
    setIsStreamingText(true);

    let cursor = 0;
    const total = markdownText.length;
    const stepSize = total > 1800 ? 8 : total > 600 ? 4 : 2;

    streamTimerRef.current = setInterval(() => {
      if (runGenerationRef.current !== genId) {
        clearStreamTimer();
        return;
      }

      cursor = Math.min(total, cursor + stepSize);
      setDisplayedLlmOutput(markdownText.slice(0, cursor));

      if (cursor >= total) {
        clearStreamTimer();
        setIsStreamingText(false);
      }
    }, 18);
  }

  useEffect(() => {
    return () => {
      clearVirtualTimer();
      clearStreamTimer();
    };
  }, []);

  useEffect(() => {
    dispatch(
      hydrateSession({
        user: initialUser,
        authError,
        forceLoginFirst,
      })
    );
  }, [dispatch, initialUser, authError, forceLoginFirst]);

  const isLocked = forceLoginFirst ? !user : !user;
  const isHealthy = healthStatus === "HEALTHY";
  const numericLatency = Number.isFinite(Number(latencyMs)) ? Number(latencyMs) : 0;

  async function checkHealth() {
    if (isLocked || checkingHealth) return;
    setCheckingHealth(true);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/stack/health", { cache: "no-store" });
      const elapsed = Math.round(performance.now() - t0);
      dispatch(setLatencyMs(elapsed));
      if (res.status === 401) {
        dispatch(clearSessionState());
        return;
      }
      const data = await res.json().catch(() => ({}));
      dispatch(
        setHealthResult({
          healthStatus: res.ok ? "HEALTHY" : `HTTP_${res.status}`,
          latencyMs: elapsed,
        })
      );
      dispatch(
        appendLog(
          `[GET /api/stack/health] -> ${res.status} (${elapsed}ms) ${JSON.stringify(data)}`
        )
      );
    } catch (err) {
      dispatch(
        setHealthResult({
          healthStatus: "ERROR",
          latencyMs: Math.round(performance.now() - t0),
        })
      );
      dispatch(appendLog(`[ERR /api/stack/health] -> ${(err as Error).message}`));
    } finally {
      setCheckingHealth(false);
    }
  }

  async function runLlmTest(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked || running) return;

    runGenerationRef.current += 1;
    const genId = runGenerationRef.current;

    clearVirtualTimer();
    clearStreamTimer();
    setIsStreamingText(false);
    setFullLlmOutput("");
    setDisplayedLlmOutput("");
    setResponseBoxOpen(true);
    setVirtualStep(1);

    virtualTimerRef.current = setInterval(() => {
      if (runGenerationRef.current !== genId) {
        clearVirtualTimer();
        return;
      }
      setVirtualStep((prev) => (prev < VIRTUAL_LOAD_LINES.length ? prev + 1 : prev));
    }, 320);

    dispatch(setRunning(true));
    const t0 = performance.now();
    dispatch(appendLog(`[POST /api/llm/test] model=${model} prompt="${prompt}"`));

    try {
      const res = await fetch("/api/llm/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, model }),
      });
      const elapsed = Math.round(performance.now() - t0);
      dispatch(setLatencyMs(elapsed));

      clearVirtualTimer();
      if (runGenerationRef.current !== genId) return;

      if (res.status === 401) {
        resetResponsePanel();
        dispatch(clearSessionState());
        return;
      }

      const text = await res.text();
      const formatted = extractLlmMarkdown(text);
      setFullLlmOutput(formatted);
      startStreamMarkdown(formatted, genId);

      dispatch(
        appendLog(
          `[RES /api/llm/test] (${res.status}, ${elapsed}ms) -> streaming (${formatted.length} chars)`
        )
      );
    } catch (err) {
      clearVirtualTimer();
      if (runGenerationRef.current !== genId) return;
      const errMsg = `[ERR /api/llm/test] -> ${(err as Error).message}`;
      dispatch(appendLog(errMsg));
      setFullLlmOutput(errMsg);
      startStreamMarkdown(errMsg, genId);
    } finally {
      clearVirtualTimer();
      if (runGenerationRef.current === genId) {
        dispatch(setRunning(false));
      }
    }
  }

  async function handleLogout() {
    setDrawerOpen(false);
    resetResponsePanel();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    dispatch(clearSessionState());
    dispatch(setUser(null));
    dispatch(appendLog("[AUTH] session cleared"));
  }

  useEffect(() => {
    if (isLocked) return;

    const controller = new AbortController();
    let active = true;

    const runInitialHealthCheck = async () => {
      const t0 = performance.now();
      try {
        const res = await fetch("/api/stack/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!active) return;

        const elapsed = Math.round(performance.now() - t0);
        dispatch(setLatencyMs(elapsed));

        if (res.status === 401) {
          dispatch(clearSessionState());
          return;
        }

        const data = await res.json().catch(() => ({}));
        if (!active) return;

        dispatch(
          setHealthResult({
            healthStatus: res.ok ? "HEALTHY" : `HTTP_${res.status}`,
            latencyMs: elapsed,
          })
        );
        dispatch(
          appendLog(
            `[GET /api/stack/health] -> ${res.status} (${elapsed}ms) ${JSON.stringify(data)}`
          )
        );
      } catch (err) {
        if (!active || (err as Error).name === "AbortError") return;
        dispatch(
          setHealthResult({
            healthStatus: "ERROR",
            latencyMs: Math.round(performance.now() - t0),
          })
        );
        dispatch(appendLog(`[ERR /api/stack/health] -> ${(err as Error).message}`));
      }
    };

    void runInitialHealthCheck();

    return () => {
      active = false;
      controller.abort();
    };
  }, [dispatch, isLocked]);

  const selectNav = (id: NavSection) => {
    setActiveNav(id);
    setDrawerOpen(false);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-cyan-500/30 selection:text-cyan-200">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:32px_32px]"
        />

        <motion.div
          aria-hidden={isLocked}
          animate={
            isLocked
              ? { filter: "blur(10px)", scale: 1.01, opacity: 0.45 }
              : { filter: "blur(0px)", scale: 1, opacity: 1 }
          }
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`relative z-10 flex min-h-screen flex-col ${
            isLocked ? "pointer-events-none select-none" : ""
          }`}
        >
          {/* 1. TOP HEADER */}
          <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/85 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <motion.span
                    animate={{ scale: [1, 1.7, 1], opacity: [0.75, 0, 0.75] }}
                    transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                    className={`absolute inline-flex h-full w-full rounded-full ${
                      isHealthy ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                      isHealthy ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                </span>
                <span className="truncate font-mono text-xs font-semibold tracking-wider text-zinc-100 sm:text-sm">
                  ORCHESTRATOR // DASHBOARD
                </span>
                <span className="hidden rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300 md:inline-block">
                  {healthStatus} · {numericLatency}ms
                </span>
              </div>

              <div className="flex items-center gap-2.5 sm:gap-3">
                {user?.email && (
                  <span className="hidden max-w-[220px] truncate font-mono text-xs text-zinc-400 sm:inline">
                    {user.email}
                  </span>
                )}
                {user && !isLocked && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={handleLogout}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900/90 px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-rose-500/40 hover:bg-rose-950/30 hover:text-rose-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>logout</span>
                  </motion.button>
                )}
              </div>
            </div>
          </header>

          {/* BODY SHELL: 2. SIDEBAR (lg+) + MAIN CONTENT */}
          <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-8 lg:px-8">
            <aside className="hidden w-64 shrink-0 lg:block">
              <div className="sticky top-20 space-y-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-3.5 backdrop-blur-md">
                <div className="px-2 pt-1">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Workspace Navigation
                  </p>
                </div>

                <nav aria-label="Sidebar navigation" className="space-y-1.5">
                  {NAV_ITEMS.filter((item) => item.id !== "project-scan" || ["SUPER_ADMIN", "SUPERADMIN"].includes((getScanSessionMeta().role || "").trim().toUpperCase())).map((item) => {
                    const Icon = item.icon;
                    const active = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectNav(item.id)}
                        className={`relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          active ? "text-white" : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="desktopSidebarIndicator"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-xl border border-cyan-500/35 bg-cyan-500/12"
                          />
                        )}
                        <span className="relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/90">
                          <Icon className="h-3.5 w-3.5 text-cyan-300" />
                        </span>
                        <span className="relative z-10 min-w-0">
                          <span className="block font-mono text-xs font-semibold">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-zinc-400">
                            {item.desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
<button type="button" onClick={() => { if (typeof setActiveScanTab === 'function') setActiveScanTab('project-scan'); }} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-mono text-xs text-amber-300 hover:bg-amber-500/10"><span>[SCAN]</span><span>Project Scan</span></button>
                </nav>

                <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/75 p-3 font-mono text-[11px]">
                  <div className="flex items-center justify-between text-zinc-400">
                    <span>Orchestrator</span>
                    <span className="text-emerald-400">:3000</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-zinc-400">
                    <span>Dashboard</span>
                    <span className="text-cyan-400">:3001</span>
                  </div>
                </div>
              </div>
            </aside>

            <main className="min-w-0 flex-1 space-y-4 sm:space-y-5">
              <BlurFade delay={0.04} inView>
                <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">Health</span>
                      <ShieldCheck
                        className={`h-4 w-4 ${isHealthy ? "text-emerald-400" : "text-amber-400"}`}
                      />
                    </div>
                    <div
                      className={`mt-2 font-mono text-xl font-bold ${
                        isHealthy ? "text-emerald-400" : "text-amber-300"
                      }`}
                    >
                      {healthStatus}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">Stack &amp; queue status</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">Latency</span>
                      <Activity className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-1 font-mono text-xl font-bold text-cyan-300">
                      <NumberTicker value={numericLatency} className="text-cyan-300" />
                      <span className="text-xs font-normal text-zinc-400">ms</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">Last measured RTT</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">Model</span>
                      <Cpu className="h-4 w-4 text-violet-400" />
                    </div>
                    <div className="mt-2 truncate font-mono text-base font-semibold text-zinc-100">
                      {model || "default"}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">Target LLM endpoint</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">Logs</span>
                      <Server className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5 font-mono text-xl font-bold text-zinc-100">
                      <NumberTicker value={terminalLogs.length} className="text-zinc-100" />
                      <span className="text-xs font-normal text-zinc-400">lines</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {running ? "Running test..." : isStreamingText ? "Streaming..." : "Idle"}
                    </p>
                  </MagicSpotlightCard>
                </section>
              </BlurFade>

              <AnimatePresence mode="wait">

                {activeNav === "project-scan" && (
                  <motion.div
                    key="project-scan"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <ProjectLayerScanner
                      userRole={((user as { role?: string | null; email?: string | null } | null)?.role || getScanSessionMeta().role || (((user as { email?: string | null } | null)?.email || getScanSessionMeta().email || "").toLowerCase() === "tranthanhvinh242@gmail.com" ? "SUPER_ADMIN" : null))}
                      userEmail={((user as { email?: string | null } | null)?.email || getScanSessionMeta().email || null)}
                    />
                  </motion.div>
                )}

                {activeNav === "console" && (
                  <motion.div
                    key="console"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* 1. LLM Response Card */}
                    {responseBoxOpen && (
                      <section className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-zinc-950/95 shadow-xl">
                        <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/70 px-4 py-2.5 font-mono text-xs text-zinc-300">
                          <span className="flex items-center gap-2 text-emerald-400">
                            <span>llm.response</span>
                            <span className="text-zinc-500">({model})</span>
                            {running && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                                loading
                              </span>
                            )}
                            {!running && isStreamingText && (
                              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300">
                                typing
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            <SmallCopyButton text={fullLlmOutput} title="Copy response" />
                            <button
                              type="button"
                              onClick={resetResponsePanel}
                              className="rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        {running ? (
                          <VirtualLoadingLines activeModel={model} visibleCount={virtualStep} />
                        ) : (
                          <MarkdownOutputView
                            content={displayedLlmOutput}
                            isTyping={isStreamingText}
                          />
                        )}
                      </section>
                    )}

                    {/* 2. Horizontal Chat Input Bar below llm.response */}
                    <form
                      onSubmit={runLlmTest}
                      className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 backdrop-blur-md sm:flex-row sm:items-end"
                    >
                      <div className="shrink-0 sm:w-40">
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          Model
                        </label>
                        <input
                          value={model}
                          onChange={(e) => dispatch(setModel(e.target.value))}
                          placeholder="model (e.g. fast-llm)"
                          className="min-h-10 w-full rounded-xl border border-zinc-700/90 bg-zinc-950/90 px-3 py-2 font-mono text-xs text-zinc-100 outline-none transition focus:border-cyan-400"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          Prompt
                        </label>
                        <input
                          value={prompt}
                          onChange={(e) => dispatch(setPrompt(e.target.value))}
                          placeholder="Enter prompt for /api/llm/test..."
                          className="min-h-10 w-full rounded-xl border border-zinc-700/90 bg-zinc-950/90 px-3.5 py-2 font-mono text-xs text-zinc-100 outline-none transition focus:border-cyan-400"
                        />
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <motion.button
                          type="submit"
                          disabled={running}
                          whileHover={{ scale: 1.015 }}
                          whileTap={{ scale: 0.97 }}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>{running ? "RUNNING..." : "RUN /llm/test"}</span>
                        </motion.button>

                        <motion.button
                          type="button"
                          disabled={checkingHealth}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={checkHealth}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950/90 px-3 py-2 font-mono text-xs font-medium text-zinc-200 transition hover:border-cyan-500/40 hover:bg-zinc-800/80 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${checkingHealth ? "animate-spin" : ""}`}
                          />
                          <span>HEALTH</span>
                        </motion.button>
                      </div>
                    </form>

                    {/* 3. Console Log */}
                    <section className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-black/90 shadow-xl">
                      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/60 px-4 py-2.5 font-mono text-xs text-zinc-400">
                        <span className="flex items-center gap-2">
                          <TerminalIcon className="h-3.5 w-3.5 text-emerald-400" />
                          <span>console.log</span>
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {terminalLogs.length} lines
                        </span>
                      </div>

                      <div className="h-[340px] overflow-y-auto p-3.5 font-mono text-xs leading-6 sm:h-[380px] sm:p-4">
                        <AnimatePresence initial={false}>
                          {terminalLogs.map((item) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, x: -6 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.16 }}
                              className="whitespace-pre-wrap break-all text-zinc-300"
                            >
                              {item.text}
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    </section>
                  </motion.div>
                )}

                {activeNav === "telemetry" && (
                  <motion.div
                    key="telemetry"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                  >
                    <MagicSpotlightCard className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-mono text-sm font-semibold text-zinc-100">
                            Service Telemetry &amp; Health Probe
                          </h2>
                          <p className="mt-1 text-xs text-zinc-400">
                            Check real-time status from <code className="text-zinc-200">/api/stack/health</code>.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={checkHealth}
                          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-cyan-400 px-3.5 py-2 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Run Health Check</span>
                        </button>
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 font-mono text-xs">
                          <span className="text-zinc-400">Status</span>
                          <p className="mt-1 font-semibold text-emerald-400">{healthStatus}</p>
                        </div>
                        <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 font-mono text-xs">
                          <span className="text-zinc-400">Round-Trip</span>
                          <p className="mt-1 font-semibold text-cyan-300">{numericLatency} ms</p>
                        </div>
                        <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 font-mono text-xs">
                          <span className="text-zinc-400">Operator</span>
                          <p className="mt-1 truncate font-semibold text-zinc-100">
                            {user?.email || "N/A"}
                          </p>
                        </div>
                      </div>
                    </MagicSpotlightCard>
                  </motion.div>
                )}

                {activeNav === "routes" && (
                  <motion.div
                    key="routes"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                  >
                    <MagicSpotlightCard className="p-5">
                      <h2 className="font-mono text-sm font-semibold text-zinc-100">
                        Proxy Endpoints &amp; Active Session
                      </h2>
                      <ul className="mt-4 divide-y divide-zinc-800/80 font-mono text-xs">
                        <li className="flex items-center justify-between gap-2 py-2.5">
                          <span className="text-zinc-300">/api/stack/health</span>
                          <span className="text-emerald-400">GET</span>
                        </li>
                        <li className="flex items-center justify-between gap-2 py-2.5">
                          <span className="text-zinc-300">/api/llm/test</span>
                          <span className="text-cyan-400">POST</span>
                        </li>
                        <li className="flex items-center justify-between gap-2 py-2.5">
                          <span className="text-zinc-300">/orchestrator/auth/approval/confirm</span>
                          <span className="text-amber-300">Nginx -&gt; :3000</span>
                        </li>
                      </ul>
                    </MagicSpotlightCard>
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </div>
        </motion.div>

        {/* 3. FIXED BOTTOM NAVIGATION */}
        <nav
          aria-label="Bottom navigation"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto flex h-16 max-w-2xl items-center justify-around px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectNav(item.id)}
                  className={`relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl font-mono text-[11px] transition ${
                    active ? "text-cyan-300 font-semibold" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.shortLabel}</span>
                  {active && (
                    <motion.span
                      layoutId="bottomNavDot"
                      className="h-1 w-5 rounded-full bg-cyan-400"
                    />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              aria-label="Open menu drawer"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl font-mono text-[11px] text-zinc-200 transition hover:bg-zinc-900"
            >
              {drawerOpen ? <X className="h-4 w-4 text-cyan-300" /> : <Menu className="h-4 w-4" />}
              <span>Menu</span>
            </button>
          </div>
        </nav>

        {/* 4. HAMBURGER SLIDE-OVER DRAWER */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
            >
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="flex h-full w-72 max-w-[82vw] flex-col justify-between border-r border-zinc-800 bg-zinc-950 p-4"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      Orchestrator Menu
                    </span>
                    <button
                      type="button"
                      aria-label="Close menu drawer"
                      onClick={() => setDrawerOpen(false)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:bg-zinc-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = activeNav === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectNav(item.id)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-mono text-xs transition ${
                            active
                              ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-200 font-semibold"
                              : "text-zinc-300 hover:bg-zinc-900"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {user && !isLocked && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-2 font-mono text-xs text-rose-200 hover:bg-rose-950/50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out ({user.email})</span>
                  </button>
                )}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Locked Auth Overlay */}
        <AnimatePresence>
          {isLocked && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-md"
            >
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-2xl sm:p-6"
              >
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                  <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-amber-400">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>auth required</span>
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">/dashboard</span>
                </div>

                <h1 className="mt-4 text-lg font-semibold text-zinc-100">
                  Sign in with Google
                </h1>
                <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                  Authenticate first to unlock the console and route requests through{" "}
                  <code className="text-zinc-200">/api/*</code>.
                </p>

                {authError && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 font-mono text-xs text-red-300"
                  >
                    Auth error: {authError}
                  </motion.div>
                )}

                <motion.a
                  href="/api/auth/google/start"
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  className="mt-5 flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.5-1.14 2.77-2.4 3.62v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.26v3.11C3.23 21.3 7.28 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.28c-.24-.72-.38-1.49-.38-2.28s.14-1.56.38-2.28V6.61H1.26A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.26 5.39l4.02-3.11z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.28 0 3.23 2.7 1.26 6.61l4.02 3.11c.95-2.85 3.6-4.97 6.72-4.97z"
                    />
                  </svg>
                  <span>Login with Google</span>
                </motion.a>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="my-4">
        <ProjectLayerScanner
          userRole={readSessionRoleAndEmail().role}
          userEmail={readSessionRoleAndEmail().email}
        />
      </div>

    </MotionConfig>
  );
}
