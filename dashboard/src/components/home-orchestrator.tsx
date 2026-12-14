"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  Cpu,
  Database,
  Layers,
  Lock,
  Network,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { NumberTicker } from "@/components/ui/number-ticker";

const LAYERS = [
  {
    step: "L1",
    name: "Edge & Auth Gate",
    detail: "Next.js 16 proxy, HttpOnly session cookie, Google OAuth boundary",
    icon: ShieldCheck,
  },
  {
    step: "L2",
    name: "API & Routing Proxy",
    detail: "Unified /api/* forwarding to internal orchestrator & health checks",
    icon: Network,
  },
  {
    step: "L3",
    name: "Agent Orchestrator",
    detail: "Task graph execution, tool dispatch, deterministic retry & state",
    icon: Cpu,
  },
  {
    step: "L4",
    name: "Model & Inference Pool",
    detail: "Fast/reasoning model routing, latency tracking, prompt evaluation",
    icon: Layers,
  },
  {
    step: "L5",
    name: "Memory & Telemetry",
    detail: "Structured execution logs, state persistence, audit trace stream",
    icon: Database,
  },
];

const METRICS = [
  { label: "ORCHESTRATION LAYERS", value: 5, suffix: " LAYERS" },
  { label: "TARGET P95 ROUTER RTT", value: 42, suffix: " ms" },
  { label: "PROXY ENFORCEMENT", value: 100, suffix: "%" },
];

export function HomeOrchestrator() {
  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 font-mono overflow-x-hidden selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Subtle dark grid & ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.12),transparent_55%),linear-gradient(to_bottom,rgba(24,24,27,0.4),rgba(9,9,11,0.98))]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:32px_32px]"
      />

      <div className="relative mx-auto max-w-6xl px-6 py-10">
        {/* Top bar */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/90 pb-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs tracking-widest text-emerald-400">
                AGENT-ORCHESTRATOR // CORE RUNTIME
              </p>
              <p className="text-xs text-zinc-400">
                5-Layer Autonomous Execution Stack
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-xs text-zinc-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              PROXY BOUNDARY ACTIVE
            </span>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
              >
                <Lock className="h-3.5 w-3.5" />
                Open Terminal
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>
          </div>
        </motion.header>

        {/* Hero section */}
        <section className="pt-12 pb-10">
          <BlurFade delay={0.06} inView>
            <div className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/70 px-3 py-1 text-xs text-zinc-400 mb-5">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>ZERO DIRECT CLIENT-TO-BACKEND LEAKAGE • /api/* ONLY</span>
            </div>
          </BlurFade>

          <BlurFade delay={0.12} inView>
            <h1 className="max-w-3xl text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-50 leading-tight">
              Deterministic control over a{" "}
              <span className="text-emerald-400">5-layer AI orchestration</span>{" "}
              stack.
            </h1>
          </BlurFade>

          <BlurFade delay={0.18} inView>
            <p className="mt-4 max-w-2xl text-sm sm:text-base text-zinc-400 leading-relaxed">
              Monitor stack health, run live model checks, and inspect execution
              traces from a locked terminal console. Every request passes through
              Next.js route handlers with session gating.
            </p>
          </BlurFade>

          <BlurFade delay={0.24} inView>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-md bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-semibold text-zinc-950 hover:bg-emerald-300 transition-colors"
                >
                  Launch Terminal Console
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <a
                  href="/api/auth/google/start"
                  className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs sm:text-sm text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800/80 transition-colors"
                >
                  Sign in with Google
                </a>
              </motion.div>
            </div>
          </BlurFade>
        </section>

        {/* Metrics row with NumberTicker */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4">
          {METRICS.map((item, idx) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: 0.14 + idx * 0.07,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileHover={{ y: -2 }}
              className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 p-5 backdrop-blur-sm"
            >
              <p className="text-[11px] tracking-wider text-zinc-400">
                {item.label}
              </p>
              <div className="mt-2 flex items-baseline gap-1 text-2xl sm:text-3xl font-semibold text-zinc-50">
                <NumberTicker value={item.value} />
                <span className="text-sm font-normal text-emerald-400">
                  {item.suffix}
                </span>
              </div>
            </motion.div>
          ))}
        </section>

        {/* 5-Layer Stack Grid */}
        <section className="pt-8 pb-12">
          <BlurFade delay={0.1} inView>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs uppercase tracking-widest text-zinc-400">
                Architecture // 5-Layer Pipeline
              </h2>
              <span className="text-xs text-zinc-500">
                Locked console at /dashboard
              </span>
            </div>
          </BlurFade>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LAYERS.map((layer, index) => {
              const Icon = layer.icon;
              return (
                <motion.div
                  key={layer.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.35,
                    delay: index * 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={{ borderColor: "rgba(52, 211, 153, 0.45)" }}
                  className="rounded-lg border border-zinc-800/90 bg-zinc-900/45 p-5 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">
                      {layer.step}
                    </span>
                    <Icon className="h-4 w-4 text-zinc-400" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-zinc-100">
                    {layer.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                    {layer.detail}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
