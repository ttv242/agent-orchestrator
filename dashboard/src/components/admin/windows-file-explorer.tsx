'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  FilePlus2,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Radio,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { MagicCard } from '@/components/magicui/magic-card';
import { BorderBeam } from '@/components/magicui/border-beam';
import { AnimatedList } from '@/components/magicui/animated-list';
import {
  isSuperAdminRole,
  type ExplorerEntry,
  type WatchEventPayload,
} from '@/lib/explorer-shared';

interface ContextMenuState {
  x: number;
  y: number;
  target: ExplorerEntry | null;
}

interface ActivityItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  tone: 'add' | 'change' | 'remove' | 'info';
}

export interface WindowsFileExplorerProps {
  userRole?: string | null;
  userEmail?: string | null;
  rootLabel?: string;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderEntryIcon(entry: ExplorerEntry, isSelected?: boolean) {
  if (entry.type === 'directory') {
    return isSelected ? (
      <FolderOpen className="h-5 w-5 shrink-0 text-amber-300" />
    ) : (
      <Folder className="h-5 w-5 shrink-0 fill-amber-400/20 text-amber-400" />
    );
  }
  if (entry.ext === '.json') {
    return <FileJson className="h-5 w-5 shrink-0 text-yellow-300" />;
  }
  if (
    ['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.py', '.sh'].includes(
      entry.ext
    )
  ) {
    return <FileCode2 className="h-5 w-5 shrink-0 text-sky-400" />;
  }
  return <FileText className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-300" />;
}

export function WindowsFileExplorer({
  userRole,
  userEmail,
  rootLabel = '/root/workspaces',
}: WindowsFileExplorerProps) {
  const [clientAuthorized, setClientAuthorized] = useState<boolean>(() =>
    isSuperAdminRole(userRole, userEmail)
  );

  useEffect(() => {
    if (isSuperAdminRole(userRole, userEmail)) {
      setClientAuthorized(true);
      return;
    }
    if (typeof document !== 'undefined') {
      const cookieMap = Object.fromEntries(
        document.cookie
          .split(';')
          .map((part) => part.trim())
          .filter(Boolean)
          .map((item) => {
            const idx = item.indexOf('=');
            if (idx === -1) return [item, ''];
            return [
              decodeURIComponent(item.slice(0, idx)),
              decodeURIComponent(item.slice(idx + 1)),
            ];
          })
      );
      setClientAuthorized(
        isSuperAdminRole(
          cookieMap.orch_user_role || cookieMap.user_role || cookieMap.role,
          cookieMap.orch_user_email
        )
      );
    }
  }, [userRole, userEmail]);

  const [rootPathLabel, setRootPathLabel] = useState<string>(rootLabel);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [entries, setEntries] = useState<ExplorerEntry[]>([]);
  const [subDirCache, setSubDirCache] = useState<Record<string, ExplorerEntry[]>>({});
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({ '': true });

  const [history, setHistory] = useState<string[]>(['']);
  const [historyIdx, setHistoryIdx] = useState<number>(0);

  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'details'>('grid');
  const [includeHidden, setIncludeHidden] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [recentChangedPath, setRecentChangedPath] = useState<string | null>(null);

  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [modalMode, setModalMode] = useState<'create-file' | 'create-dir' | 'rename' | null>(null);
  const [modalTarget, setModalTarget] = useState<ExplorerEntry | null>(null);
  const [modalValue, setModalValue] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  const [openFilePath, setOpenFilePath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [fileDirty, setFileDirty] = useState<boolean>(false);
  const [fileSaving, setFileSaving] = useState<boolean>(false);
  const [fileInfo, setFileInfo] = useState<string>('');

  const explorerRef = useRef<HTMLDivElement | null>(null);

  const pushActivity = useCallback(
    (title: string, subtitle: string, badge: string, tone: ActivityItem['tone']) => {
      setActivities((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title,
          subtitle,
          badge,
          tone,
        },
        ...prev.slice(0, 19),
      ]);
    },
    []
  );

  const fetchDir = useCallback(async (relPath: string, hidden: boolean) => {
    const qs = new URLSearchParams({
      path: relPath,
      hidden: hidden ? '1' : '0',
    });
    const res = await fetch(`/api/admin/explorer/tree?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (res.status === 403) {
      setClientAuthorized(false);
      throw new Error('FORBIDDEN_SUPER_ADMIN_ONLY');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to read directory');
    }
    return (await res.json()) as {
      root: string;
      currentPath: string;
      entries: ExplorerEntry[];
    };
  }, []);

  const loadCurrentFolder = useCallback(
    async (rel = currentPath, hidden = includeHidden, recordHistory = false) => {
      if (!clientAuthorized) return;
      setLoading(true);
      try {
        const data = await fetchDir(rel, hidden);
        if (data.root) setRootPathLabel(data.root);
        setCurrentPath(data.currentPath);
        setEntries(data.entries);
        setSubDirCache((prev) => ({ ...prev, [data.currentPath]: data.entries }));
        if (recordHistory) {
          setHistory((prev) => {
            const sliced = prev.slice(0, historyIdx + 1);
            if (sliced[sliced.length - 1] === data.currentPath) return sliced;
            const next = [...sliced, data.currentPath];
            setHistoryIdx(next.length - 1);
            return next;
          });
        }
      } catch (e) {
        pushActivity(
          'Lỗi đọc thư mục',
          e instanceof Error ? e.message : 'Unknown error',
          'ERR',
          'remove'
        );
      } finally {
        setLoading(false);
      }
    },
    [clientAuthorized, currentPath, includeHidden, fetchDir, historyIdx, pushActivity]
  );

  useEffect(() => {
    if (!clientAuthorized) return;
    void (async () => {
      setLoading(true);
      try {
        const data = await fetchDir(currentPath, includeHidden);
        if (data.root) setRootPathLabel(data.root);
        setCurrentPath(data.currentPath);
        setEntries(data.entries);
        setSubDirCache((prev) => ({ ...prev, [data.currentPath]: data.entries }));
      } catch {
        // handled via pushActivity or 403
      } finally {
        setLoading(false);
      }
    })();
  }, [clientAuthorized, includeHidden, fetchDir, currentPath]);

  useEffect(() => {
    if (!clientAuthorized) return;
    const es = new EventSource('/api/admin/explorer/watch');

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data) as WatchEventPayload;
        if (payload.type === 'ready') {
          setSseConnected(true);
          return;
        }

        const tone: ActivityItem['tone'] =
          payload.type === 'add' || payload.type === 'addDir'
            ? 'add'
            : payload.type === 'change'
              ? 'change'
              : 'remove';

        pushActivity(
          payload.relPath,
          `Sự kiện hệ thống: ${payload.type}`,
          payload.type,
          tone
        );

        setRecentChangedPath(payload.relPath);
        window.setTimeout(() => {
          setRecentChangedPath((cur) => (cur === payload.relPath ? null : cur));
        }, 1600);

        const inCurrent =
          payload.parentRelPath === currentPath ||
          payload.relPath.startsWith(currentPath ? `${currentPath}/` : '');

        if (inCurrent || currentPath === '') {
          void fetchDir(currentPath, includeHidden).then((data) => {
            setEntries(data.entries);
            setSubDirCache((prev) => ({ ...prev, [data.currentPath]: data.entries }));
          });
        }

        void fetchDir(payload.parentRelPath, includeHidden).then((data) => {
          setSubDirCache((prev) => ({ ...prev, [data.currentPath]: data.entries }));
        });
      } catch {
        // ignore malformed sse frame
      }
    };

    return () => {
      setSseConnected(false);
      es.close();
    };
  }, [clientAuthorized, currentPath, includeHidden, fetchDir, pushActivity]);

  useEffect(() => {
    const onDocClick = () => setContextMenu(null);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, []);

  const openFilePreview = useCallback(
    async (fileRelPath: string) => {
      try {
        const qs = new URLSearchParams({ path: fileRelPath });
        const res = await fetch(`/api/admin/explorer/file?${qs.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cannot open file');
        setOpenFilePath(data.relPath);
        setFileContent(data.content);
        setFileDirty(false);
        setFileInfo(
          `${formatBytes(data.size)}${data.truncated ? ' (đã cắt 2MB đầu)' : ''}`
        );
      } catch (e) {
        pushActivity(
          'Không mở được file',
          e instanceof Error ? e.message : 'Error',
          'ERR',
          'remove'
        );
      }
    },
    [pushActivity]
  );

  const saveOpenFile = useCallback(async () => {
    if (!openFilePath) return;
    setFileSaving(true);
    try {
      const res = await fetch('/api/admin/explorer/file', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: openFilePath,
          content: fileContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setFileDirty(false);
      pushActivity('Đã lưu file', openFilePath, 'SAVED', 'change');
    } catch (e) {
      pushActivity(
        'Lỗi lưu file',
        e instanceof Error ? e.message : 'Error',
        'ERR',
        'remove'
      );
    } finally {
      setFileSaving(false);
    }
  }, [openFilePath, fileContent, pushActivity]);

  const navigateTo = useCallback(
    (relPath: string) => {
      setSelectedPath(null);
      void loadCurrentFolder(relPath, includeHidden, true);
    },
    [includeHidden, loadCurrentFolder]
  );

  const goBack = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    void loadCurrentFolder(history[nextIdx], includeHidden, false);
  };

  const goForward = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    void loadCurrentFolder(history[nextIdx], includeHidden, false);
  };

  const goUp = () => {
    if (!currentPath) return;
    const parent = currentPath.includes('/')
      ? currentPath.slice(0, currentPath.lastIndexOf('/'))
      : '';
    navigateTo(parent);
  };

  const toggleTreeDir = async (dirRelPath: string) => {
    const nextExpanded = !expandedDirs[dirRelPath];
    setExpandedDirs((prev) => ({ ...prev, [dirRelPath]: nextExpanded }));
    if (nextExpanded && !subDirCache[dirRelPath]) {
      const data = await fetchDir(dirRelPath, includeHidden);
      setSubDirCache((prev) => ({ ...prev, [dirRelPath]: data.entries }));
    }
  };

  const openCreateModal = (type: 'file' | 'directory') => {
    setModalError(null);
    setModalTarget(null);
    setModalValue(type === 'directory' ? 'new-folder' : 'new-file.txt');
    setModalMode(type === 'directory' ? 'create-dir' : 'create-file');
  };

  const openRenameModal = (entry: ExplorerEntry) => {
    setModalError(null);
    setModalTarget(entry);
    setModalValue(entry.name);
    setModalMode('rename');
  };

  const handleDeleteEntry = useCallback(
    async (entry: ExplorerEntry) => {
      const confirmed = window.confirm(
        `Xóa ${entry.type === 'directory' ? 'thư mục' : 'file'} "${entry.relPath}"?`
      );
      if (!confirmed) return;

      try {
        const qs = new URLSearchParams({ path: entry.relPath });
        const res = await fetch(`/api/admin/explorer/entry?${qs.toString()}`, {
          method: 'DELETE',
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Delete failed');
        if (selectedPath === entry.relPath) setSelectedPath(null);
        if (openFilePath === entry.relPath) {
          setOpenFilePath(null);
          setFileDirty(false);
        }
        pushActivity('Đã xóa', entry.relPath, 'DELETE', 'remove');
        await loadCurrentFolder(currentPath, includeHidden, false);
      } catch (e) {
        pushActivity(
          'Lỗi xóa',
          e instanceof Error ? e.message : 'Error',
          'ERR',
          'remove'
        );
      }
    },
    [selectedPath, openFilePath, currentPath, includeHidden, loadCurrentFolder, pushActivity]
  );

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;
    const trimmed = modalValue.trim();
    if (!trimmed) {
      setModalError('Tên không được để trống.');
      return;
    }

    try {
      if (modalMode === 'create-dir' || modalMode === 'create-file') {
        const targetRel = currentPath ? `${currentPath}/${trimmed}` : trimmed;
        const res = await fetch('/api/admin/explorer/entry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: targetRel,
            type: modalMode === 'create-dir' ? 'directory' : 'file',
            content: '',
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Create failed');
        pushActivity(
          modalMode === 'create-dir' ? 'Tạo thư mục' : 'Tạo file',
          targetRel,
          'CREATE',
          'add'
        );
      } else if (modalMode === 'rename' && modalTarget) {
        const parent = modalTarget.relPath.includes('/')
          ? modalTarget.relPath.slice(0, modalTarget.relPath.lastIndexOf('/'))
          : '';
        const nextRel = parent ? `${parent}/${trimmed}` : trimmed;
        const res = await fetch('/api/admin/explorer/entry', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fromPath: modalTarget.relPath,
            toPath: nextRel,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Rename failed');
        if (selectedPath === modalTarget.relPath) setSelectedPath(nextRel);
        if (openFilePath === modalTarget.relPath) setOpenFilePath(nextRel);
        pushActivity('Đổi tên', `${modalTarget.relPath} → ${nextRel}`, 'RENAME', 'change');
      }

      setModalMode(null);
      setModalTarget(null);
      setModalError(null);
      await loadCurrentFolder(currentPath, includeHidden, false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Thao tác thất bại');
    }
  };

  const selectedEntry = useMemo(
    () => entries.find((item) => item.relPath === selectedPath) ?? null,
    [entries, selectedPath]
  );

  useEffect(() => {
    if (!clientAuthorized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
        return;
      }
      if (!selectedEntry) return;

      if (e.key === 'F2') {
        e.preventDefault();
        openRenameModal(selectedEntry);
      } else if (e.key === 'Delete') {
        e.preventDefault();
        void handleDeleteEntry(selectedEntry);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedEntry.type === 'directory') {
          navigateTo(selectedEntry.relPath);
        } else {
          void openFilePreview(selectedEntry.relPath);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clientAuthorized, selectedEntry, handleDeleteEntry, navigateTo, openFilePreview]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((item) => item.name.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const breadcrumbs = useMemo(() => {
    if (!currentPath) return [{ label: rootPathLabel, path: '' }];
    const parts = currentPath.split('/').filter(Boolean);
    const items = [{ label: rootPathLabel, path: '' }];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      items.push({ label: part, path: acc });
    }
    return items;
  }, [rootPathLabel, currentPath]);

  if (!clientAuthorized) {
    return (
      <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-center">
        <div className="max-w-md space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-300">
            <Lock className="h-5 w-5" />
          </div>
          <div className="text-sm font-semibold text-rose-200">
            Chỉ Super Admin mới có quyền truy cập Root File Explorer
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-400">
            Tài khoản hiện tại không có quyền `super_admin` để duyệt hoặc chỉnh sửa trực tiếp thư mục `{rootLabel}`.
          </p>
        </div>
      </div>
    );
  }

  const renderSubTree = (parentRel: string, depth = 0) => {
    const children = (subDirCache[parentRel] ?? []).filter(
      (item) => item.type === 'directory'
    );
    if (!expandedDirs[parentRel] || children.length === 0) return null;

    return (
      <div className="space-y-0.5">
        {children.map((dir) => {
          const isOpen = Boolean(expandedDirs[dir.relPath]);
          const isCurrent = currentPath === dir.relPath;
          return (
            <div key={dir.relPath}>
              <div
                style={{ paddingLeft: `${depth * 14 + 8}px` }}
                className={`group flex items-center gap-1 rounded-md py-1 pr-2 text-xs transition-colors ${
                  isCurrent
                    ? 'bg-sky-500/20 font-medium text-sky-200'
                    : 'text-slate-300 dark:text-slate-300 hover:bg-slate-800/80 dark:bg-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void toggleTreeDir(dir.relPath)}
                  className="rounded p-0.5 text-slate-400 dark:text-slate-400 hover:bg-slate-700/60 dark:bg-slate-700/60 hover:text-slate-100 dark:text-slate-100"
                  aria-label={`Toggle ${dir.name}`}
                >
                  <motion.span
                    className="block"
                    animate={{ rotate: isOpen ? 90 : 0 }}
                    transition={{ duration: 0.14 }}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </motion.span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(dir.relPath)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <Folder className="h-4 w-4 shrink-0 fill-amber-400/20 text-amber-400" />
                  <span className="truncate">{dir.name}</span>
                </button>
              </div>
              {renderSubTree(dir.relPath, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div
      ref={explorerRef}
      className="flex h-[680px] min-h-[560px] flex-col overflow-hidden rounded-xl border border-slate-800 dark:border-slate-800 bg-slate-950 dark:bg-slate-950 text-slate-100 dark:text-slate-100 shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 dark:border-slate-800 bg-slate-900/90 dark:bg-slate-900/90 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-8 items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 font-mono text-xs font-semibold text-amber-300">
            SUPER_ADMIN • {rootPathLabel}
          </span>

          <div className="mx-1 h-5 w-px bg-slate-800 dark:bg-slate-800" />

          <button
            type="button"
            onClick={() => openCreateModal('file')}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 dark:border-slate-700/80 bg-slate-800/80 dark:bg-slate-800/80 px-2.5 text-xs font-medium text-slate-100 dark:text-slate-100 hover:bg-slate-700 dark:bg-slate-700"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-sky-400" />
            New File
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('directory')}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 dark:border-slate-700/80 bg-slate-800/80 dark:bg-slate-800/80 px-2.5 text-xs font-medium text-slate-100 dark:text-slate-100 hover:bg-slate-700 dark:bg-slate-700"
          >
            <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
            New Folder
          </button>

          <button
            type="button"
            disabled={!selectedEntry}
            onClick={() => selectedEntry && openRenameModal(selectedEntry)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 dark:border-slate-700/80 bg-slate-800/60 dark:bg-slate-800/60 px-2.5 text-xs text-slate-200 dark:text-slate-200 hover:bg-slate-700 dark:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Pencil className="h-3.5 w-3.5" />
            Rename
          </button>

          <button
            type="button"
            disabled={!selectedEntry}
            onClick={() => selectedEntry && void handleDeleteEntry(selectedEntry)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs text-rose-300 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              sseConnected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Radio className="h-3 w-3 animate-pulse" />
            {sseConnected ? 'Realtime Sync' : 'Reconnecting'}
          </div>

          <button
            type="button"
            onClick={() => setIncludeHidden((v) => !v)}
            title="Hiện/ẩn node_modules, .next, .git, .cache, venv"
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs ${
              includeHidden
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 text-slate-400 dark:text-slate-400 hover:text-slate-200 dark:text-slate-200'
            }`}
          >
            {includeHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Hidden
          </button>

          <div className="flex rounded-md border border-slate-800 dark:border-slate-800 bg-slate-950 dark:bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded p-1.5 ${
                viewMode === 'grid'
                  ? 'bg-slate-800 dark:bg-slate-800 text-sky-400'
                  : 'text-slate-400 dark:text-slate-400 hover:text-slate-200 dark:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('details')}
              aria-label="Details view"
              className={`rounded p-1.5 ${
                viewMode === 'details'
                  ? 'bg-slate-800 dark:bg-slate-800 text-sky-400'
                  : 'text-slate-400 dark:text-slate-400 hover:text-slate-200 dark:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadCurrentFolder(currentPath, includeHidden, false)}
            aria-label="Refresh"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 text-slate-300 dark:text-slate-300 hover:bg-slate-800 dark:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-800/90 dark:border-slate-800/90 bg-slate-900/50 dark:bg-slate-900/50 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={historyIdx <= 0}
            onClick={goBack}
            className="rounded p-1 text-slate-300 dark:text-slate-300 hover:bg-slate-800 dark:bg-slate-800 disabled:opacity-30"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={historyIdx >= history.length - 1}
            onClick={goForward}
            className="rounded p-1 text-slate-300 dark:text-slate-300 hover:bg-slate-800 dark:bg-slate-800 disabled:opacity-30"
            aria-label="Forward"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!currentPath}
            onClick={goUp}
            className="rounded p-1 text-slate-300 dark:text-slate-300 hover:bg-slate-800 dark:bg-slate-800 disabled:opacity-30"
            aria-label="Up"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-md border border-slate-800 dark:border-slate-800 bg-slate-950 dark:bg-slate-950 px-2.5 py-1">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.path || 'root'}>
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-600" />}
              <button
                type="button"
                onClick={() => navigateTo(crumb.path)}
                className="shrink-0 rounded px-1 py-0.5 font-medium text-slate-200 dark:text-slate-200 hover:bg-slate-800 dark:bg-slate-800 hover:text-sky-300"
              >
                {crumb.label}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="relative w-52 shrink-0">
          <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter in folder..."
            className="h-7 w-full rounded-md border border-slate-800 dark:border-slate-800 bg-slate-950 dark:bg-slate-950 pr-2 pl-8 text-xs text-slate-100 dark:text-slate-100 placeholder:text-slate-500 dark:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_340px]">
        <aside className="overflow-y-auto border-r border-slate-800 dark:border-slate-800 bg-slate-900/40 dark:bg-slate-900/40 p-2">
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-400 uppercase">
            Root Tree
          </div>
          <div>
            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                currentPath === ''
                  ? 'bg-sky-500/20 font-semibold text-sky-200'
                  : 'text-slate-200 dark:text-slate-200 hover:bg-slate-800/80 dark:bg-slate-800/80'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedDirs((prev) => ({ ...prev, '': !prev[''] }))
                }
                className="rounded p-0.5 text-slate-400 dark:text-slate-400 hover:text-slate-100 dark:text-slate-100"
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 transition-transform ${
                    expandedDirs[''] ? 'rotate-90' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('')}
                className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
              >
                <Folder className="h-4 w-4 shrink-0 fill-sky-400/20 text-sky-400" />
                <span className="truncate">{rootPathLabel}</span>
              </button>
            </div>
            {renderSubTree('', 1)}
          </div>
        </aside>

        <main
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY, target: null });
          }}
          className="overflow-y-auto bg-slate-950/70 dark:bg-slate-950/70 p-3"
        >
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              <AnimatePresence mode="popLayout">
                {filteredEntries.map((entry) => {
                  const isSelected = selectedPath === entry.relPath;
                  const isRecent = recentChangedPath === entry.relPath;
                  return (
                    <MagicCard
                      key={entry.relPath}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPath(entry.relPath);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (entry.type === 'directory') {
                          navigateTo(entry.relPath);
                        } else {
                          void openFilePreview(entry.relPath);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedPath(entry.relPath);
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          target: entry,
                        });
                      }}
                      className={`cursor-pointer p-2.5 select-none ${
                        isSelected
                          ? 'border-sky-400/80 bg-sky-500/15'
                          : 'border-slate-800/90 dark:border-slate-800/90 bg-slate-900/60 dark:bg-slate-900/60 hover:border-slate-700 dark:border-slate-700'
                      }`}
                    >
                      {isRecent && <BorderBeam duration={3} />}
                      <div className="flex flex-col items-center gap-2 text-center">
                        {renderEntryIcon(entry, isSelected)}
                        <span className="line-clamp-2 w-full text-xs font-medium break-all text-slate-100 dark:text-slate-100">
                          {entry.name}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-400">
                          {entry.type === 'directory'
                            ? 'Folder'
                            : formatBytes(entry.size)}
                        </span>
                      </div>
                    </MagicCard>
                  );
                })}
              </AnimatePresence>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-800 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 text-slate-400 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Size</th>
                    <th className="px-3 py-2 font-medium">Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredEntries.map((entry) => {
                    const isSelected = selectedPath === entry.relPath;
                    return (
                      <tr
                        key={entry.relPath}
                        onClick={() => setSelectedPath(entry.relPath)}
                        onDoubleClick={() => {
                          if (entry.type === 'directory') {
                            navigateTo(entry.relPath);
                          } else {
                            void openFilePreview(entry.relPath);
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedPath(entry.relPath);
                          setContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            target: entry,
                          });
                        }}
                        className={`cursor-pointer select-none ${
                          isSelected
                            ? 'bg-sky-500/20 text-sky-100'
                            : 'hover:bg-slate-900/80 dark:bg-slate-900/80'
                        }`}
                      >
                        <td className="flex items-center gap-2 px-3 py-2 font-medium">
                          {renderEntryIcon(entry, isSelected)}
                          <span className="truncate">{entry.name}</span>
                        </td>
                        <td className="px-3 py-2 text-slate-400 dark:text-slate-400">
                          {entry.type === 'directory'
                            ? 'File folder'
                            : entry.ext || 'File'}
                        </td>
                        <td className="px-3 py-2 text-slate-400 dark:text-slate-400">
                          {entry.type === 'directory' ? '—' : formatBytes(entry.size)}
                        </td>
                        <td className="px-3 py-2 text-slate-400 dark:text-slate-400">
                          {new Date(entry.mtime).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!loading && filteredEntries.length === 0 && (
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-800 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-500">
              Thư mục trống hoặc không có kết quả khớp bộ lọc.
            </div>
          )}
        </main>

        <aside className="flex min-h-0 flex-col border-t border-slate-800 dark:border-slate-800 bg-slate-900/40 dark:bg-slate-900/40 lg:border-t-0 lg:border-l">
          <div className="flex min-h-[220px] flex-1 flex-col border-b border-slate-800 dark:border-slate-800 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-100 dark:text-slate-100">
                  {openFilePath ? openFilePath : 'File Preview & Editor'}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-400">
                  {openFilePath
                    ? `${fileInfo}${fileDirty ? ' • Chưa lưu' : ''}`
                    : 'Double-click file để xem hoặc sửa nội dung'}
                </div>
              </div>
              {openFilePath && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={fileSaving || !fileDirty}
                    onClick={() => void saveOpenFile()}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-sky-500 px-2.5 text-xs font-medium text-slate-950 dark:text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenFilePath(null);
                      setFileDirty(false);
                    }}
                    className="rounded p-1 text-slate-400 dark:text-slate-400 hover:bg-slate-800 dark:bg-slate-800 hover:text-slate-100 dark:text-slate-100"
                    aria-label="Close editor"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {openFilePath ? (
              <textarea
                value={fileContent}
                onChange={(e) => {
                  setFileContent(e.target.value);
                  setFileDirty(true);
                }}
                spellCheck={false}
                className="min-h-0 flex-1 w-full resize-none rounded-md border border-slate-800 dark:border-slate-800 bg-slate-950 dark:bg-slate-950 p-2.5 font-mono text-xs leading-relaxed text-slate-100 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-slate-800/90 dark:border-slate-800/90 bg-slate-950/40 dark:bg-slate-950/40 p-4 text-center text-xs text-slate-500 dark:text-slate-500">
                Chọn và double-click một file bất kỳ để mở trình chỉnh sửa nhanh.
              </div>
            )}
          </div>

          <div className="flex h-48 flex-col p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-400 uppercase">
              <span>Realtime Watcher Events</span>
              <span>{activities.length}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {activities.length > 0 ? (
                <AnimatedList items={activities} />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500 dark:text-slate-500">
                  Đang lắng nghe thay đổi file từ {rootPathLabel}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      <div className="flex items-center justify-between border-t border-slate-800 dark:border-slate-800 bg-slate-900 dark:bg-slate-900 px-3 py-1.5 text-[11px] text-slate-400 dark:text-slate-400">
        <div>
          {filteredEntries.length} items
          {selectedEntry ? ` • Selected: ${selectedEntry.name}` : ''}
        </div>
        <div>Phím tắt: Enter mở • F2 đổi tên • Del xóa</div>
      </div>

      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 rounded-lg border border-slate-700 dark:border-slate-700 bg-slate-900 dark:bg-slate-900 py-1 text-xs text-slate-100 dark:text-slate-100 shadow-xl"
        >
          {contextMenu.target ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const t = contextMenu.target!;
                  setContextMenu(null);
                  if (t.type === 'directory') navigateTo(t.relPath);
                  else void openFilePreview(t.relPath);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-800 dark:bg-slate-800"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = contextMenu.target!;
                  setContextMenu(null);
                  openRenameModal(t);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-800 dark:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-400 dark:text-slate-400" />
                Rename (F2)
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = contextMenu.target!;
                  setContextMenu(null);
                  void handleDeleteEntry(t);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete (Del)
              </button>
              <div className="my-1 border-t border-slate-800 dark:border-slate-800" />
            </>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              openCreateModal('file');
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-800 dark:bg-slate-800"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-sky-400" />
            New File
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              openCreateModal('directory');
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-800 dark:bg-slate-800"
          >
            <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
            New Folder
          </button>
        </div>
      )}

      {modalMode && (
        <div
          onClick={() => setModalMode(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void submitModal(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-slate-700 dark:border-slate-700 bg-slate-900 dark:bg-slate-900 p-4 text-slate-100 dark:text-slate-100 shadow-2xl"
          >
            <h3 className="text-sm font-semibold">
              {modalMode === 'create-dir'
                ? 'Tạo thư mục mới'
                : modalMode === 'create-file'
                  ? 'Tạo file mới'
                  : 'Đổi tên'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
              Thư mục hiện tại: {rootPathLabel}/{currentPath}
            </p>
            <input
              type="text"
              autoFocus
              value={modalValue}
              onChange={(e) => setModalValue(e.target.value)}
              className="mt-3 h-9 w-full rounded-lg border border-slate-700 dark:border-slate-700 bg-slate-950 dark:bg-slate-950 px-3 text-xs text-slate-100 dark:text-slate-100 focus:border-sky-400 focus:outline-none"
            />
            {modalError && (
              <p className="mt-1.5 text-xs text-rose-400">{modalError}</p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="h-8 rounded-lg border border-slate-700 dark:border-slate-700 px-3 text-xs text-slate-300 dark:text-slate-300 hover:bg-slate-800 dark:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-8 rounded-lg bg-sky-500 px-3 text-xs font-medium text-slate-950 dark:text-slate-950 hover:bg-sky-400"
              >
                Xác nhận
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
