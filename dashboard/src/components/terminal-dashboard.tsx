"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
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

export function TerminalDashboard({
  initialUser,
  authError,
  forceLoginFirst = true,
}: {
  initialUser: UserInfo | null;
  authError?: string;
  forceLoginFirst?: boolean;
}) {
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

  async function checkHealth() {
    if (isLocked) return;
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
    }
  }

  async function runLlmTest(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked || running) return;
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
      if (res.status === 401) {
        dispatch(clearSessionState());
        return;
      }
      const text = await res.text();
      dispatch(appendLog(`[RES /api/llm/test] (${res.status}, ${elapsed}ms): ${text}`));
    } catch (err) {
      dispatch(appendLog(`[ERR /api/llm/test] -> ${(err as Error).message}`));
    } finally {
      dispatch(setRunning(false));
    }
  }

  async function handleLogout() {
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

  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 font-mono overflow-hidden">
      {/* Terminal nền: dùng motion.div chuyển trạng thái blur/scale/opacity mượt */}
      <motion.div
        aria-hidden={isLocked}
        animate={
          isLocked
            ? { filter: "blur(10px)", scale: 1.015, opacity: 0.48 }
            : { filter: "blur(0px)", scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className={`mx-auto max-w-5xl p-6 ${
          isLocked ? "pointer-events-none select-none" : ""
        }`}
      >
        <BlurFade delay={0.05} inView>
          <motion.header
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="flex flex-wrap items-center justify-between gap-4 border border-zinc-800 bg-zinc-900/80 px-4 py-3 rounded-lg"
          >
            <div className="flex items-center gap-3">
              <motion.span
                animate={{ scale: [1, 1.25, 1], opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="h-2.5 w-2.5 rounded-full bg-emerald-400"
              />
              <span className="text-sm font-semibold tracking-wide">
                ORCHESTRATOR // TERMINAL CONSOLE
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="text-zinc-400">
                STATUS: <strong className="text-emerald-400">{healthStatus}</strong>
              </span>
              <span className="text-zinc-400">
                RTT: <NumberTicker value={latencyMs} className="text-cyan-400 font-semibold" />
                <span className="text-cyan-400 ml-0.5">ms</span>
              </span>
              {user && !isLocked && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={handleLogout}
                  className="rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:bg-zinc-800"
                >
                  logout ({user.email})
                </motion.button>
              )}
            </div>
          </motion.header>
        </BlurFade>

        <BlurFade delay={0.12} inView>
          <motion.form
            onSubmit={runLlmTest}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.06 }}
            className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4"
          >
            <input
              value={model}
              onChange={(e) => dispatch(setModel(e.target.value))}
              placeholder="model (e.g. fast-llm)"
              className="md:col-span-3 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-emerald-500"
            />
            <input
              value={prompt}
              onChange={(e) => dispatch(setPrompt(e.target.value))}
              placeholder="Enter prompt for /api/llm/test..."
              className="md:col-span-6 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-emerald-500"
            />
            <div className="md:col-span-3 flex gap-2">
              <motion.button
                type="submit"
                disabled={running}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                className="flex-1 rounded bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {running ? "RUNNING..." : "RUN /llm/test"}
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={checkHealth}
                className="rounded border border-zinc-700 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                HEALTH
              </motion.button>
            </div>
          </motion.form>
        </BlurFade>

        <BlurFade delay={0.18} inView>
          <section className="mt-4 rounded-lg border border-zinc-800 bg-black/90 p-4 h-[380px] overflow-y-auto text-xs leading-6">
            <AnimatePresence initial={false}>
              {terminalLogs.map((item) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="text-zinc-300 whitespace-pre-wrap break-all"
                >
                  {item.text}
                </motion.div>
              ))}
            </AnimatePresence>
          </section>
        </BlurFade>
      </motion.div>

      {/* Overlay làm mờ + Hộp đăng nhập Google nổi lên trước */}
      <AnimatePresence>
        {isLocked && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900/95 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <span className="flex items-center gap-2 text-xs uppercase tracking-wider text-amber-400">
                  <motion.span
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    className="inline-block h-2 w-2 rounded-full bg-amber-400"
                  />
                  auth required
                </span>
                <span className="text-[11px] text-zinc-500">/dashboard</span>
              </div>

              <h1 className="mt-4 text-lg font-semibold text-zinc-100">
                Sign in with Google
              </h1>
              <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                Authenticate first to unlock the terminal and route requests through{" "}
                <code className="text-zinc-200">/api/*</code>.
              </p>

              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-3 rounded border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-300"
                >
                  Auth error: {authError}
                </motion.div>
              )}

              <motion.a
                href="/api/auth/google/start"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200"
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
  );
}
