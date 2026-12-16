import { authorizeSuperAdminRequest } from '@/lib/auth-session';
import type { ExplorerEntry, WatchEventPayload } from '@/lib/explorer-shared';
export { authorizeSuperAdminRequest };
export type { ExplorerEntry, WatchEventPayload };
import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import type { NextRequest } from 'next/server';
import chokidar, { type FSWatcher } from 'chokidar';

export const EXPLORER_ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.EXPLORER_ROOT || '/root/workspaces');

export const DEFAULT_HIDDEN_NAMES = new Set([
  'node_modules',
  '.next',
  '.git',
  '.turbo',
  '.cache',
  '__pycache__',
  'venv',
  'dist',
  'build',
  '.DS_Store',
]);


export function normalizeRelPath(input?: string | null): string {
  if (!input) return '';
  const cleaned = input.replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned === '.') return '';
  return cleaned;
}

export function resolveRootEntryPath(relPath?: string | null): {
  rootDir: string;
  relPath: string;
  absPath: string;
} {
  const rootDir = EXPLORER_ROOT;
  const safeRel = normalizeRelPath(relPath);
  const absPath = path.resolve(rootDir, safeRel);
  const rootWithSep = rootDir.endsWith(path.sep)
    ? rootDir
    : `${rootDir}${path.sep}`;

  if (absPath !== rootDir && !absPath.startsWith(rootWithSep)) {
    throw new Error('PATH_TRAVERSAL_DENIED');
  }
  return { rootDir, relPath: safeRel, absPath };
}

export async function readDirectoryEntries(
  relPath?: string | null,
  includeHidden = false
): Promise<{ root: string; currentPath: string; entries: ExplorerEntry[] }> {
  const { rootDir, relPath: safeRel, absPath } = resolveRootEntryPath(relPath);
  const stat = await fs.stat(/*turbopackIgnore: true*/ absPath);
  if (!stat.isDirectory()) {
    throw new Error('NOT_A_DIRECTORY');
  }

  const rawItems = await fs.readdir(/*turbopackIgnore: true*/ absPath, { withFileTypes: true });
  const entries: ExplorerEntry[] = [];

  for (const item of rawItems) {
    if (!includeHidden && DEFAULT_HIDDEN_NAMES.has(item.name)) {
      continue;
    }
    const itemRel = safeRel ? `${safeRel}/${item.name}` : item.name;
    const itemAbs = path.join(absPath, item.name);

    let itemStat;
    try {
      itemStat = await fs.stat(itemAbs);
    } catch {
      continue;
    }

    const isDir = itemStat.isDirectory();
    const ext = isDir ? '' : path.extname(item.name).toLowerCase();

    entries.push({
      name: item.name,
      relPath: itemRel,
      type: isDir ? 'directory' : 'file',
      size: isDir ? 0 : itemStat.size,
      mtime: itemStat.mtime.toISOString(),
      ext,
    });
  }

  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return { root: rootDir, currentPath: safeRel, entries };
}

export async function readTextFile(
  relPath: string,
  maxBytes = 2 * 1024 * 1024
): Promise<{ relPath: string; content: string; size: number; truncated: boolean }> {
  const { absPath, relPath: safeRel } = resolveRootEntryPath(relPath);
  if (!safeRel) throw new Error('FILE_PATH_REQUIRED');
  const st = await fs.stat(/*turbopackIgnore: true*/ absPath);
  if (!st.isFile()) throw new Error('NOT_A_FILE');

  const truncated = st.size > maxBytes;
  const buf = await fs.readFile(/*turbopackIgnore: true*/ absPath);
  const sliced = truncated ? buf.subarray(0, maxBytes) : buf;
  return {
    relPath: safeRel,
    content: sliced.toString('utf8'),
    size: st.size,
    truncated,
  };
}

export async function writeTextFile(
  relPath: string,
  content: string
): Promise<{ relPath: string; size: number }> {
  const { absPath, relPath: safeRel } = resolveRootEntryPath(relPath);
  if (!safeRel) throw new Error('FILE_PATH_REQUIRED');
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ absPath, content, 'utf8');
  const st = await fs.stat(/*turbopackIgnore: true*/ absPath);
  return { relPath: safeRel, size: st.size };
}

export async function createEntry(
  relPath: string,
  entryType: 'directory' | 'file',
  content = ''
): Promise<{ relPath: string; type: 'directory' | 'file' }> {
  const { absPath, relPath: safeRel } = resolveRootEntryPath(relPath);
  if (!safeRel) throw new Error('ENTRY_PATH_REQUIRED');

  if (fssync.existsSync(/*turbopackIgnore: true*/ absPath)) {
    throw new Error('ENTRY_ALREADY_EXISTS');
  }

  if (entryType === 'directory') {
    await fs.mkdir(absPath, { recursive: false });
  } else {
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ absPath, content, 'utf8');
  }
  return { relPath: safeRel, type: entryType };
}

export async function renameEntry(
  fromRelPath: string,
  toRelPath: string
): Promise<{ from: string; to: string }> {
  const from = resolveRootEntryPath(fromRelPath);
  const to = resolveRootEntryPath(toRelPath);
  if (!from.relPath || !to.relPath) {
    throw new Error('INVALID_RENAME_PATHS');
  }
  if (!fssync.existsSync(/*turbopackIgnore: true*/ from.absPath)) {
    throw new Error('SOURCE_NOT_FOUND');
  }
  if (fssync.existsSync(/*turbopackIgnore: true*/ to.absPath)) {
    throw new Error('TARGET_ALREADY_EXISTS');
  }
  await fs.mkdir(path.dirname(to.absPath), { recursive: true });
  await fs.rename(from.absPath, to.absPath);
  return { from: from.relPath, to: to.relPath };
}

export async function deleteEntry(
  relPath: string
): Promise<{ deleted: string }> {
  const { rootDir, absPath, relPath: safeRel } = resolveRootEntryPath(relPath);
  if (!safeRel || absPath === rootDir) {
    throw new Error('CANNOT_DELETE_EXPLORER_ROOT');
  }
  await fs.rm(absPath, { recursive: true, force: false });
  return { deleted: safeRel };
}

type Listener = (ev: WatchEventPayload) => void;

interface RootWatchHub {
  watcher: FSWatcher;
  listeners: Set<Listener>;
  timer?: ReturnType<typeof setTimeout>;
  pending?: WatchEventPayload;
}

const globalForWatch = globalThis as typeof globalThis & {
  __rootExplorerWatchHub?: RootWatchHub | null;
};

function getOrCreateRootHub(): RootWatchHub {
  if (globalForWatch.__rootExplorerWatchHub) {
    return globalForWatch.__rootExplorerWatchHub;
  }

  const rootDir = EXPLORER_ROOT;
  const listeners = new Set<Listener>();
  const watcher = chokidar.watch(rootDir, {
    ignoreInitial: true,
    persistent: true,
    depth: 5,
    awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 50 },
    ignored: (p: string) => {
      const parts = p.split(path.sep);
      return parts.some((seg) => DEFAULT_HIDDEN_NAMES.has(seg));
    },
  });

  const emitDebounced = (
    type: WatchEventPayload['type'],
    absTarget: string
  ) => {
    const rel = path.relative(rootDir, absTarget).replaceAll('\\', '/');
    if (!rel || rel.startsWith('..')) return;
    const parentRel = rel.includes('/')
      ? rel.slice(0, rel.lastIndexOf('/'))
      : '';

    const currentHub = globalForWatch.__rootExplorerWatchHub;
    if (!currentHub) return;

    currentHub.pending = {
      type,
      relPath: rel,
      parentRelPath: parentRel,
      ts: Date.now(),
    };

    if (currentHub.timer) clearTimeout(currentHub.timer);
    currentHub.timer = setTimeout(() => {
      const hubNow = globalForWatch.__rootExplorerWatchHub;
      const payload = hubNow?.pending;
      if (hubNow) hubNow.pending = undefined;
      if (!payload || !hubNow) return;
      for (const fn of hubNow.listeners) {
        fn(payload);
      }
    }, 150);
  };

  watcher
    .on('add', (p) => emitDebounced('add', p))
    .on('addDir', (p) => emitDebounced('addDir', p))
    .on('change', (p) => emitDebounced('change', p))
    .on('unlink', (p) => emitDebounced('unlink', p))
    .on('unlinkDir', (p) => emitDebounced('unlinkDir', p));

  const created: RootWatchHub = { watcher, listeners };
  globalForWatch.__rootExplorerWatchHub = created;
  return created;
}

export function subscribeRootWatch(listener: Listener): () => void {
  const hub = getOrCreateRootHub();
  hub.listeners.add(listener);

  return () => {
    const current = globalForWatch.__rootExplorerWatchHub;
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      if (current.timer) clearTimeout(current.timer);
      void current.watcher.close();
      globalForWatch.__rootExplorerWatchHub = null;
    }
  };
}
