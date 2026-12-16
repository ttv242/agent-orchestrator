"use client";

import React from "react";
import { Bell, CheckCheck, Trash2, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

export interface RetryPostDraft {
  mode: "create" | "edit";
  targetId?: string | null;
  title: string;
  platform: string;
  status: string;
  content: string;
  hashtags: string;
}

export interface AppNotification {
  id: string;
  title: string;
  detail?: string;
  level: "info" | "success" | "warning";
  time: string;
  read: boolean;
  retryDraft?: RetryPostDraft;
}

const STORAGE_KEY = "orchestrator:notifications:v1";

const DEFAULT_ITEMS: AppNotification[] = [
  {
    id: "init-health",
    title: "Stack Telemetry Ready",
    detail: "Monitoring /api/stack/health & runtime proxy",
    level: "info",
    time: "now",
    read: false,
  },
];

export function NotificationBell() {
  const { locale } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<AppNotification[]>(DEFAULT_ITEMS);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppNotification[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems(parsed.slice(0, 25));
        }
      }
    } catch {}
  }, []);

  const persist = React.useCallback((next: AppNotification[]) => {
    const trimmed = next.slice(0, 25);
    setItems(trimmed);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }, []);

  React.useEffect(() => {
    let active = true;
    let prevStatus = "";

    const probe = async () => {
      try {
        const res = await fetch("/api/stack/health", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        const st = res.ok
          ? String(data?.status || "ONLINE").toUpperCase()
          : `HTTP ${res.status}`;
        if (prevStatus && prevStatus !== st) {
          const isWarn = !res.ok || st.includes("DEGRADED") || st.includes("DOWN");
          const entry: AppNotification = {
            id: `health-${Date.now()}`,
            title: locale === "vi" ? `Trạng thái stack: ${st}` : `Stack status: ${st}`,
            detail: `/api/stack/health (${prevStatus} → ${st})`,
            level: isWarn ? "warning" : "success",
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            read: false,
          };
          setItems((cur) => {
            const next = [entry, ...cur].slice(0, 25);
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
          });
        }
        prevStatus = st;
      } catch {}
    };

    void probe();
    const timer = window.setInterval(() => void probe(), 45000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [locale]);

  React.useEffect(() => {
    const onNotify = (ev: Event) => {
      const ce = ev as CustomEvent<Partial<AppNotification>>;
      if (!ce.detail?.title) return;
      const entry: AppNotification = {
        id: ce.detail.id || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: ce.detail.title,
        detail: ce.detail.detail,
        level: ce.detail.level || "info",
        time:
          ce.detail.time ||
          new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        read: false,
        retryDraft: ce.detail.retryDraft,
      };
      setItems((cur) => {
        const next = [entry, ...cur].slice(0, 25);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    };
    window.addEventListener("orchestrator:notify", onNotify);
    return () => window.removeEventListener("orchestrator:notify", onNotify);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const unreadCount = items.filter((i) => !i.read).length;

  const markAllRead = () => {
    persist(items.map((i) => ({ ...i, read: true })));
  };

  const handleItemClick = (item: AppNotification) => {
    const next = items.map((i) => (i.id === item.id ? { ...i, read: true } : i));
    persist(next);
    if (item.retryDraft) {
      setOpen(false);
      window.dispatchEvent(
        new CustomEvent("sample-posts:reopen-draft", {
          detail: item.retryDraft,
        }),
      );
    }
  };

  const clearAll = () => {
    persist([]);
  };

  return (
    <div ref={containerRef} className="relative z-40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={locale === "vi" ? "Thông báo" : "Notifications"}
        title={locale === "vi" ? "Thông báo hệ thống" : "System notifications"}
        className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900/90 text-zinc-200 transition hover:border-cyan-400/50 hover:text-cyan-300"
      >
        <Bell className="h-3.5 w-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white shadow">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-3 top-14 z-50 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-zinc-700/90 bg-zinc-950/95 text-zinc-100 shadow-2xl backdrop-blur-xl sm:absolute sm:right-0 sm:top-10 sm:w-96">
          <div className="flex items-center justify-between border-b border-zinc-800/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold">
              <span>{locale === "vi" ? "Thông báo" : "Notifications"}</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] text-cyan-300">
                  {unreadCount} {locale === "vi" ? "mới" : "unread"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={markAllRead}
                title={locale === "vi" ? "Đánh dấu tất cả đã đọc" : "Mark all as read"}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 font-mono text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-emerald-300"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Đã đọc" : "Read"}</span>
              </button>
              <button
                type="button"
                onClick={clearAll}
                title={locale === "vi" ? "Xóa tất cả" : "Clear all"}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 font-mono text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 divide-y divide-zinc-800/70 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center font-mono text-xs text-zinc-500">
                {locale === "vi" ? "Chưa có thông báo nào." : "No notifications yet."}
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-zinc-900/80 ${
                    item.read ? "opacity-70" : "bg-cyan-500/[0.04]"
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {item.level === "warning" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    ) : item.level === "success" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Info className="h-4 w-4 text-cyan-400" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-mono text-xs font-medium text-zinc-100">
                        {item.title}
                      </p>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                        {item.time}
                      </span>
                    </div>
                    {item.detail && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">
                        {item.detail}
                      </p>
                    )}
                    {item.retryDraft && (
                      <p className="mt-1 font-mono text-[10px] text-amber-300">
                        {locale === "vi"
                          ? "Nhấn để mở lại form với đủ nội dung"
                          : "Click to reopen form with saved content"}
                      </p>
                    )}
                  </div>
                  {!item.read && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan-400" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
