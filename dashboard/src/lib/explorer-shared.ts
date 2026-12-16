import { isSuperAdminValue } from "./role-utils";

export interface ExplorerEntry {
  name: string;
  relPath: string;
  type: "directory" | "file";
  size: number;
  mtime: string;
  ext: string;
}

export interface WatchEventPayload {
  type: "add" | "addDir" | "change" | "unlink" | "unlinkDir" | "ready";
  relPath: string;
  parentRelPath: string;
  ts: number;
}

export function isSuperAdminRole(role?: string | null, _email?: string | null): boolean {
  return isSuperAdminValue(role);
}
