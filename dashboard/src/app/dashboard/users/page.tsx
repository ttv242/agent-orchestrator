"use client";

import React from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { MagicCard } from "@/components/magicui/magic-card";
import { useI18n } from "@/components/i18n-provider";

interface AdminUserRow {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  status: string;
}

interface BlacklistRow {
  id: string;
  email: string;
  blacklistedReason?: string | null;
}

function extractArray<T>(payload: unknown, keys: string[]): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  for (const k of keys) {
    if (Array.isArray(obj[k])) return obj[k] as T[];
  }
  if (obj.data && typeof obj.data === "object") {
    const inner = obj.data as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(inner[k])) return inner[k] as T[];
    }
    if (Array.isArray(obj.data)) return obj.data as T[];
  }
  return [];
}

export default function DashboardUsersPage() {
  const { dict: t } = useI18n();
  const [users, setUsers] = React.useState<AdminUserRow[]>([]);
  const [blacklist, setBlacklist] = React.useState<BlacklistRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const [newUserEmail, setNewUserEmail] = React.useState("");
  const [newUserName, setNewUserName] = React.useState("");
  const [newUserRole, setNewUserRole] = React.useState("USER");
  const [newUserStatus, setNewUserStatus] = React.useState("APPROVED");

  const [blockEmail, setBlockEmail] = React.useState("");
  const [blockReason, setBlockReason] = React.useState("");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const [uRes, bRes] = await Promise.all([
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/blacklist", { cache: "no-store" }),
      ]);
      const uData = await uRes.json().catch(() => ({}));
      const bData = await bRes.json().catch(() => ({}));

      if (!uRes.ok || !bRes.ok) {
        setMessage(
          uData?.error ||
            bData?.error ||
            `Users HTTP ${uRes.status} / Blacklist HTTP ${bRes.status}`,
        );
      }

      setUsers(extractArray<AdminUserRow>(uData, ["users", "items", "records"]));
      setBlacklist(
        extractArray<BlacklistRow>(bData, ["items", "blacklist", "users", "records"]),
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!newUserEmail.trim()) return;
    setMessage("");
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newUserEmail.trim(),
        name: newUserName.trim() || undefined,
        role: newUserRole,
        status: newUserStatus,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data?.error || `Create user failed (HTTP ${res.status})`);
      return;
    }
    setNewUserEmail("");
    setNewUserName("");
    setMessage(t.msgSavedUser);
    await loadData();
  }

  async function handlePatchUser(user: AdminUserRow, patch: Partial<AdminUserRow>) {
    setMessage("");
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(user.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, ...patch }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data?.error || `Update user failed (HTTP ${res.status})`);
      return;
    }
    setMessage(t.msgUpdatedUser);
    await loadData();
  }

  async function handleDeleteUser(user: AdminUserRow) {
    setMessage("");
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(user.id)}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data?.error || `Delete user failed (HTTP ${res.status})`);
      return;
    }
    setMessage(t.msgDeletedUser);
    await loadData();
  }

  async function handleAddBlacklist(e: React.FormEvent) {
    e.preventDefault();
    if (!blockEmail.trim()) return;
    setMessage("");
    const res = await fetch("/api/admin/blacklist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: blockEmail.trim(),
        reason: blockReason.trim() || undefined,
        blacklistedReason: blockReason.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data?.error || `Blacklist failed (HTTP ${res.status})`);
      return;
    }
    setBlockEmail("");
    setBlockReason("");
    setMessage(t.msgAddedBlacklist);
    await loadData();
  }

  async function handleRemoveBlacklist(email: string) {
    setMessage("");
    const res = await fetch(
      `/api/admin/blacklist?email=${encodeURIComponent(email)}`,
      { method: "DELETE" },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data?.error || `Remove blacklist failed (HTTP ${res.status})`);
      return;
    }
    setMessage(`${t.msgRemovedBlacklist} ${email}`);
    await loadData();
  }

  return (
    <div className="space-y-5">
      <MagicCard className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-sm font-semibold text-zinc-100 dark:text-zinc-100">
            {t.identityTitle}
          </h1>
          <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-400">{t.identityDesc}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-1.5 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 hover:bg-cyan-300 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? t.syncing : t.refresh}</span>
        </button>
      </MagicCard>

      {message && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 font-mono text-xs text-amber-200">
          {message}
        </div>
      )}

      <MagicCard className="p-5 space-y-4">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300 dark:text-zinc-300">
          {t.usersTab} ({users.length})
        </h2>

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input
            type="email"
            required
            value={newUserEmail}
            onChange={(e) => setNewUserEmail(e.target.value)}
            placeholder={t.newEmailPlaceholder}
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100 sm:col-span-2"
          />
          <input
            type="text"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            placeholder={t.newNamePlaceholder}
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100"
          />
          <select
            value={newUserRole}
            onChange={(e) => setNewUserRole(e.target.value)}
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 dark:bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100"
          >
            <option value="USER">USER</option>
            <option value="OPERATOR">OPERATOR</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 hover:bg-emerald-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addUserBtn}</span>
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/70 dark:bg-zinc-950/70">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-zinc-800 dark:border-zinc-800 text-zinc-400 dark:text-zinc-400">
              <tr>
                <th className="px-3.5 py-2.5">{t.colAccount}</th>
                <th className="px-3.5 py-2.5">{t.colRole}</th>
                <th className="px-3.5 py-2.5">{t.colStatus}</th>
                <th className="px-3.5 py-2.5 text-right">{t.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {users.map((u) => (
                <tr key={u.id || u.email}>
                  <td className="px-3.5 py-2.5 text-zinc-100 dark:text-zinc-100">
                    <div>{u.email}</div>
                    {u.name && <div className="text-[11px] text-zinc-500 dark:text-zinc-500">{u.name}</div>}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <select
                      value={u.role}
                      onChange={(e) => void handlePatchUser(u, { role: e.target.value })}
                      className="rounded-lg border border-zinc-700 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-900 px-2 py-1 text-cyan-300"
                    >
                      <option value="USER">USER</option>
                      <option value="OPERATOR">OPERATOR</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                    </select>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <select
                      value={u.status}
                      onChange={(e) => void handlePatchUser(u, { status: e.target.value })}
                      className="rounded-lg border border-zinc-700 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-900 px-2 py-1 text-zinc-200 dark:text-zinc-200"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="APPROVED">APPROVED</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDeleteUser(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-1 text-rose-300 hover:bg-rose-900/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.deleteBtn}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3.5 py-6 text-center text-zinc-500 dark:text-zinc-500">
                    {t.noUsersFound}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </MagicCard>

      <MagicCard className="p-5 space-y-4">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300 dark:text-zinc-300">
          {t.blacklistTab} ({blacklist.length})
        </h2>

        <form onSubmit={handleAddBlacklist} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="email"
            required
            value={blockEmail}
            onChange={(e) => setBlockEmail(e.target.value)}
            placeholder={t.blockEmailPlaceholder}
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100"
          />
          <input
            type="text"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder={t.blockReasonPlaceholder}
            className="rounded-xl border border-zinc-700 dark:border-zinc-700 bg-zinc-950 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 dark:text-zinc-100 sm:col-span-2"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-400 px-3 py-2 font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-950 hover:bg-rose-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.blockEmailBtn}</span>
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-zinc-800 dark:border-zinc-800 bg-zinc-950/70 dark:bg-zinc-950/70">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-zinc-800 dark:border-zinc-800 text-zinc-400 dark:text-zinc-400">
              <tr>
                <th className="px-3.5 py-2.5">{t.colBlockedEmail}</th>
                <th className="px-3.5 py-2.5">{t.colReason}</th>
                <th className="px-3.5 py-2.5 text-right">{t.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {blacklist.map((item) => (
                <tr key={item.id || item.email}>
                  <td className="px-3.5 py-2.5 text-rose-300">{item.email}</td>
                  <td className="px-3.5 py-2.5 text-zinc-300 dark:text-zinc-300">
                    {item.blacklistedReason || "-"}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => void handleRemoveBlacklist(item.email)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-900 px-2.5 py-1 text-zinc-300 dark:text-zinc-300 hover:bg-zinc-800 dark:bg-zinc-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.removeBtn}</span>
                    </button>
                  </td>
                </tr>
              ))}
              {blacklist.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3.5 py-6 text-center text-zinc-500 dark:text-zinc-500">
                    {t.noBlacklistItems}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </MagicCard>
    </div>
  );
}
