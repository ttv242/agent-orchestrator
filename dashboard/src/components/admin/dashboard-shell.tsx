"use client";

import React from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Activity, ChevronDown, Crown, Folder, LayoutDashboard, LogOut, Menu, Route, ScanSearch, ShieldAlert, Terminal as TerminalIcon, X, FileText } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { BorderBeam } from "@/components/magicui/border-beam";
import { MagicCard } from "@/components/magicui/magic-card";

export interface DashboardSessionUser {
  email: string;
  role: string;
}

export type DashboardNavId =
  | "overview"
  | "console"
  | "telemetry"
  | "routes"
  | "sample-posts"
  | "project-scan"
  | "root-explorer"
  | "users";

interface NavConfigItem {
  id: DashboardNavId;
  href: string;
  label: string;
  shortLabel: string;
  desc: string;
  superAdminOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const STANDARD_NAV_ITEMS: NavConfigItem[] = [
  {
    id: "overview",
    href: "/dashboard",
    label: "Overview",
    shortLabel: "Overview",
    desc: "Shared session, stack & quick routes",
    icon: LayoutDashboard,
  },
  {
    id: "console",
    href: "/dashboard/console",
    label: "Terminal Console",
    shortLabel: "Console",
    desc: "LLM test & live stream logs",
    icon: TerminalIcon,
  },
  {
    id: "telemetry",
    href: "/dashboard/telemetry",
    label: "Stack Telemetry",
    shortLabel: "Telemetry",
    desc: "Latency, health & runtime stats",
    icon: Activity,
  },
  {
    id: "routes",
    href: "/dashboard/routes",
    label: "Routes & Session",
    shortLabel: "Routes",
    desc: "Proxy paths & auth status",
    icon: Route,
  },
  {
    id: "sample-posts",
    href: "/dashboard/sample-posts",
    label: "Bài viết mẫu",
    shortLabel: "Bài mẫu",
    desc: "Thư viện nội dung, hashtag & media mẫu",
    icon: FileText,
  },
];

const SUPER_ADMIN_NAV_ITEMS: NavConfigItem[] = [
  {
    id: "project-scan",
    href: "/dashboard/project-scan",
    label: "Project Scan",
    shortLabel: "Scan",
    desc: "Multi-layer project scan & AI",
    superAdminOnly: true,
    icon: ScanSearch,
  },
  {
    id: "root-explorer",
    href: "/dashboard/root-explorer",
    label: "Root Explorer (/root/workspaces)",
    shortLabel: "Root FS",
    desc: "Realtime /root/workspaces explorer",
    superAdminOnly: true,
    icon: Folder,
  },
  {
    id: "users",
    href: "/dashboard/users",
    label: "Admin",
    shortLabel: "Admin",
    desc: "Users CRUD & Blacklist",
    superAdminOnly: true,
    icon: ShieldAlert,
  },
];

export function isSuperAdminRole(role?: string | null): boolean {
  const normalized = (role || "").trim().toUpperCase().replaceAll("-", "_");
  return normalized === "SUPER_ADMIN" || normalized === "SUPERADMIN";
}

export function DashboardShell({
  user,
  authError,
  children,
}: {
  user: DashboardSessionUser | null;
  authError?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { locale, dict: t } = useI18n();
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(true);
  const [leftDrawerOpen, setLeftDrawerOpen] = React.useState(false);
  const [bottomSuperAdminOpen, setBottomSuperAdminOpen] = React.useState(false);

  const superAdmin = isSuperAdminRole(user?.role);

  React.useEffect(() => {
    setLeftDrawerOpen(false);
    setBottomSuperAdminOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!leftDrawerOpen && !bottomSuperAdminOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLeftDrawerOpen(false);
        setBottomSuperAdminOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leftDrawerOpen, bottomSuperAdminOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/dashboard";
  }

  const isItemActive = (href: string) =>
    href === "/dashboard"
      ? pathname === "/dashboard"
      : pathname === href || pathname.startsWith(`${href}/`);

  const isAnySuperAdminActive = SUPER_ADMIN_NAV_ITEMS.some((item) =>
    isItemActive(item.href),
  );

  const renderNavItem = (
    item: NavConfigItem,
    pillId: string,
    onNavigate?: () => void,
    accent: "cyan" | "amber" = "cyan",
  ) => {
    const Icon = item.icon;
    const active = isItemActive(item.href);
    const activeText = accent === "amber" ? "text-amber-200" : "text-cyan-200";
    const activeIcon = accent === "amber" ? "text-amber-300" : "text-cyan-300";
    const activePill =
      accent === "amber"
        ? "border-amber-400/35 bg-amber-500/15"
        : "border-cyan-500/30 bg-cyan-500/12";

    if (item.id === "users") {
      return (
        <div key={item.id} className="space-y-1">
          <div
            className={`relative flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left transition-colors ${
              active
                ? `border ${activePill} ${activeText}`
                : "text-zinc-400 dark:text-zinc-400 hover:bg-zinc-800/60 dark:bg-zinc-800/60 hover:text-zinc-200 dark:text-zinc-200"
            }`}
          >
            <Link
              href={item.href}
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-start gap-3 text-left"
            >
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  active ? activeIcon : "text-zinc-400 dark:text-zinc-400"
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-xs font-semibold">{item.label}</div>
                <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-500">{item.desc}</div>
              </div>
            </Link>
            <button
              type="button"
              aria-label="Toggle Admin menu"
              onClick={() => setAdminDropdownOpen((prev) => !prev)}
              className="rounded-lg p-1 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-800 dark:bg-zinc-800 hover:text-zinc-100 dark:text-zinc-100"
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
                className="ml-6 overflow-hidden border-l border-amber-500/25 pl-2.5 font-mono text-xs"
              >
                <div className="space-y-1 py-0.5">
                  <Link
                    href="/dashboard/users?section=users"
                    onClick={onNavigate}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-800/60 dark:bg-zinc-800/60 hover:text-zinc-200 dark:text-zinc-200"
                  >
                    <span>{t.usersSub}</span>
                    <span className="text-[10px] text-cyan-400/90">
                      {t.usersBadge}
                    </span>
                  </Link>
                  <Link
                    href="/dashboard/users?section=blacklist"
                    onClick={onNavigate}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-800/60 dark:bg-zinc-800/60 hover:text-zinc-200 dark:text-zinc-200"
                  >
                    <span>{t.blacklistSub}</span>
                    <span className="text-[10px] text-rose-400/90">
                      {t.blacklistBadge}
                    </span>
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={onNavigate}
        className={`relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
          active ? activeText : "text-zinc-400 dark:text-zinc-400 hover:bg-zinc-800/60 dark:bg-zinc-800/60 hover:text-zinc-200 dark:text-zinc-200"
        }`}
      >
        {active && (
          <motion.span
            layoutId={pillId}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={`pointer-events-none absolute inset-0 rounded-xl border ${activePill}`}
          />
        )}
        <Icon
          className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 ${
            active ? activeIcon : "text-zinc-400 dark:text-zinc-400"
          }`}
        />
        <div className="relative z-10 min-w-0 flex-1">
          <div className="font-mono text-xs font-semibold">{item.label}</div>
          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-500">{item.desc}</div>
        </div>
      </Link>
    );
  };

  const renderGroupedSidebar = (scope: string, onNavigate?: () => void) => (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="px-2 font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-500">
          {t.workspaceNav}
        </p>
        <nav aria-label="Workspace navigation" className="space-y-1.5">
          {STANDARD_NAV_ITEMS.map((item) =>
            renderNavItem(item, `${scope}-std`, onNavigate, "cyan"),
          )}
        </nav>
      </div>

      {superAdmin && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.05] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between px-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-300">
              <Crown className="h-3 w-3 text-amber-300" />
              <span>SUPER ADMIN</span>
            </span>
            <span className="font-mono text-[9px] uppercase text-amber-300/75">
              PRIVILEGED
            </span>
          </div>
          <nav aria-label="Super Admin navigation" className="space-y-1.5">
            {SUPER_ADMIN_NAV_ITEMS.map((item) =>
              renderNavItem(item, `${scope}-sa`, onNavigate, "amber"),
            )}
          </nav>
        </div>
      )}
    </div>
  );

  const hamburgerStorageKey = "dashboard:shell-hamburger-y:v1";
  const hamburgerBtnRef = useRef<HTMLButtonElement | null>(null);
  const hamburgerRafRef = useRef<number | null>(null);
  const hamburgerDragRef = useRef<{
    pointerId: number | null;
    startY: number;
    startTop: number;
    currentTop: number;
    moved: boolean;
  }>({
    pointerId: null,
    startY: 0,
    startTop: 280,
    currentTop: 280,
    moved: false,
  });
  const [hamburgerTop, setHamburgerTop] = useState<number>(280);
  const [isDraggingHamburger, setIsDraggingHamburger] = useState(false);

  const clampHamburgerTop = (rawTop: number) => {
    if (typeof window === "undefined") return Math.max(72, rawTop);
    const h = hamburgerBtnRef.current?.offsetHeight ?? 44;
    const minTop = 72;
    const maxTop = Math.max(minTop + 24, window.innerHeight - h - 24);
    return Math.min(maxTop, Math.max(minTop, rawTop));
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(hamburgerStorageKey);
      const parsed = saved ? Number(saved) : NaN;
      const initial = Number.isFinite(parsed)
        ? clampHamburgerTop(parsed)
        : clampHamburgerTop(Math.round(window.innerHeight * 0.5));
      hamburgerDragRef.current.currentTop = initial;
      setHamburgerTop(initial);
    } catch {
      const fallback = clampHamburgerTop(280);
      hamburgerDragRef.current.currentTop = fallback;
      setHamburgerTop(fallback);
    }

    const handleResize = () => {
      const next = clampHamburgerTop(hamburgerDragRef.current.currentTop);
      hamburgerDragRef.current.currentTop = next;
      setHamburgerTop(next);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      if (hamburgerRafRef.current !== null) {
        window.cancelAnimationFrame(hamburgerRafRef.current);
      }
    };
  }, []);

  const scheduleHamburgerTop = (nextTop: number) => {
    hamburgerDragRef.current.currentTop = nextTop;
    if (hamburgerRafRef.current !== null) return;
    hamburgerRafRef.current = window.requestAnimationFrame(() => {
      hamburgerRafRef.current = null;
      setHamburgerTop(hamburgerDragRef.current.currentTop);
    });
  };

  const handleHamburgerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    hamburgerDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTop: hamburgerDragRef.current.currentTop,
      currentTop: hamburgerDragRef.current.currentTop,
      moved: false,
    };
    setIsDraggingHamburger(true);
  };

  const handleHamburgerPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = hamburgerDragRef.current;
    if (st.pointerId !== e.pointerId) return;
    const dy = e.clientY - st.startY;
    if (Math.abs(dy) > 5) {
      st.moved = true;
    }
    if (!st.moved) return;
    scheduleHamburgerTop(clampHamburgerTop(st.startTop + dy));
  };

  const handleHamburgerPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = hamburgerDragRef.current;
    if (st.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = st.moved;
    const finalTop = clampHamburgerTop(st.currentTop);
    st.pointerId = null;
    st.moved = false;
    setIsDraggingHamburger(false);
    setHamburgerTop(finalTop);

    try {
      window.localStorage.setItem(hamburgerStorageKey, String(Math.round(finalTop)));
    } catch {}

    if (!wasMoved) {
      setLeftDrawerOpen((prev) => !prev);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-zinc-950 dark:bg-zinc-950 text-zinc-100 dark:text-zinc-100 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-950/90 dark:bg-zinc-950/90 backdrop-blur-md">
          <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between gap-2 px-3 py-1.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <motion.span
                  animate={{ scale: [1, 1.7, 1], opacity: [0.75, 0, 0.75] }}
                  transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                  className="pointer-events-none absolute inline-flex h-full w-full rounded-full bg-emerald-400"
                />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <Link
                href="/dashboard"
                className="truncate font-mono text-xs font-semibold tracking-wider text-zinc-100 dark:text-zinc-100 hover:text-cyan-300 sm:text-sm"
              >
                ORCHESTRATOR // DASHBOARD
              </Link>
              <span className="hidden rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300 md:inline-block">
                {pathname}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              {user?.email && (
                <span className="hidden max-w-[220px] truncate font-mono text-xs text-zinc-400 dark:text-zinc-400 sm:inline">
                  {user.email}
                </span>
              )}
              <div className="shrink-0 whitespace-nowrap">
                <LanguageSwitcher />
              </div>
              {user && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={handleLogout}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700/80 dark:border-zinc-700/80 bg-zinc-900/90 dark:bg-zinc-900/90 px-2.5 py-1.5 font-mono text-xs text-zinc-200 dark:text-zinc-200 transition hover:border-rose-500/40 hover:bg-rose-950/30 hover:text-rose-200 sm:px-3"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.logoutBtn}</span>
                </motion.button>
              )}
            </div>
          </div>
        </header>

        {!user ? (
          <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-12">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="relative w-full overflow-hidden rounded-2xl border border-zinc-700/90 dark:border-zinc-700/90 bg-zinc-900 dark:bg-zinc-900 p-6 text-center shadow-2xl"
            >
              <BorderBeam duration={8} />
              <div className="relative z-10 space-y-4">
                <h1 className="font-mono text-base font-semibold text-white">
                  {locale === "vi" ? "Yêu cầu phiên đăng nhập" : "Session Required"}
                </h1>
                <p className="font-mono text-xs leading-relaxed text-zinc-300 dark:text-zinc-300">
                  {authError ||
                    (locale === "vi"
                      ? "Vui lòng đăng nhập để truy cập khu vực Dashboard."
                      : "Please sign in to access Dashboard routes.")}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    href="/api/auth/google/start"
                    className="rounded-xl bg-cyan-400 px-4 py-2 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 shadow-sm transition hover:bg-cyan-300"
                  >
                    Google Sign-In
                  </Link>
                  <Link
                    href="/"
                    className="rounded-xl border border-zinc-600 dark:border-zinc-600 bg-zinc-800/90 dark:bg-zinc-800/90 px-4 py-2 font-mono text-xs font-medium text-zinc-100 dark:text-zinc-100 transition hover:bg-zinc-700 dark:bg-zinc-700"
                  >
                    Home
                  </Link>
                </div>
              </div>
            </motion.div>
          </main>
        ) : (
          <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 pt-4 pb-28 sm:px-6 sm:pt-6 lg:pb-8 lg:px-8">
            <aside className="hidden w-68 shrink-0 lg:block">
              <div className="relative sticky top-20 overflow-hidden rounded-2xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/75 dark:bg-zinc-900/75 p-3.5 backdrop-blur-md">
                <BorderBeam duration={10} />
                <div className="relative z-10 space-y-4">
                  {renderGroupedSidebar("desktop")}

                  <div className="rounded-xl border border-zinc-800/80 dark:border-zinc-800/80 bg-zinc-950/85 dark:bg-zinc-950/85 p-3 font-mono text-[11px]">
                    <div className="flex items-center justify-between text-zinc-400 dark:text-zinc-400">
                      <span>Orchestrator</span>
                      <span className="text-emerald-400">:3000</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-zinc-400 dark:text-zinc-400">
                      <span>Dashboard</span>
                      <span className="text-cyan-400">:3001</span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>

            <main className="min-w-0 flex-1 space-y-4 sm:space-y-5">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                {children}
              </motion.div>
            </main>
          </div>
        )}

        {/* Right-edge hamburger button to trigger left sidebar */}
        {user && (
          <motion.button
            ref={hamburgerBtnRef}
            type="button"
            aria-label="Toggle left sidebar"
            aria-expanded={leftDrawerOpen}
            title="Drag up/down along right edge or tap to toggle sidebar"
            onPointerDown={handleHamburgerPointerDown}
            onPointerMove={handleHamburgerPointerMove}
            onPointerUp={handleHamburgerPointerEnd}
            onPointerCancel={handleHamburgerPointerEnd}
            style={{ top: `${hamburgerTop}px` }}
            whileHover={{ scale: isDraggingHamburger ? 1.05 : 1.06 }}
            whileTap={{ scale: 0.94 }}
            className={`fixed right-2.5 z-50 flex h-11 w-11 touch-none select-none items-center justify-center rounded-2xl border border-cyan-400/40 bg-zinc-900/95 text-cyan-200 shadow-[0_8px_28px_rgba(0,0,0,0.7)] backdrop-blur-xl will-change-transform ${
              isDraggingHamburger
                ? "cursor-grabbing scale-105 border-cyan-300/80 ring-2 ring-cyan-400/30"
                : "cursor-grab transition-[border-color,background-color,box-shadow] duration-150 hover:border-cyan-300/70 hover:bg-zinc-800"
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {leftDrawerOpen ? (
                <motion.span
                  key="close-icon"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <X className="h-5 w-5 text-rose-300" />
                </motion.span>
              ) : (
                <motion.span
                  key="menu-icon"
                  initial={{ rotate: 90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: -90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <Menu className="h-5 w-5 text-cyan-300" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )}

        {/* Left sidebar slide-over drawer */}
        <AnimatePresence>
          {user && leftDrawerOpen && (
            <>
              <motion.div
                key="left-drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setLeftDrawerOpen(false)}
                className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs"
              />
              <motion.aside
                key="left-drawer-panel"
                aria-label="Left slide-out sidebar"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                className="fixed inset-y-0 left-0 z-50 flex w-76 max-w-[84vw] flex-col justify-between border-r border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-950/95 dark:bg-zinc-950/95 p-4 shadow-2xl backdrop-blur-xl"
              >
                <div className="space-y-4 overflow-y-auto pr-0.5">
                  <div className="flex items-center justify-between border-b border-zinc-800/80 dark:border-zinc-800/80 pb-3">
                    <span className="font-mono text-xs font-semibold tracking-wider text-cyan-300">
                      {t.workspaceNav}
                    </span>
                    <button
                      type="button"
                      aria-label="Close sidebar"
                      onClick={() => setLeftDrawerOpen(false)}
                      className="rounded-lg p-1.5 text-zinc-400 dark:text-zinc-400 hover:bg-zinc-800 dark:bg-zinc-800 hover:text-zinc-100 dark:text-zinc-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {renderGroupedSidebar("drawer", () => setLeftDrawerOpen(false))}
                </div>

                <div className="mt-4 rounded-xl border border-zinc-800/80 dark:border-zinc-800/80 bg-zinc-900/75 dark:bg-zinc-900/75 p-3 font-mono text-[11px] text-zinc-400 dark:text-zinc-400">
                  <div className="truncate text-zinc-200 dark:text-zinc-200">{user.email}</div>
                  <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-300">
                    {superAdmin && <Crown className="h-3 w-3" />}
                    <span>{user.role}</span>
                  </div>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Upgraded Floating MagicUI + Motion Bottom Dock */}
        {user && (
          <div
            style={{
              paddingBottom: "max(0.55rem, env(safe-area-inset-bottom, 0px))",
            }}
            className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pt-2 lg:hidden"
          >
            <div className="pointer-events-auto mx-auto max-w-xl space-y-2">
              <AnimatePresence>
                {superAdmin && bottomSuperAdminOpen && (
                  <motion.div
                    key="bottom-sa-sheet"
                    initial={{ opacity: 0, y: 14, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-zinc-950/95 dark:bg-zinc-950/95 p-2.5 shadow-2xl backdrop-blur-xl"
                  >
                    <BorderBeam duration={7} />
                    <div className="relative z-10 mb-2 flex items-center justify-between px-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Crown className="h-3.5 w-3.5" />
                        <span>SUPER ADMIN</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setBottomSuperAdminOpen(false)}
                        className="rounded-md px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 dark:text-zinc-400 hover:bg-zinc-800 dark:bg-zinc-800 hover:text-zinc-200 dark:text-zinc-200"
                      >
                        ESC
                      </button>
                    </div>
                    <div className="relative z-10 grid grid-cols-3 gap-1.5">
                      {SUPER_ADMIN_NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = isItemActive(item.href);
                        return (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={() => setBottomSuperAdminOpen(false)}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 font-mono text-[10px] transition ${
                              active
                                ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                                : "border-zinc-800 dark:border-zinc-800 bg-zinc-900/80 dark:bg-zinc-900/80 text-zinc-300 dark:text-zinc-300 hover:border-amber-400/30 hover:text-amber-200"
                            }`}
                          >
                            <Icon className="h-4 w-4 text-amber-300" />
                            <span className="truncate">{item.shortLabel}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <MagicCard
                gradientColor="rgba(34, 211, 238, 0.16)"
                className="rounded-2xl border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-950/92 dark:bg-zinc-950/92 shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              >
                <BorderBeam duration={9} />
                <nav
                  aria-label="Bottom dock navigation"
                  className="relative z-10 flex items-center justify-between gap-1 px-1.5 py-1.5"
                >
                  {STANDARD_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = isItemActive(item.href);
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 font-mono text-[10px] transition-colors ${
                          active
                            ? "text-cyan-200"
                            : "text-zinc-400 dark:text-zinc-400 hover:text-zinc-100 dark:text-zinc-100"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="dockActivePill"
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 32,
                            }}
                            className="pointer-events-none absolute inset-0 rounded-xl border border-cyan-400/35 bg-cyan-500/15"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 ${
                            active ? "text-cyan-300" : "text-zinc-400 dark:text-zinc-400"
                          }`}
                        />
                        <span className="relative z-10 truncate">
                          {item.shortLabel}
                        </span>
                      </Link>
                    );
                  })}

                  {superAdmin && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setBottomSuperAdminOpen((prev) => !prev)}
                      className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 font-mono text-[10px] transition-colors ${
                        isAnySuperAdminActive || bottomSuperAdminOpen
                          ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                          : "border-amber-400/25 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
                      }`}
                    >
                      <Crown className="h-4 w-4 text-amber-300" />
                      <span className="truncate font-semibold">S-Admin</span>
                    </motion.button>
                  )}
                </nav>
              </MagicCard>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
