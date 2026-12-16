"use client";

import React from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

export default function AuthPendingPage() {
  const { dict: t } = useI18n();

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 dark:bg-zinc-950 px-4 text-zinc-100 dark:text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-zinc-900/90 dark:bg-zinc-900/90 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-300">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="font-mono text-lg font-semibold tracking-tight text-white">
          {t.pendingTitle}
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400 dark:text-zinc-400">
          {t.pendingDesc}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-800 dark:bg-zinc-800 px-4 py-2 font-mono text-xs text-zinc-200 dark:text-zinc-200 hover:bg-zinc-700 dark:bg-zinc-700"
          >
            {t.homeBtn}
          </Link>
        </div>
      </div>
    </main>
  );
}
