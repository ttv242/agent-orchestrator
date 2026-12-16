"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

export const POST_SAVE_JOBS_STORAGE_KEY = "orchestrator:sample-post-save-jobs:v1";
export const POST_SAVE_JOBS_EVENT = "orchestrator:sample-post-jobs-updated";

export interface PostSaveJobRecord {
  id: string;
  mode: "create" | "edit";
  targetId: string | null;
  title: string;
  platform: string;
  statusText: string;
  progress: number;
  state: "saving" | "success" | "error";
  mediaCount: number;
  updatedAt: number;
}

export function readPostSaveJobs(): PostSaveJobRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(POST_SAVE_JOBS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((item): item is PostSaveJobRecord => Boolean(item && typeof item.id === "string"))
      .map((item) => ({
        ...item,
        progress: typeof item.progress === "number" ? Math.max(0, Math.min(100, item.progress)) : 0,
      }))
      .filter((item) => item.state === "saving" || now - item.updatedAt < 1000 * 60 * 10);
  } catch {
    return [];
  }
}

export function writePostSaveJobs(jobs: PostSaveJobRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(POST_SAVE_JOBS_STORAGE_KEY, JSON.stringify(jobs));
    window.dispatchEvent(new CustomEvent(POST_SAVE_JOBS_EVENT, { detail: jobs }));
  } catch {}
}

export function upsertPostSaveJob(job: PostSaveJobRecord): void {
  const current = readPostSaveJobs();
  const next = [job, ...current.filter((item) => item.id !== job.id)].slice(0, 5);
  writePostSaveJobs(next);
}

export function removePostSaveJob(jobId: string): void {
  const current = readPostSaveJobs();
  writePostSaveJobs(current.filter((item) => item.id !== jobId));
}

export function PostSaveProgressBar() {
  const { locale } = useI18n();
  const isVi = locale === "vi";
  const [jobs, setJobs] = useState<PostSaveJobRecord[]>([]);

  useEffect(() => {
    const sync = () => setJobs(readPostSaveJobs());
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === POST_SAVE_JOBS_STORAGE_KEY) sync();
    };
    window.addEventListener(POST_SAVE_JOBS_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(POST_SAVE_JOBS_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  if (jobs.length === 0) return null;

  return (
    <div className="space-y-2">
      {jobs.map((job) => {
        const isSaving = job.state === "saving";
        const isError = job.state === "error";
        const pct = Math.max(0, Math.min(100, Math.round(job.progress || 0)));

        return (
          <div
            key={job.id}
            className={`space-y-2 rounded-xl border px-3.5 py-2.5 font-mono text-xs backdrop-blur-md ${
              isSaving
                ? "border-cyan-400/40 bg-cyan-950/30 text-cyan-200"
                : isError
                  ? "border-rose-500/40 bg-rose-950/30 text-rose-200"
                  : "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {isSaving ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-300" />
                ) : isError ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                )}
                <div className="min-w-0">
                  <div className="truncate font-semibold">
                    {job.title || (isVi ? "Bài viết" : "Post")} · {job.platform}
                    {job.mediaCount > 0 ? ` · ${job.mediaCount} media` : ""}
                  </div>
                  <div className="truncate text-[11px] opacity-90">{job.statusText}</div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold tabular-nums">{pct}%</span>
                {!isSaving && (
                  <button
                    type="button"
                    onClick={() => removePostSaveJob(job.id)}
                    aria-label={isVi ? "Ẩn thông báo tiến trình" : "Dismiss progress"}
                    className="rounded-md p-1 opacity-75 transition hover:bg-black/20 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900/90">
              <div
                className={`h-full transition-all duration-200 ${
                  isSaving
                    ? "bg-cyan-400"
                    : isError
                      ? "bg-rose-400"
                      : "bg-emerald-400"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
