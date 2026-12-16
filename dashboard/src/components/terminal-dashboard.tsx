"use client";

import Link from "next/link";

import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";
import React, { useEffect, useRef, useState } from "react";
import { ProjectLayerScanner } from './admin/project-layer-scanner';
import { WindowsFileExplorer } from "@/components/admin/windows-file-explorer";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Activity,
  ChevronDown,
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
  Languages,
  ShieldAlert,
  ShieldCheck,
  Terminal as TerminalIcon,
  X,
  Home,
 Folder } from "lucide-react";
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

type NavSection = "console" | "telemetry" | "routes" | "project-scan" | "users" | "root-explorer";

type LlmStageStatus = "pending" | "running" | "done" | "error";

interface LlmStageItem {
  id: string;
  label: string;
  status: LlmStageStatus;
  detail?: string;
}

function buildInitialLlmStages(targetModel: string): LlmStageItem[] {
  const mdl = targetModel || "fast-llm";
  return [
    {
      id: "dispatch",
      label: "[stage 1/3] Dispatching prompt payload to /api/llm/test",
      status: "running",
      detail: "sending payload...",
    },
    {
      id: "upstream",
      label: "[stage 2/3] Proxying /api/llm/test -> NestJS /orchestrator/llm/test",
      status: "pending",
      detail: "waiting",
    },
    {
      id: "nestjs",
      label: `[stage 3/3] NestJS / LiteLLM completion (${mdl})`,
      status: "pending",
      detail: "waiting",
    },
  ];
}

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
  {
    id: "root-explorer",
    label: "Root Explorer (/root/workspaces)",
    shortLabel: "Root FS",
    desc: "Realtime /root/workspaces file explorer (SUPER_ADMIN)",
    icon: Folder,
  },
  {
    id: "users",
    label: "Admin",
    shortLabel: "Admin",
    desc: "Users & Blacklist",
    icon: ShieldAlert,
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
  stages,
}: {
  activeModel: string;
  stages?: LlmStageItem[];
}) {
  const list: LlmStageItem[] =
    stages && stages.length > 0
      ? stages
      : buildInitialLlmStages(activeModel);

  return (
    <div className="space-y-2 p-4 font-mono text-xs sm:p-5">
      <div className="mb-2 flex items-center gap-2 text-cyan-300">
        <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
        <span>Live NestJS / LLM progress ({activeModel || "fast-llm"})...</span>
      </div>
      {list.map((stage) => {
        const badgeClass =
          stage.status === "done"
            ? "text-emerald-400"
            : stage.status === "error"
            ? "text-rose-400"
            : stage.status === "running"
            ? "text-amber-300"
            : "text-zinc-500";
        const statusText = stage.detail
          ? `${stage.status === "running" ? "running..." : stage.status} · ${stage.detail}`
          : stage.status === "running"
          ? "running..."
          : stage.status;

        return (
          <div
            key={stage.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 text-zinc-300"
          >
            <span className="truncate">{stage.label}</span>
            <span className={`shrink-0 text-[11px] ${badgeClass}`}>
              {statusText}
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
  const [llmStages, setLlmStages] = useState<LlmStageItem[]>(() => buildInitialLlmStages("fast-llm"));
  const [activeScanTab, setActiveScanTab] = React.useState<'default' | 'project-scan'>('default');
  const { locale, dict: t, toggleLocale } = useI18n();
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
  const isSuperAdmin = (user?.role || "").trim().toUpperCase().replaceAll("-", "_") === "SUPER_ADMIN";
  const visibleNavItems = NAV_ITEMS.filter((item) => (item.id !== "users" && item.id !== "root-explorer") || isSuperAdmin).map((item) => {
    if (item.id === "console") {
      return { ...item, label: t.consoleLabel, shortLabel: t.consoleShort, desc: t.consoleDesc };
    }
    if (item.id === "telemetry") {
      return { ...item, label: t.telemetryLabel, shortLabel: t.telemetryShort, desc: t.telemetryDesc };
    }
    if (item.id === "routes") {
      return { ...item, label: t.routesLabel, shortLabel: t.routesShort, desc: t.routesDesc };
    }
    if (item.id === "project-scan") {
      return { ...item, label: "Project Scan", shortLabel: "Scan", desc: item.desc };
    }
    if (item.id === "root-explorer") {
      return { ...item, label: "Root Explorer (/root/workspaces)", shortLabel: "Root FS", desc: item.desc };
    }
    return { ...item, label: t.adminLabel, shortLabel: t.adminShort, desc: t.adminDesc };
  });
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(true);
  const [adminSubSection, setAdminSubSection] = useState<"all" | "users" | "blacklist">("all");

  interface AdminUserItem {
    id: string;
    email: string;
    name: string;
    role: string;
    status: "pending" | "approved" | "blacklisted";
    blacklistedReason?: string;
    lastLoginAt?: string | null;
  }

  interface BlacklistItem {
    id: string;
    email: string;
    name: string;
    status: string;
    blacklistedAt?: string | null;
    blacklistedReason?: string;
  }

  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [blacklistItems, setBlacklistItems] = useState<BlacklistItem[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminMessage, setAdminMessage] = useState<string>("");
  const [userSearch, setUserSearch] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState("operator");
  const [newUserStatus, setNewUserStatus] = useState<"pending" | "approved" | "blacklisted">("approved");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserRole, setEditUserRole] = useState("operator");
  const [editUserStatus, setEditUserStatus] = useState<"pending" | "approved" | "blacklisted">("approved");
  const [editUserReason, setEditUserReason] = useState("");
  const [blEmail, setBlEmail] = useState("");
  const [blName, setBlName] = useState("");
  const [blReason, setBlReason] = useState("");

  async function loadAdminData(queryText = userSearch) {
    if (!isSuperAdmin) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const qs = queryText.trim() ? `?q=${encodeURIComponent(queryText.trim())}` : "";
      const [usersRes, blRes] = await Promise.all([
        fetch(`/api/admin/users${qs}`, { cache: "no-store" }),
        fetch("/api/admin/blacklist", { cache: "no-store" }),
      ]);
      const usersData = await usersRes.json().catch(() => ({}));
      const blData = await blRes.json().catch(() => ({}));
      if (!usersRes.ok) {
        setAdminMessage(usersData?.error || `Failed to load users (${usersRes.status})`);
      } else {
        setAdminUsers(Array.isArray(usersData?.items) ? usersData.items : []);
      }
      if (!blRes.ok) {
        setAdminMessage(blData?.error || `Failed to load blacklist (${blRes.status})`);
      } else {
        setBlacklistItems(Array.isArray(blData?.items) ? blData.items : []);
      }
    } catch (err) {
      setAdminMessage((err as Error).message || "Network error loading admin data");
    } finally {
      setAdminLoading(false);
    }
  }

  useEffect(() => {
    if (!isSuperAdmin && (activeNav === "users" || activeNav === "root-explorer")) {
      setActiveNav("console");
    }
  }, [isSuperAdmin, activeNav]);

  useEffect(() => {
    if (isSuperAdmin && activeNav === "users") {
      void loadAdminData(userSearch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, activeNav]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin || !newUserEmail.trim()) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          name: newUserName.trim(),
          role: newUserRole.trim() || "operator",
          status: newUserStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMessage(data?.error || `Create user failed (${res.status})`);
      } else {
        setNewUserEmail("");
        setNewUserName("");
        setAdminMessage(t.msgSavedUser);
        await loadAdminData();
      }
    } finally {
      setAdminLoading(false);
    }
  }

  function startEditUser(u: AdminUserItem) {
    setEditingUserId(u.id);
    setEditUserName(u.name || "");
    setEditUserRole(u.role || "operator");
    setEditUserStatus(u.status || "approved");
    setEditUserReason(u.blacklistedReason || "");
  }

  async function handleSaveUser(id: string) {
    if (!isSuperAdmin) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editUserName.trim(),
          role: editUserRole.trim() || "operator",
          status: editUserStatus,
          blacklistedReason: editUserReason.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMessage(data?.error || `Update user failed (${res.status})`);
      } else {
        setEditingUserId(null);
        setAdminMessage(t.msgUpdatedUser);
        await loadAdminData();
      }
    } finally {
      setAdminLoading(false);
    }
  }

  async function handleDeleteUser(id: string) {
    if (!isSuperAdmin) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMessage(data?.error || `Delete user failed (${res.status})`);
      } else {
        setAdminMessage(t.msgDeletedUser);
        await loadAdminData();
      }
    } finally {
      setAdminLoading(false);
    }
  }

  async function handleAddBlacklist(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin || !blEmail.trim()) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const res = await fetch("/api/admin/blacklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: blEmail.trim(),
          name: blName.trim(),
          reason: blReason.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMessage(data?.error || `Blacklist failed (${res.status})`);
      } else {
        setBlEmail("");
        setBlName("");
        setBlReason("");
        setAdminMessage(t.msgAddedBlacklist);
        await loadAdminData();
      }
    } finally {
      setAdminLoading(false);
    }
  }

  async function handleRemoveBlacklist(email: string) {
    if (!isSuperAdmin) return;
    setAdminLoading(true);
    setAdminMessage("");
    try {
      const res = await fetch(`/api/admin/blacklist?email=${encodeURIComponent(email)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMessage(data?.error || `Remove blacklist failed (${res.status})`);
      } else {
        setAdminMessage(`${t.msgRemovedBlacklist} ${email}`);
        await loadAdminData();
      }
    } finally {
      setAdminLoading(false);
    }
  }
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingOpen, setSettingOpen] = useState(false);
    const [themeMode, setThemeMode] = useState<"dark" | "light">(() => {
    try {
      const saved = window.localStorage.getItem("orchestrator_theme");
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("orchestrator_theme", themeMode);
      const rootEl = document.documentElement;
      rootEl.dataset.theme = themeMode;
      window.dispatchEvent(new CustomEvent("orchestrator:theme-change", { detail: themeMode }));
      if (themeMode === "dark") {
        rootEl.classList.add("dark");
      } else {
        rootEl.classList.remove("dark");
      }
    } catch {}
  }, [themeMode]);

  const toggleThemeMode = () => {
    setThemeMode((prev) => (prev === "dark" ? "light" : "dark"));
  };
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
  const isLight = themeMode === "light";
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

    const activeMdl = model.trim() || "fast-llm";
    const initialStages = buildInitialLlmStages(activeMdl);
    setLlmStages(initialStages);

    dispatch(setRunning(true));
    const t0 = performance.now();
    dispatch(appendLog(`[POST /api/llm/test] model=${activeMdl} prompt="${prompt}"`));

    try {
      const reqPromise = fetch("/api/llm/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, model: activeMdl }),
      });

      setLlmStages([
        { ...initialStages[0], status: "done", detail: "dispatched" },
        { ...initialStages[1], status: "running", detail: "awaiting response..." },
        { ...initialStages[2], status: "pending", detail: "queued" },
      ]);

      const res = await reqPromise;
      const elapsed = Math.round(performance.now() - t0);

      if (runGenerationRef.current !== genId) return;

      if (res.status === 401) {
        setLlmStages([
          { ...initialStages[0], status: "done", detail: "dispatched" },
          { ...initialStages[1], status: "error", detail: "HTTP 401" },
          { ...initialStages[2], status: "error", detail: "unauthorized" },
        ]);
        resetResponsePanel();
        dispatch(clearSessionState());
        return;
      }

      setLlmStages([
        { ...initialStages[0], status: "done", detail: "dispatched" },
        { ...initialStages[1], status: "done", detail: `HTTP ${res.status} (${elapsed}ms)` },
        { ...initialStages[2], status: "running", detail: "parsing NestJS payload..." },
      ]);

      const text = await res.text();
      if (runGenerationRef.current !== genId) return;

      let parsedJson: Record<string, unknown> | null = null;
      try {
        const tmp = JSON.parse(text);
        if (tmp && typeof tmp === "object" && !Array.isArray(tmp)) {
          parsedJson = tmp as Record<string, unknown>;
        }
      } catch {
        parsedJson = null;
      }

      const nestLatency =
        typeof parsedJson?.latencyMs === "number" && Number.isFinite(parsedJson.latencyMs)
          ? Math.round(parsedJson.latencyMs)
          : elapsed;
      dispatch(setLatencyMs(nestLatency));

      const nestModel =
        typeof parsedJson?.model === "string" && parsedJson.model.trim()
          ? parsedJson.model.trim()
          : activeMdl;
      const persistedFlag =
        typeof parsedJson?.persisted === "boolean"
          ? parsedJson.persisted
            ? "persisted:true"
            : "persisted:false"
          : undefined;

      const stage3Ok = res.ok && parsedJson?.ok !== false;
      const stage3Detail = [
        `model=${nestModel}`,
        `${nestLatency}ms`,
        persistedFlag,
        !res.ok ? `HTTP ${res.status}` : undefined,
      ]
        .filter(Boolean)
        .join(" · ");

      setLlmStages([
        { ...initialStages[0], status: "done", detail: "dispatched" },
        { ...initialStages[1], status: "done", detail: `HTTP ${res.status} (${elapsed}ms)` },
        {
          ...initialStages[2],
          status: stage3Ok ? "done" : "error",
          detail: stage3Detail,
        },
      ]);

      const formatted = extractLlmMarkdown(text);
      setFullLlmOutput(formatted);
      startStreamMarkdown(formatted, genId);

      dispatch(
        appendLog(
          `[RES /api/llm/test] (HTTP ${res.status}, net=${elapsed}ms, nest=${nestLatency}ms, model=${nestModel}${persistedFlag ? ", " + persistedFlag : ""}) -> ${formatted.length} chars`
        )
      );
    } catch (err) {
      if (runGenerationRef.current !== genId) return;
      const errMsg = `[ERR /api/llm/test] -> ${(err as Error).message}`;
      setLlmStages([
        { ...initialStages[0], status: "done", detail: "dispatched" },
        { ...initialStages[1], status: "error", detail: (err as Error).message },
        { ...initialStages[2], status: "error", detail: "failed" },
      ]);
      dispatch(appendLog(errMsg));
      setFullLlmOutput(errMsg);
      startStreamMarkdown(errMsg, genId);
    } finally {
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
                    <span>{t.logoutBtn}</span>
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
                    {t.workspaceNav}
                  </p>
                </div>

                <nav aria-label="Sidebar navigation" className="space-y-1.5">
                  {NAV_ITEMS.filter((item) => item.id !== "project-scan" || ["SUPER_ADMIN", "SUPERADMIN"].includes((getScanSessionMeta().role || "").trim().toUpperCase())).map((item) => {

                    const Icon = item.icon;
                    const active = activeNav === item.id;

                                        if (item.id === "users") {
                      return (
                        <div key={item.id} className="space-y-1">
                          <div
                            className={`relative flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left transition-colors ${
                              active
                                ? "border border-cyan-500/30 bg-cyan-500/12 text-cyan-200"
                                : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                selectNav("users");
                                setAdminSubSection("all");
                                setAdminDropdownOpen(true);
                              }}
                              className="flex min-w-0 flex-1 items-start gap-3 text-left"
                            >
                              <Icon
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  active ? "text-cyan-300" : "text-zinc-400"
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-mono text-xs font-semibold">{item.label}</div>
                                <div className="truncate text-[11px] text-zinc-500">
                                  {item.desc}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              aria-label="Toggle Admin menu"
                              onClick={() => setAdminDropdownOpen((prev: boolean) => !prev)}
                              className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                            >
                              <ChevronDown
                                className={`h-4 w-4 transition-transform ${
                                  adminDropdownOpen ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          </div>

                          <AnimatePresence initial={false}>
                            {adminDropdownOpen && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.18 }}
                                className="ml-6 overflow-hidden border-l border-zinc-800 pl-2.5 font-mono text-xs"
                              >
                                <div className="space-y-1 py-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectNav("users");
                                      setAdminSubSection("users");
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                                      active && adminSubSection === "users"
                                        ? "bg-cyan-500/15 font-semibold text-cyan-200"
                                        : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                                    }`}
                                  >
                                    <span>{t.usersSub}</span>
                                    <span className="text-[10px] text-cyan-400/80">{t.usersBadge}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectNav("users");
                                      setAdminSubSection("blacklist");
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                                      active && adminSubSection === "blacklist"
                                        ? "bg-rose-500/15 font-semibold text-rose-200"
                                        : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                                    }`}
                                  >
                                    <span>{t.blacklistSub}</span>
                                    <span className="text-[10px] text-rose-400/80">{t.blacklistBadge}</span>
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectNav(item.id)}
                        className={`relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          active
                            ? "text-cyan-200"
                            : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="sidebarActivePill"
                            transition={{ type: "spring", stiffness: 380, damping: 32 }}
                            className="absolute inset-0 rounded-xl border border-cyan-500/30 bg-cyan-500/12"
                          />
                        )}
                        <Icon
                          className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 ${
                            active ? "text-cyan-300" : "text-zinc-400"
                          }`}
                        />
                        <div className="relative z-10 min-w-0 flex-1">
                          <div className="font-mono text-xs font-semibold">{item.label}</div>
                          <div className="truncate text-[11px] text-zinc-500">{item.desc}</div>
                        </div>
                      </button>
                    );
                  })}
<button type="button" onClick={() => { if (typeof setActiveScanTab === 'function') setActiveScanTab('project-scan'); }} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-mono text-xs text-amber-300 hover:bg-amber-500/10"><span>[SCAN]</span><span>Project Scan</span></button>
                </nav>
                <div className="mt-auto border-t border-zinc-800/90 pt-3">
                  
                </div>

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
                      <span className="font-mono uppercase tracking-wider">{locale === "vi" ? "Sức khỏe" : "Health"}</span>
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
                    <p className="mt-1 text-xs text-zinc-400">{locale === "vi" ? "Trạng thái stack & hàng đợi" : "Stack & queue status"}</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">{locale === "vi" ? "Độ trễ" : "Latency"}</span>
                      <Activity className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-1 font-mono text-xl font-bold text-cyan-300">
                      <NumberTicker value={numericLatency} className="text-cyan-300" />
                      <span className="text-xs font-normal text-zinc-400">ms</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{locale === "vi" ? "RTT đo gần nhất" : "Last measured RTT"}</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">{locale === "vi" ? "Mô hình" : "Model"}</span>
                      <Cpu className="h-4 w-4 text-violet-400" />
                    </div>
                    <div className="mt-2 truncate font-mono text-base font-semibold text-zinc-100">
                      {model || "default"}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{locale === "vi" ? "Điểm cuối LLM mục tiêu" : "Target LLM endpoint"}</p>
                  </MagicSpotlightCard>

                  <MagicSpotlightCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-mono uppercase tracking-wider">{locale === "vi" ? "Nhật ký" : "Logs"}</span>
                      <Server className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5 font-mono text-xl font-bold text-zinc-100">
                      <NumberTicker value={terminalLogs.length} className="text-zinc-100" />
                      <span className="text-xs font-normal text-zinc-400">{locale === "vi" ? "dòng" : "lines"}</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {running ? (locale === "vi" ? "Đang chạy kiểm thử..." : "Running test...") : isStreamingText ? (locale === "vi" ? "Đang truyền dữ liệu..." : "Streaming...") : (locale === "vi" ? "Nhàn rỗi" : "Idle")}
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
                          <VirtualLoadingLines activeModel={model} stages={llmStages} />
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
                          placeholder={locale === "vi" ? "mô hình (vd: fast-llm)" : "model (e.g. fast-llm)"}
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
                          placeholder={locale === "vi" ? "Nhập prompt cho /api/llm/test..." : "Enter prompt for /api/llm/test..."}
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
            {activeNav === "root-explorer" && isSuperAdmin && (
                  <motion.div
                    key="root-explorer"
                    initial={{ opacity: 0, y: 12, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.99 }}
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className="space-y-4"
                  >
                    <WindowsFileExplorer
                      userRole={user?.role}
                      userEmail={user?.email}
                      rootLabel="/root/workspaces"
                    />
                  </motion.div>
                )}

            {activeNav === "users" && isSuperAdmin && (
                  <motion.div
                    key="users"
                    initial={{ opacity: 0, y: 12, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.99 }}
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className="space-y-5"
                  >
                    <MagicSpotlightCard className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                            <ShieldAlert className="h-3 w-3" />
                            <span>{t.superAdminBadge}</span>
                          </div>
                          <h2 className="font-mono text-base font-semibold tracking-tight text-zinc-100">
                            {t.identityTitle}
                          </h2>
                          <p className="text-xs text-zinc-400">{t.identityDesc}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-950/90 p-1 font-mono text-xs">
                            {(
                              [
                                { id: "all", label: t.allTab },
                                { id: "users", label: t.usersTab },
                                { id: "blacklist", label: t.blacklistTab },
                              ] as const
                            ).map((tab) => {
                              const selected = adminSubSection === tab.id;
                              return (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() => setAdminSubSection(tab.id)}
                                  className={`relative rounded-lg px-3 py-1.5 transition-colors ${
                                    selected ? "text-cyan-200" : "text-zinc-400 hover:text-zinc-200"
                                  }`}
                                >
                                  {selected && (
                                    <motion.span
                                      layoutId="adminSubTabPill"
                                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                                      className="absolute inset-0 rounded-lg border border-cyan-500/30 bg-cyan-500/15"
                                    />
                                  )}
                                  <span className="relative z-10">{tab.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => void loadAdminData(userSearch)}
                            disabled={adminLoading}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 font-mono text-xs font-semibold text-zinc-950 shadow-[0_0_24px_rgba(34,211,238,0.22)] transition hover:bg-cyan-300 disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${adminLoading ? "animate-spin" : ""}`} />
                            <span>{adminLoading ? t.syncing : t.refresh}</span>
                          </motion.button>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            {t.totalAccounts}
                          </div>
                          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100">
                            {adminUsers.length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            {t.approvedOperators}
                          </div>
                          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400">
                            {adminUsers.filter((u) => u.status === "approved").length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            {t.blacklistedEmails}
                          </div>
                          <div className="mt-1 font-mono text-lg font-semibold text-rose-400">
                            {blacklistItems.length}
                          </div>
                        </div>
                      </div>

                      <AnimatePresence>
                        {adminMessage && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 font-mono text-xs text-cyan-200"
                          >
                            {adminMessage}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </MagicSpotlightCard>

                    {(adminSubSection === "all" || adminSubSection === "users") && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        <MagicSpotlightCard className="p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-mono text-sm font-semibold text-zinc-100">
                                {t.usersCrudTitle}
                              </h3>
                              <p className="mt-0.5 text-xs text-zinc-400">{t.usersCrudDesc}</p>
                            </div>
                            <input
                              type="text"
                              value={userSearch}
                              onChange={(e) => setUserSearch(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void loadAdminData(userSearch);
                                }
                              }}
                              placeholder={t.searchUserPlaceholder}
                              className="h-9 w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/50 focus:outline-none sm:w-64"
                            />
                          </div>

                          <form
                            onSubmit={handleCreateUser}
                            className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:grid-cols-12"
                          >
                            <input
                              type="email"
                              required
                              value={newUserEmail}
                              onChange={(e) => setNewUserEmail(e.target.value)}
                              placeholder={t.newEmailPlaceholder}
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/50 focus:outline-none sm:col-span-4"
                            />
                            <input
                              type="text"
                              value={newUserName}
                              onChange={(e) => setNewUserName(e.target.value)}
                              placeholder={t.newNamePlaceholder}
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/50 focus:outline-none sm:col-span-3"
                            />
                            <select
                              value={newUserStatus}
                              onChange={(e) =>
                                setNewUserStatus(e.target.value as "pending" | "approved" | "blacklisted")
                              }
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 font-mono text-xs text-zinc-100 focus:border-cyan-500/50 focus:outline-none sm:col-span-2"
                            >
                              <option value="approved">approved</option>
                              <option value="pending">pending</option>
                              <option value="blacklisted">blacklisted</option>
                            </select>
                            <div className="flex gap-2 sm:col-span-3">
                              <select
                                value={newUserRole}
                                onChange={(e) => setNewUserRole(e.target.value)}
                                className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 font-mono text-xs text-zinc-100 focus:border-cyan-500/50 focus:outline-none"
                              >
                                <option value="operator">operator</option>
                                <option value="super_admin">super_admin</option>
                              </select>
                              <motion.button
                                type="submit"
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.97 }}
                                disabled={adminLoading}
                                className="h-9 shrink-0 rounded-lg bg-emerald-400 px-3.5 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:opacity-50"
                              >
                                {t.addBtn}
                              </motion.button>
                            </div>
                          </form>

                          <div className="overflow-x-auto rounded-xl border border-zinc-800/90 bg-zinc-950/50">
                            <table className="w-full text-left font-mono text-xs">
                              <thead className="border-b border-zinc-800/90 bg-zinc-950/90 text-[11px] uppercase tracking-wider text-zinc-500">
                                <tr>
                                  <th className="px-3.5 py-3">{t.colAccount}</th>
                                  <th className="px-3.5 py-3">{t.colName}</th>
                                  <th className="px-3.5 py-3">{t.colRole}</th>
                                  <th className="px-3.5 py-3">{t.colStatus}</th>
                                  <th className="px-3.5 py-3 text-right">{t.colActions}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-800/70">
                                {adminUsers.map((u) => {
                                  const isEditing = editingUserId === u.id;
                                  return (
                                    <tr key={u.id} className="transition-colors hover:bg-zinc-900/50">
                                      <td className="px-3.5 py-3 text-zinc-100">
                                        <div className="flex items-center gap-2">
                                          <span className="truncate">{u.email}</span>
                                          <SmallCopyButton text={u.email} title="Copy email" />
                                        </div>
                                      </td>
                                      <td className="px-3.5 py-3 text-zinc-300">
                                        {isEditing ? (
                                          <input
                                            type="text"
                                            value={editUserName}
                                            onChange={(e) => setEditUserName(e.target.value)}
                                            className="h-8 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100 focus:border-cyan-500/50 focus:outline-none"
                                          />
                                        ) : (
                                          u.name || "-"
                                        )}
                                      </td>
                                      <td className="px-3.5 py-3">
                                        {isEditing ? (
                                          <select
                                            value={editUserRole}
                                            onChange={(e) => setEditUserRole(e.target.value)}
                                            className="h-8 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100 focus:border-cyan-500/50 focus:outline-none"
                                          >
                                            <option value="operator">operator</option>
                                            <option value="super_admin">super_admin</option>
                                            {editUserRole !== "operator" && editUserRole !== "super_admin" && (
                                              <option value={editUserRole}>{editUserRole}</option>
                                            )}
                                          </select>
                                        ) : (
                                          <span className="inline-flex items-center rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300">
                                            {u.role}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3.5 py-3">
                                        {isEditing ? (
                                          <div className="flex flex-col gap-1.5">
                                            <select
                                              value={editUserStatus}
                                              onChange={(e) =>
                                                setEditUserStatus(
                                                  e.target.value as "pending" | "approved" | "blacklisted"
                                                )
                                              }
                                              className="h-8 rounded-lg border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100 focus:border-cyan-500/50 focus:outline-none"
                                            >
                                              <option value="approved">approved</option>
                                              <option value="pending">pending</option>
                                              <option value="blacklisted">blacklisted</option>
                                            </select>
                                            {editUserStatus === "blacklisted" && (
                                              <input
                                                type="text"
                                                value={editUserReason}
                                                onChange={(e) => setEditUserReason(e.target.value)}
                                                placeholder={t.blockReasonPlaceholder}
                                                className="h-8 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100 focus:border-rose-500/50 focus:outline-none"
                                              />
                                            )}
                                          </div>
                                        ) : (
                                          <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] ${
                                              u.status === "approved"
                                                ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                                : u.status === "blacklisted"
                                                ? "border border-rose-500/30 bg-rose-500/10 text-rose-300"
                                                : "border border-amber-500/30 bg-amber-500/10 text-amber-300"
                                            }`}
                                          >
                                            {u.status}
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3.5 py-3 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                          {isEditing ? (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => void handleSaveUser(u.id)}
                                                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-emerald-300 transition hover:bg-emerald-500/25"
                                              >
                                                {t.saveBtn}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setEditingUserId(null)}
                                                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-300 transition hover:bg-zinc-800"
                                              >
                                                {t.cancelBtn}
                                              </button>
                                            </>
                                          ) : (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => startEditUser(u)}
                                                className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-300 transition hover:bg-cyan-500/20"
                                              >
                                                {t.editBtn}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => void handleDeleteUser(u.id)}
                                                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300 transition hover:bg-rose-500/20"
                                              >
                                                {t.deleteBtn}
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                                {adminUsers.length === 0 && (
                                  <tr>
                                    <td colSpan={5} className="px-3.5 py-8 text-center text-zinc-500">
                                      {t.noUsersFound}
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </MagicSpotlightCard>
                      </motion.div>
                    )}

                    {(adminSubSection === "all" || adminSubSection === "blacklist") && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: 0.04 }}
                      >
                        <MagicSpotlightCard className="p-5 space-y-4">
                          <div>
                            <h3 className="font-mono text-sm font-semibold text-zinc-100">
                              {t.blacklistTitle}
                            </h3>
                            <p className="mt-0.5 text-xs text-zinc-400">{t.blacklistDesc}</p>
                          </div>

                          <form
                            onSubmit={handleAddBlacklist}
                            className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3 sm:grid-cols-12"
                          >
                            <input
                              type="email"
                              required
                              value={blEmail}
                              onChange={(e) => setBlEmail(e.target.value)}
                              placeholder={t.blockEmailPlaceholder}
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none sm:col-span-4"
                            />
                            <input
                              type="text"
                              value={blName}
                              onChange={(e) => setBlName(e.target.value)}
                              placeholder={t.blockNamePlaceholder}
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none sm:col-span-3"
                            />
                            <input
                              type="text"
                              value={blReason}
                              onChange={(e) => setBlReason(e.target.value)}
                              placeholder={t.blockReasonPlaceholder}
                              className="h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none sm:col-span-3"
                            />
                            <motion.button
                              type="submit"
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.97 }}
                              disabled={adminLoading}
                              className="h-9 rounded-lg bg-rose-500 px-3.5 font-mono text-xs font-semibold text-white shadow-[0_0_20px_rgba(244,63,94,0.2)] transition hover:bg-rose-400 disabled:opacity-50 sm:col-span-2"
                            >
                              {t.blockEmailBtn}
                            </motion.button>
                          </form>

                          <div className="overflow-x-auto rounded-xl border border-zinc-800/90 bg-zinc-950/50">
                            <table className="w-full text-left font-mono text-xs">
                              <thead className="border-b border-zinc-800/90 bg-zinc-950/90 text-[11px] uppercase tracking-wider text-zinc-500">
                                <tr>
                                  <th className="px-3.5 py-3">{t.colBlockedEmail}</th>
                                  <th className="px-3.5 py-3">{t.colReason}</th>
                                  <th className="px-3.5 py-3 text-right">{t.colAction}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-800/70">
                                {blacklistItems.map((item) => (
                                  <tr key={item.id} className="transition-colors hover:bg-zinc-900/50">
                                    <td className="px-3.5 py-3 text-rose-300">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate">{item.email}</span>
                                        <SmallCopyButton text={item.email} title="Copy email" />
                                      </div>
                                    </td>
                                    <td className="px-3.5 py-3 text-zinc-300">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="truncate">{item.blacklistedReason || "-"}</span>
                                        {item.blacklistedReason && (
                                          <SmallCopyButton
                                            text={item.blacklistedReason}
                                            title="Copy reason"
                                          />
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-3.5 py-3 text-right">
                                      <button
                                        type="button"
                                        onClick={() => void handleRemoveBlacklist(item.email)}
                                        className="rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 text-emerald-300 transition hover:bg-emerald-500/22"
                                      >
                                        {t.unblacklistBtn}
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                                {blacklistItems.length === 0 && (
                                  <tr>
                                    <td colSpan={3} className="px-3.5 py-8 text-center text-zinc-500">
                                      {t.noBlacklistItems}
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </MagicSpotlightCard>
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </main>
          </div>
        </motion.div>

        {/* 3. FIXED BOTTOM NAVIGATION */}
        <nav
          aria-label="Bottom navigation"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))" }}
          className="fixed inset-x-0 bottom-0 z-40 px-3 pt-2 lg:hidden pointer-events-none"
        >
          <div className="pointer-events-auto mx-auto flex h-14 max-w-md items-center justify-between gap-1 rounded-2xl border border-zinc-800/85 bg-zinc-900/90 px-1.5 shadow-2xl backdrop-blur-xl">
            <Link
              href="/"
              aria-label="Home"
              title="Home"
              className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-[10px] text-zinc-300 transition hover:bg-zinc-800/70 hover:text-cyan-300 active:scale-95"
            >
              <Home className="h-4 w-4 text-cyan-400" />
              <span>Home</span>
            </Link>

            {visibleNavItems.slice(0, 4).map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => selectNav(item.id)}
                  className={`relative flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 font-mono text-[10px] transition ${
                    active
                      ? "font-semibold text-cyan-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="bottomNavPill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-xl border border-cyan-500/30 bg-cyan-500/10"
                    />
                  )}
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate max-w-full">{item.shortLabel}</span>
                </motion.button>
              );
            })}

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              aria-label="Open menu drawer"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-[10px] text-zinc-200 transition hover:bg-zinc-800/70"
            >
              {drawerOpen ? <X className="h-4 w-4 text-cyan-300" /> : <Menu className="h-4 w-4" />}
              <span>Menu</span>
            </motion.button>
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
                    {visibleNavItems.map((item) => {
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
                
                    <div className="mt-4 rounded-xl border border-zinc-800/90 bg-zinc-900/60">
                      <button
                        type="button"
                        aria-expanded={settingOpen}
                        onClick={() => setSettingOpen((prev) => !prev)}
                        className="flex min-h-11 w-full items-center justify-between px-3.5 py-2.5 text-left font-mono text-xs font-medium text-zinc-200 transition hover:bg-zinc-900 rounded-xl"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Languages className="h-4 w-4 text-cyan-400" />
                          <span>{locale === "vi" ? "Cài đặt" : "Setting"}</span>
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 text-zinc-400 transition-transform ${settingOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {settingOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden border-t border-zinc-800/80 px-3 py-2.5"
                          >
                            <LanguageSwitcher className="w-full" />
                            <button
                              type="button"
                              data-testid="theme-mode-switcher"
                              data-theme-mode={themeMode}
                              onClick={toggleThemeMode}
                              className="mt-2.5 flex min-h-10 w-full items-center justify-between rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3 py-2 font-mono text-xs font-semibold text-zinc-200 transition hover:border-cyan-400/50 hover:bg-zinc-900"
                            >
                              <span>
                                {locale === "vi" ? "Giao diện" : "Theme"}:{" "}
                                {themeMode === "dark" ? "Dark" : "Light"}
                              </span>
                              <span className="text-[11px] text-cyan-300">
                                {themeMode === "dark" ? "Dark → Light" : "Light → Dark"}
                              </span>
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {user && !isLocked && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-2 font-mono text-xs text-rose-200 hover:bg-rose-950/50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{locale === "vi" ? "Đăng xuất" : "Sign out"} ({user.email})</span>
                  </button>
                )}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Locked Auth Overlay */}
        <AnimatePresence>
          {isLight && (
            <style data-orchestrator-light-theme="">{`
              [data-theme="light"] .bg-zinc-950,
              [data-theme="light"] .bg-zinc-950\/95,
              [data-theme="light"] .bg-zinc-950\/90,
              [data-theme="light"] .bg-zinc-950\/75 {
                background-color: #ffffff !important;
              }
              [data-theme="light"] .bg-zinc-900,
              [data-theme="light"] .bg-zinc-900\/80,
              [data-theme="light"] .bg-zinc-900\/70,
              [data-theme="light"] .bg-zinc-900\/60 {
                background-color: #f4f4f5 !important;
              }
              [data-theme="light"] .border-zinc-800,
              [data-theme="light"] .border-zinc-800\/90,
              [data-theme="light"] .border-zinc-800\/80,
              [data-theme="light"] .border-zinc-700\/90,
              [data-theme="light"] .border-zinc-700\/80 {
                border-color: #d4d4d8 !important;
              }
              [data-theme="light"] .text-zinc-100,
              [data-theme="light"] .text-zinc-200,
              [data-theme="light"] .text-white {
                color: #18181b !important;
              }
              [data-theme="light"] .text-zinc-300,
              [data-theme="light"] .text-zinc-400 {
                color: #3f3f46 !important;
              }
              [data-theme="light"] input,
              [data-theme="light"] textarea,
              [data-theme="light"] select {
                color: #18181b !important;
              }
            `}</style>
          )}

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
