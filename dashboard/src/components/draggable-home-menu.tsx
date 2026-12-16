"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  Clock,
  Compass,
  GripVertical,
  Home,
  Layers,
  Lock,
  Menu,
  Sparkles,
  X,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";

interface NavItem {
  href: string;
  label: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  isDashboard?: boolean;
}

export function DraggableHomeMenu() {
  const pathname = usePathname();
  const { dict, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [dragBounds, setDragBounds] = useState({ top: -150, bottom: 170 });
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const rawY = useMotionValue(0);
  const smoothY = useSpring(rawY, { stiffness: 420, damping: 34, mass: 0.65 });

  useEffect(() => {
    const syncBounds = () => {
      const halfHeight = Math.floor(window.innerHeight * 0.5);
      const topLimit = -Math.max(90, Math.min(180, halfHeight - 110));
      const bottomLimit = Math.max(90, Math.min(200, halfHeight - 90));
      setDragBounds({ top: topLimit, bottom: bottomLimit });
      const cur = rawY.get();
      if (cur < topLimit) rawY.set(topLimit);
      if (cur > bottomLimit) rawY.set(bottomLimit);
    };
    syncBounds();
    window.addEventListener("resize", syncBounds);
    return () => window.removeEventListener("resize", syncBounds);
  }, [rawY]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!pathname || pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    return null;
  }

  const navItems: NavItem[] = [
    {
      href: "/",
      label: locale === "vi" ? "Trang chủ" : "Home",
      badge: "/",
      icon: Home,
    },
    {
      href: "/solution",
      label: locale === "vi" ? "Giải pháp" : "Solution",
      badge: "/solution",
      icon: Sparkles,
    },
    {
      href: "/#layers",
      label: locale === "vi" ? "Kiến trúc 5 tầng" : "Architecture",
      badge: "#layers",
      icon: Layers,
    },
    {
      href: "/#metrics",
      label: locale === "vi" ? "Chỉ số & SLA" : "Metrics",
      badge: "#metrics",
      icon: Compass,
    },
    {
      href: "/auth/pending",
      label: locale === "vi" ? "Chờ phê duyệt" : "Pending Auth",
      badge: "/auth/pending",
      icon: Clock,
    },
    {
      href: "/dashboard",
      label: dict.openDashboard,
      badge: "/dashboard",
      icon: Lock,
      isDashboard: true,
    },
  ];

  const handleDragStart = () => {
    setOpen(false);
  };

  const handleDragEnd = () => {
    const clampedY = Math.max(dragBounds.top, Math.min(dragBounds.bottom, rawY.get()));
    rawY.set(clampedY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (distance < 6) {
      setOpen((prev) => !prev);
    }
  };

  return (
    <motion.div
      drag="y"
      dragConstraints={dragBounds}
      dragElastic={0.1}
      dragMomentum={false}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      style={{ y: smoothY }}
      className="fixed right-3 top-1/2 z-50 -translate-y-1/2 select-none touch-none sm:right-5"
    >
      <div className="relative flex items-center">
        <AnimatePresence>
          {open && (
            <motion.nav
              key="right-edge-hamburger-nav"
              aria-label="Right edge vertical navigation"
              initial={{ opacity: 0, x: 14, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 14, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
              className="mr-3 w-72 rounded-2xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-950/95 dark:bg-zinc-950/95 p-3 font-mono text-xs text-zinc-100 dark:text-zinc-100 shadow-2xl backdrop-blur-xl"
            >
              <div className="mb-2 flex items-center justify-between border-b border-zinc-800/80 dark:border-zinc-800/80 pb-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-emerald-400">
                  <Activity className="h-3.5 w-3.5" />
                  {locale === "vi" ? "Điều hướng" : "Navigation"}
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-800/80 dark:bg-zinc-800/80 hover:text-zinc-100 dark:text-zinc-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <ul className="space-y-1">
                {navItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive =
                    !item.href.includes("#") &&
                    (item.href === pathname ||
                      (item.href !== "/" && pathname.startsWith(item.href)));

                  return (
                    <li key={`${item.href}-${item.label}`}>
                      <BlurFade delay={0.03 * idx} duration={0.22}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 transition ${
                            item.isDashboard
                              ? "mt-1.5 border border-emerald-500/35 bg-emerald-500/12 font-medium text-emerald-300 hover:bg-emerald-500/22"
                              : isActive
                                ? "border border-cyan-500/35 bg-cyan-500/10 text-cyan-200"
                                : "text-zinc-200 dark:text-zinc-200 hover:bg-zinc-900 dark:bg-zinc-900 hover:text-emerald-300"
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                item.isDashboard
                                  ? "text-emerald-300"
                                  : isActive
                                    ? "text-cyan-300"
                                    : "text-emerald-400"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-400">
                            <span>{item.badge}</span>
                            {item.isDashboard && (
                              <ArrowUpRight className="h-3 w-3 text-emerald-300" />
                            )}
                          </span>
                        </Link>
                      </BlurFade>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2.5 flex items-center justify-between border-t border-zinc-800/80 dark:border-zinc-800/80 pt-2.5">
                <span className="text-[11px] text-zinc-400 dark:text-zinc-400">
                  {locale === "vi" ? "Ngôn ngữ" : "Language"}
                </span>
                <LanguageSwitcher />
              </div>
            </motion.nav>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          aria-label="Drag vertically on right edge and toggle hamburger navigation menu"
          aria-expanded={open}
          title={
            locale === "vi"
              ? "Kéo lên xuống rìa phải hoặc nhấn để mở menu điều hướng"
              : "Drag vertically on right edge or click to open navigation menu"
          }
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          className={`group flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 shadow-2xl backdrop-blur-xl transition-colors ${
            open
              ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-emerald-500/10"
              : "border-zinc-700/85 dark:border-zinc-700/85 bg-zinc-900/90 dark:bg-zinc-900/90 text-zinc-200 dark:text-zinc-200 hover:border-emerald-500/45 hover:text-emerald-300"
          }`}
        >
          <GripVertical className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-500 transition-colors group-hover:text-emerald-400" />
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          <span className="text-[9px] uppercase tracking-widest text-zinc-400 dark:text-zinc-400 group-hover:text-emerald-300">
            Menu
          </span>
        </motion.button>
      </div>
    </motion.div>
  );
}
