"use client";

import React from "react";
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  Clock,
  Cpu,
  Database,
  Layers,
  Lock,
  Network,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { NumberTicker } from "@/components/ui/number-ticker";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";

const LAYERS = [
  {
    step: "L1",
    name: "Edge & Auth Gate",
    detail: "Next.js 16 proxy, HttpOnly session cookie, Google OAuth boundary",
    icon: ShieldCheck,
    accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    step: "L2",
    name: "API & Routing Proxy",
    detail: "Unified /api/* forwarding to internal orchestrator & health checks",
    icon: Network,
    accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  },
  {
    step: "L3",
    name: "Agent Orchestrator",
    detail: "Task graph execution, tool dispatch, deterministic retry & state",
    icon: Cpu,
    accent: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    step: "L4",
    name: "Model & Inference Pool",
    detail: "Fast/reasoning model routing, latency tracking, prompt evaluation",
    icon: Layers,
    accent: "text-teal-300 border-teal-500/30 bg-teal-500/10",
  },
  {
    step: "L5",
    name: "Memory & Telemetry",
    detail: "Structured execution logs, state persistence, audit trace stream",
    icon: Database,
    accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  },
];

const METRICS = [
  {
    label: "ORCHESTRATION LAYERS",
    value: 5,
    suffix: " LAYERS",
    meta: "L1 Edge → L5 Telemetry",
  },
  {
    label: "TARGET P95 ROUTER RTT",
    value: 42,
    suffix: " ms",
    meta: "Internal /api/* proxy path",
  },
  {
    label: "PROXY ENFORCEMENT",
    value: 100,
    suffix: "%",
    meta: "Zero direct backend leakage",
  },
];

export function HomeOrchestrator() {
  const { dict, locale } = useI18n();

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden bg-zinc-950 dark:bg-zinc-950 font-mono text-zinc-100 dark:text-zinc-100 selection:bg-emerald-500/30 selection:text-emerald-200">
        <div className="fixed right-4 top-4 z-50">
          <LanguageSwitcher />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(16,185,129,0.16),transparent_60%),radial-gradient(circle_at_85%_20%,rgba(34,211,238,0.08),transparent_45%),linear-gradient(to_bottom,rgba(24,24,27,0.45),rgba(9,9,11,0.99))]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:32px_32px]"
        />

        <div className="relative mx-auto max-w-6xl px-6 py-10">
          <motion.header
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/90 dark:border-zinc-800/90 pb-5 pr-28 sm:pr-32"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/solution"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:border-emerald-400/50 hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Giải pháp" : "Solution"}</span>
              </Link>

              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 dark:border-zinc-800 bg-zinc-900/90 dark:bg-zinc-900/90 text-emerald-400 shadow-inner">
                <Terminal className="h-4 w-4" />
              </span>

              <div>
                <p className="text-[11px] tracking-widest text-emerald-400">
                  AGENT-ORCHESTRATOR // CORE RUNTIME
                </p>
                <p className="text-xs text-zinc-400 dark:text-zinc-400">{dict.homeBadge}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800 dark:border-zinc-800 bg-zinc-900/85 dark:bg-zinc-900/85 px-3 py-1 text-[11px] text-zinc-300 dark:text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                PROXY BOUNDARY ACTIVE
              </span>

              <Link
                href="/auth/pending"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 dark:border-zinc-800 bg-zinc-900/80 dark:bg-zinc-900/80 px-3 py-1.5 text-xs text-zinc-300 dark:text-zinc-300 transition hover:border-zinc-700 dark:border-zinc-700 hover:text-white"
              >
                <Clock className="h-3.5 w-3.5 text-cyan-300" />
                <span>{locale === "vi" ? "Phê duyệt" : "Pending"}</span>
              </Link>

              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {dict.openDashboard}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            </div>
          </motion.header>

          <section className="pt-12 pb-10">
            <BlurFade delay={0.05} inView>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-zinc-900/80 dark:bg-zinc-900/80 px-3.5 py-1 text-xs text-zinc-300 dark:text-zinc-300 shadow-sm">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                <span>ZERO DIRECT CLIENT-TO-BACKEND LEAKAGE • /api/* ONLY</span>
              </div>
            </BlurFade>

            <BlurFade delay={0.11} inView>
              <h1 className="max-w-4xl bg-gradient-to-b from-white via-zinc-100 to-zinc-400 bg-clip-text text-3xl font-semibold leading-tight tracking-tight text-transparent sm:text-5xl">
                {dict.homeTitle}
              </h1>
            </BlurFade>

            <BlurFade delay={0.17} inView>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 dark:text-zinc-400 sm:text-base">
                {dict.homeSubtitle}
              </p>
            </BlurFade>

            <BlurFade delay={0.23} inView>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-zinc-950 dark:text-zinc-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-300 sm:text-sm"
                  >
                    {dict.openDashboard}
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </motion.div>

                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    href="/solution"
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200 transition hover:border-emerald-400/60 hover:bg-emerald-500/15 sm:text-sm"
                  >
                    <Sparkles className="h-4 w-4 text-emerald-300" />
                    <span>{locale === "vi" ? "Khám phá giải pháp" : "Explore Solution"}</span>
                  </Link>
                </motion.div>

                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <a
                    href="/api/auth/google/start"
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-700/90 dark:border-zinc-700/90 bg-zinc-900/90 dark:bg-zinc-900/90 px-4 py-2.5 text-xs text-zinc-200 dark:text-zinc-200 transition hover:border-zinc-500 dark:border-zinc-500 hover:bg-zinc-800/80 dark:bg-zinc-800/80 sm:text-sm"
                  >
                    {dict.signInGoogle}
                  </a>
                </motion.div>
              </div>
            </BlurFade>
          </section>

          <section
            id="metrics"
            className="grid scroll-mt-20 grid-cols-1 gap-4 py-4 sm:grid-cols-3"
          >
            {METRICS.map((item, idx) => (
              <BlurFade key={item.label} delay={0.08 + idx * 0.06} inView>
                <motion.div
                  whileHover={{ y: -3 }}
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  className="h-full rounded-xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/55 dark:bg-zinc-900/55 p-5 shadow-lg backdrop-blur-sm transition-colors hover:border-emerald-500/35"
                >
                  <p className="text-[11px] tracking-wider text-zinc-400 dark:text-zinc-400">
                    {item.label}
                  </p>
                  <div className="mt-2 flex items-baseline gap-1 text-2xl font-semibold text-zinc-50 dark:text-zinc-50 sm:text-3xl">
                    <NumberTicker value={item.value} />
                    <span className="text-sm font-normal text-emerald-400">
                      {item.suffix}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-500">{item.meta}</p>
                </motion.div>
              </BlurFade>
            ))}
          </section>

          <section id="layers" className="scroll-mt-20 pt-8 pb-14">
            <BlurFade delay={0.08} inView>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs uppercase tracking-widest text-zinc-400 dark:text-zinc-400">
                  Architecture // 5-Layer Pipeline
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  Locked console at /dashboard
                </span>
              </div>
            </BlurFade>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {LAYERS.map((layer, index) => {
                const Icon = layer.icon;
                return (
                  <BlurFade key={layer.step} delay={0.06 + index * 0.05} inView>
                    <motion.div
                      whileHover={{ y: -3 }}
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                      className="h-full rounded-xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/50 dark:bg-zinc-900/50 p-5 transition-colors hover:border-emerald-500/40"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${layer.accent}`}
                        >
                          {layer.step}
                        </span>
                        <Icon className="h-4 w-4 text-zinc-400 dark:text-zinc-400" />
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-zinc-100 dark:text-zinc-100">
                        {layer.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 dark:text-zinc-400">
                        {layer.detail}
                      </p>
                    </motion.div>
                  </BlurFade>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </MotionConfig>
  );
}
