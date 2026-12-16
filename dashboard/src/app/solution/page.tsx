"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  GitBranch,
  Layers,
  Lock,
  Shield,
  Sparkles,
  Workflow,
  Zap,
} from "lucide-react";
import { BlurFade } from "@/components/ui/blur-fade";
import { NumberTicker } from "@/components/ui/number-ticker";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";

const PILLARS = [
  {
    code: "01",
    title: "Multi-Model Routing & Fallback",
    summary:
      "Routes tasks across fast and reasoning models with latency-aware fallback so workflows stay responsive under load.",
    points: [
      "Deterministic task dispatch with real-time progress tracking",
      "Automatic model fallback without dropping active operator state",
      "Unified /api/* proxy boundary with health & status checks",
    ],
    icon: Workflow,
  },
  {
    code: "02",
    title: "Controlled Execution & Approval Gate",
    summary:
      "Separates public architecture exploration from authenticated operator controls and pending approval states.",
    points: [
      "HttpOnly session boundary and role/approval verification",
      "Structured audit & progress feedback for AI review tasks",
      "Clear isolation between public routes and operator console",
    ],
    icon: Shield,
  },
  {
    code: "03",
    title: "Real-Time Telemetry & Diagnostics",
    summary:
      "Pairs live task status endpoints with multi-layer project diagnostics so bottlenecks are spotted immediately.",
    points: [
      "Per-task status polling via /ai-review/status/:taskId",
      "Layer-by-layer project scanning across application tiers",
      "Responsive desktop and mobile operator ergonomics",
    ],
    icon: Zap,
  },
];

const WORKFLOW_STEPS = [
  {
    phase: "STEP 01",
    name: "Ingest & Plan",
    desc: "Receive project scan or review request, validate session context, and break down execution steps.",
    icon: GitBranch,
  },
  {
    phase: "STEP 02",
    name: "Route & Orchestrate",
    desc: "Select target model tier, execute orchestrated steps, and stream honest progress updates.",
    icon: Cpu,
  },
  {
    phase: "STEP 03",
    name: "Verify & Inspect",
    desc: "Surface structured outcomes and live status rings inside the operator control plane.",
    icon: Layers,
  },
];

const SOLUTION_STATS = [
  { label: "CORE SOLUTION PILLARS", value: 3, suffix: " PILLARS" },
  { label: "PIPELINE STAGES", value: 3, suffix: " STAGES" },
  { label: "TARGET SLA AVAILABILITY", value: 99, suffix: ".9%" },
];

export default function SolutionPage() {
  const { dict, locale } = useI18n();

  return (
    <div className="relative min-h-screen bg-zinc-950 dark:bg-zinc-950 font-mono text-zinc-100 dark:text-zinc-100 overflow-x-hidden selection:bg-emerald-500/30 selection:text-emerald-200">
      <div className="fixed right-4 top-4 z-40">
        <LanguageSwitcher />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_55%),linear-gradient(to_bottom,rgba(24,24,27,0.45),rgba(9,9,11,0.98))]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:32px_32px]"
      />

      <div className="relative mx-auto max-w-6xl px-6 py-10">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/90 dark:border-zinc-800/90 pb-5 pr-28 sm:pr-32"
        >
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 dark:border-zinc-800 bg-zinc-900/80 dark:bg-zinc-900/80 px-3 py-1.5 text-xs text-zinc-300 dark:text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {locale === "vi" ? "Trang chủ" : "Home"}
            </Link>
            <div>
              <p className="text-[11px] tracking-widest text-emerald-400">
                SOLUTION ARCHITECTURE // MULTI-AGENT WORKFLOWS
              </p>
              <p className="text-xs text-zinc-400 dark:text-zinc-400">
                {locale === "vi"
                  ? "Giải pháp điều phối tác tử AI, định tuyến LLM và giám sát tiến độ thực"
                  : "Orchestrated AI task execution, LLM routing, and honest real-time telemetry"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Lock className="h-3.5 w-3.5" />
              {dict.openDashboard}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.header>

        <section className="pt-12 pb-10">
          <BlurFade delay={0.05} inView>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>MAGIC UI + MOTION // SOLUTION BLUEPRINT</span>
            </div>
            <h1 className="mt-5 max-w-4xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              {locale === "vi"
                ? "Giải pháp điều phối AI tin cậy cho vận hành kỹ thuật"
                : "Predictable AI orchestration built for technical operations"}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 dark:text-zinc-400 sm:text-base">
              {locale === "vi"
                ? "Kết hợp lớp định tuyến mô hình, kiểm soát phiên truy cập và theo dõi tiến độ từng tác vụ giúp đội vận hành kiểm soát luồng AI rõ ràng thay vì hộp đen."
                : "Combine model routing, strict session boundaries, and step-level task telemetry so teams can observe and control AI execution with clarity."}
            </p>
          </BlurFade>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {SOLUTION_STATS.map((stat, idx) => (
              <BlurFade key={stat.label} delay={0.1 + idx * 0.06} inView>
                <motion.div
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/60 dark:bg-zinc-900/60 p-4 backdrop-blur-sm"
                >
                  <p className="text-[11px] tracking-wider text-zinc-400 dark:text-zinc-400">{stat.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-emerald-300">
                    <NumberTicker value={stat.value} />
                    <span className="text-sm font-normal text-zinc-400 dark:text-zinc-400">{stat.suffix}</span>
                  </p>
                </motion.div>
              </BlurFade>
            ))}
          </div>
        </section>

        <section className="py-8">
          <BlurFade delay={0.08} inView>
            <h2 className="text-lg font-semibold text-white">
              {locale === "vi" ? "Ba trụ cột giải pháp" : "Core Solution Pillars"}
            </h2>
          </BlurFade>

          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <BlurFade key={pillar.code} delay={0.12 + idx * 0.07} inView>
                  <motion.article
                    whileHover={{ y: -3 }}
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="flex h-full flex-col justify-between rounded-2xl border border-zinc-800/90 dark:border-zinc-800/90 bg-zinc-900/55 dark:bg-zinc-900/55 p-5 transition-colors hover:border-emerald-500/35"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                          PILLAR {pillar.code}
                        </span>
                        <Icon className="h-4 w-4 text-emerald-400" />
                      </div>
                      <h3 className="mt-4 text-base font-semibold text-white">{pillar.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-400 dark:text-zinc-400">
                        {pillar.summary}
                      </p>
                    </div>

                    <ul className="mt-5 space-y-2 border-t border-zinc-800/80 dark:border-zinc-800/80 pt-4 text-xs text-zinc-300 dark:text-zinc-300">
                      {pillar.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.article>
                </BlurFade>
              );
            })}
          </div>
        </section>

        <section className="py-8 pb-20">
          <BlurFade delay={0.1} inView>
            <h2 className="text-lg font-semibold text-white">
              {locale === "vi" ? "Luồng thực thi chuẩn" : "Execution Pipeline"}
            </h2>
          </BlurFade>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <BlurFade key={step.phase} delay={0.14 + idx * 0.07} inView>
                  <div className="rounded-xl border border-zinc-800/80 dark:border-zinc-800/80 bg-zinc-950/80 dark:bg-zinc-950/80 p-4">
                    <div className="flex items-center justify-between text-[11px] text-cyan-300">
                      <span>{step.phase}</span>
                      <Icon className="h-4 w-4 text-cyan-400" />
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-white">{step.name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 dark:text-zinc-400">{step.desc}</p>
                  </div>
                </BlurFade>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
