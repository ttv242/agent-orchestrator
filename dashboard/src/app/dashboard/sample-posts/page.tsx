"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Hash,
  Image as ImageIcon,
  Inbox,
  Pencil,
  Plus,
  RefreshCw,
  Replace,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type { RetryPostDraft } from "@/components/notification-bell";
import { PostSaveProgressBar, upsertPostSaveJob } from "@/components/post-save-progress-bar";
import { BorderBeam } from "@/components/magicui/border-beam";
import { MagicCard } from "@/components/magicui/magic-card";
import { BlurFade } from "@/components/ui/blur-fade";
import { NumberTicker } from "@/components/ui/number-ticker";

export interface SamplePostItem {
  id: string;
  folderName: string;
  title: string;
  platform: string;
  status: string;
  mediaType: "Images" | "Video" | "None";
  mediaCount: number;
  content: string;
  hashtags: string[];
  files: string[];
  fileUrls: string[];
  createdAt?: string;
  updatedAt?: string;
}

interface RawTermuxPost {
  id?: string;
  title?: string;
  content?: string;
  hashtags?: string[] | string;
  platform?: string;
  status?: string;
  files?: string[];
  fileUrls?: string[];
  createdAt?: string;
  updatedAt?: string;
}

interface ReplacementEntry {
  oldFilename: string;
  file: File;
  previewUrl: string;
}

interface SavePostPayload {
  jobId: string;
  isEdit: boolean;
  targetId: string | null;
  title: string;
  platform: string;
  status: string;
  content: string;
  hashtagsRaw: string;
  parsedTags: string[];
  files: File[];
  replacements: Record<string, File>;
  toastId: string | number;
}

type ModalMode = "none" | "create" | "edit" | "detail" | "delete";

const SAMPLE_POSTS_QUERY_KEY = ["dashboard", "sample-posts"] as const;

function isVideoFile(name: string, mime?: string): boolean {
  return Boolean(mime?.startsWith("video/")) || /\.(mp4|mov|mkv|webm|avi)$/i.test(name);
}

function isImageFile(name: string, mime?: string): boolean {
  return Boolean(mime?.startsWith("image/")) || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(name);
}

function normalizePost(raw: RawTermuxPost): SamplePostItem {
  const id = String(raw.id || "");
  const files = Array.isArray(raw.files) ? raw.files : [];
  const hasVideo = files.some((f) => isVideoFile(f));
  const mediaType: SamplePostItem["mediaType"] =
    files.length === 0 ? "None" : hasVideo ? "Video" : "Images";

  const hashtags = Array.isArray(raw.hashtags)
    ? raw.hashtags.map((t) => (String(t).startsWith("#") ? String(t) : `#${t}`))
    : typeof raw.hashtags === "string"
      ? raw.hashtags
          .split(/[\s,]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith("#") ? t : `#${t}`))
      : [];

  const platRaw = (raw.platform || "General").trim();
  const platform =
    platRaw.toLowerCase() === "facebook"
      ? "Facebook"
      : platRaw.toLowerCase() === "tiktok"
        ? "TikTok"
        : platRaw.toLowerCase() === "instagram"
          ? "Instagram"
          : platRaw || "General";

  return {
    id,
    folderName: id,
    title: raw.title || id,
    platform,
    status: raw.status || "draft",
    mediaType,
    mediaCount: files.length,
    content: raw.content || "",
    hashtags,
    files,
    fileUrls: Array.isArray(raw.fileUrls) ? raw.fileUrls : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function parseHashtagsInput(input: string): string[] {
  return input
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function sendWithProgress(
  url: string,
  method: "POST" | "PATCH",
  body: FormData | string,
  headers: Record<string, string>,
  onProgress: (pct: number, phase: "upload" | "server") => void,
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }

    let currentPct = 1;
    let uploadDone = false;
    const serverCeiling = body instanceof FormData ? 75 : 35;

    const pushPct = (next: number, phase: "upload" | "server") => {
      const clamped = Math.max(1, Math.min(99, Math.round(next)));
      if (clamped >= currentPct) {
        currentPct = clamped;
        onProgress(currentPct, phase);
      }
    };

    pushPct(1, "upload");

    const tickTimer = window.setInterval(() => {
      if (!uploadDone && currentPct < serverCeiling - 2) {
        pushPct(currentPct + 1, "upload");
      } else if (uploadDone && currentPct < 96) {
        pushPct(currentPct + 1, "server");
      }
    }, 140);

    const cleanup = () => window.clearInterval(tickTimer);

    if (xhr.upload) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const ratio = ev.loaded / ev.total;
          const mapped = Math.max(1, Math.min(serverCeiling, Math.round(ratio * serverCeiling)));
          pushPct(mapped, "upload");
          if (ratio >= 1) {
            uploadDone = true;
          }
        }
      };
      xhr.upload.onload = () => {
        uploadDone = true;
        pushPct(Math.max(currentPct, serverCeiling), "server");
      };
    } else {
      uploadDone = true;
    }

    xhr.onload = () => {
      cleanup();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = xhr.responseText ? (JSON.parse(xhr.responseText) as Record<string, unknown>) : {};
      } catch {
        parsed = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, json: parsed });
    };

    xhr.timeout = 300000;

    xhr.ontimeout = () => {
      cleanup();
      reject(new Error("Request timed out while saving post"));
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error("Network error while saving post"));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new Error("Request aborted"));
    };

    xhr.send(body);
  });
}

async function fetchSamplePosts(): Promise<SamplePostItem[]> {
  const res = await fetch("/api/dashboard/social-posts", { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
  }
  const listRaw: RawTermuxPost[] = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json)
      ? json
      : [];
  return listRaw.map(normalizePost).filter((p) => Boolean(p.id));
}

function isVideoFilename(filename: string): boolean {
  return /\.(mp4|mov|webm|m4v|avi|mkv)(\?|#|$)/i.test(filename || "");
}

function renderCardThumbnails(postId: string, files: string[] | undefined | null) {
  const list = Array.isArray(files)
    ? files.filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    : [];
  if (list.length === 0) return null;

  const visible = list.slice(0, 4);
  const remaining = list.length - visible.length;

  return (
    <div className="mt-2.5 grid grid-cols-4 gap-2">
      {visible.map((filename, idx) => {
        const mediaSrc = `/api/dashboard/social-posts/${encodeURIComponent(postId)}/files/${encodeURIComponent(filename)}`;
        const isVid = isVideoFilename(filename);
        const showMore = idx === visible.length - 1 && remaining > 0;

        return (
          <div
            key={`${postId}-${filename}-${idx}`}
            className="relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-zinc-950/80"
          >
            {isVid ? (
              <video
                src={mediaSrc}
                muted
                playsInline
                preload="none"
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                src={mediaSrc}
                alt={filename}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            )}
            {isVid && (
              <span className="pointer-events-none absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-cyan-200">
                MP4
              </span>
            )}
            {showMore && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 font-mono text-xs font-semibold text-white">
                +{remaining}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function SamplePostsPage() {
  const { locale } = useI18n();
  const isVi = locale === "vi";
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetFileRef = useRef<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingFileKey, setDeletingFileKey] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState<boolean>(false);

  const [query, setQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<ModalMode>("none");
  const [modalTargetId, setModalTargetId] = useState<string | null>(null);

  const [formTitle, setFormTitle] = useState("");
  const [formPlatform, setFormPlatform] = useState("Facebook");
  const [formStatus, setFormStatus] = useState("draft");
  const [formContent, setFormContent] = useState("");
  const [formHashtags, setFormHashtags] = useState("");

  const [selectedExistingFiles, setSelectedExistingFiles] = useState<string[]>([]);
  const [replacements, setReplacements] = useState<Record<string, ReplacementEntry>>({});
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const { data: posts = [], isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: SAMPLE_POSTS_QUERY_KEY,
    queryFn: fetchSamplePosts,
  });

  const errorMsg = queryError instanceof Error ? queryError.message : null;

  const newFilePreviews = useMemo(
    () => selectedFiles.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [selectedFiles],
  );

  useEffect(() => {
    return () => {
      for (const item of newFilePreviews) URL.revokeObjectURL(item.url);
    };
  }, [newFilePreviews]);

  useEffect(() => {
    return () => {
      for (const entry of Object.values(replacements)) URL.revokeObjectURL(entry.previewUrl);
    };
  }, [replacements]);

  const clearMediaDraftStates = useCallback(() => {
    setSelectedFiles([]);
    setSelectedExistingFiles([]);
    setReplacements((prev) => {
      for (const entry of Object.values(prev)) URL.revokeObjectURL(entry.previewUrl);
      return {};
    });
    replaceTargetFileRef.current = null;
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (replaceInputRef.current) replaceInputRef.current.value = "";
  }, []);

  const loadPosts = useCallback(
    async (preferredId?: string) => {
      const result = await refetch();
      const nextList = result.data ?? [];
      if (preferredId) setSelectedId(preferredId);
      else if (nextList.length > 0) {
        setSelectedId((prev) =>
          prev && nextList.some((item) => item.id === prev) ? prev : nextList[0].id,
        );
      } else setSelectedId(null);
    },
    [refetch],
  );

  useEffect(() => {
    if (posts.length > 0) {
      setSelectedId((prev) =>
        prev && posts.some((item) => item.id === prev) ? prev : posts[0].id,
      );
    }
  }, [posts]);

  const closeModal = useCallback(() => {
    setModalMode("none");
    setModalTargetId(null);
    clearMediaDraftStates();
  }, [clearMediaDraftStates]);

  useEffect(() => {
    if (modalMode === "none") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalMode, closeModal]);

  const reopenDraftFromBell = useCallback(
    (draft: RetryPostDraft) => {
      setModalTargetId(draft.mode === "edit" ? (draft.targetId ?? null) : null);
      setFormTitle(draft.title || "");
      setFormPlatform(draft.platform || "Facebook");
      setFormStatus(draft.status || "draft");
      setFormContent(draft.content || "");
      setFormHashtags(draft.hashtags || "");
      clearMediaDraftStates();
      setModalMode(draft.mode === "edit" ? "edit" : "create");
    },
    [clearMediaDraftStates],
  );

  useEffect(() => {
    const onReopenDraft = (ev: Event) => {
      const ce = ev as CustomEvent<RetryPostDraft>;
      if (ce.detail) reopenDraftFromBell(ce.detail);
    };
    window.addEventListener("sample-posts:reopen-draft", onReopenDraft);
    return () => window.removeEventListener("sample-posts:reopen-draft", onReopenDraft);
  }, [reopenDraftFromBell]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (platformFilter !== "ALL" && post.platform.toLowerCase() !== platformFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q) ||
        post.folderName.toLowerCase().includes(q) ||
        post.hashtags.some((tag) => tag.toLowerCase().includes(q)) ||
        post.files.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [posts, query, platformFilter]);

  const totalMediaCount = useMemo(
    () => posts.reduce((acc, item) => acc + item.mediaCount, 0),
    [posts],
  );

  const modalPost = useMemo(() => {
    if (!modalTargetId) return null;
    return posts.find((p) => p.id === modalTargetId) ?? null;
  }, [posts, modalTargetId]);

  const openCreateModal = () => {
    setModalTargetId(null);
    setFormTitle("");
    setFormPlatform("Facebook");
    setFormStatus("draft");
    setFormContent("");
    setFormHashtags("");
    clearMediaDraftStates();
    setModalMode("create");
  };

  const openEditModal = (post: SamplePostItem) => {
    setSelectedId(post.id);
    setModalTargetId(post.id);
    setFormTitle(post.title);
    setFormPlatform(post.platform || "Facebook");
    setFormStatus(post.status || "draft");
    setFormContent(post.content);
    setFormHashtags(post.hashtags.join(" "));
    clearMediaDraftStates();
    setModalMode("edit");
  };

  const openDetailModal = (post: SamplePostItem) => {
    setSelectedId(post.id);
    setModalTargetId(post.id);
    setModalMode("detail");
  };

  const openDeleteModal = (post: SamplePostItem) => {
    setSelectedId(post.id);
    setModalTargetId(post.id);
    setModalMode("delete");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (!list.length) return;
    setSelectedFiles((prev) => [...prev, ...list]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const triggerReplaceFile = (oldFilename: string) => {
    replaceTargetFileRef.current = oldFilename;
    if (replaceInputRef.current) {
      replaceInputRef.current.value = "";
      replaceInputRef.current.click();
    }
  };

  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetName = replaceTargetFileRef.current;
    const picked = e.target.files?.[0];
    replaceTargetFileRef.current = null;
    if (replaceInputRef.current) replaceInputRef.current.value = "";
    if (!targetName || !picked) return;

    const previewUrl = URL.createObjectURL(picked);
    setReplacements((prev) => {
      if (prev[targetName]) URL.revokeObjectURL(prev[targetName].previewUrl);
      return {
        ...prev,
        [targetName]: { oldFilename: targetName, file: picked, previewUrl },
      };
    });
    setSelectedExistingFiles((prev) => prev.filter((name) => name !== targetName));
  };

  const cancelReplacement = (oldFilename: string) => {
    setReplacements((prev) => {
      const next = { ...prev };
      if (next[oldFilename]) {
        URL.revokeObjectURL(next[oldFilename].previewUrl);
        delete next[oldFilename];
      }
      return next;
    });
  };

  const toggleSelectExistingFile = (filename: string) => {
    setSelectedExistingFiles((prev) =>
      prev.includes(filename) ? prev.filter((f) => f !== filename) : [...prev, filename],
    );
  };

  const toggleSelectAllExistingFiles = (files: string[]) => {
    setSelectedExistingFiles((prev) => (prev.length === files.length ? [] : files));
  };

  const removePendingFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const savePostMutation = useMutation({
    mutationFn: async (vars: SavePostPayload) => {
      const replacementEntries = Object.entries(vars.replacements);
      const filesToUpload = [...vars.files, ...replacementEntries.map(([, file]) => file)];
      const displayLabel = vars.title || vars.targetId || (isVi ? "bài viết" : "post");
      const mediaTotal = filesToUpload.length;

      const onStepProgress = (pct: number, phase: "upload" | "server") => {
        const stepText = !vars.isEdit
          ? isVi
            ? phase === "upload"
              ? `Đang tải lên bài viết ${displayLabel} (${pct}%)...`
              : `Đang ghi thư mục & xử lý ${displayLabel} (${pct}%)...`
            : phase === "upload"
              ? `Uploading post ${displayLabel} (${pct}%)...`
              : `Processing post ${displayLabel} on server (${pct}%)...`
          : isVi
            ? phase === "upload"
              ? `Đang tải cập nhật ${displayLabel} (${pct}%)...`
              : `Đang lưu thay đổi ${displayLabel} (${pct}%)...`
            : phase === "upload"
              ? `Uploading update ${displayLabel} (${pct}%)...`
              : `Saving update ${displayLabel} on server (${pct}%)...`;

        toast.loading(stepText, { id: vars.toastId, duration: Infinity });
        upsertPostSaveJob({
          id: vars.jobId,
          mode: vars.isEdit ? "edit" : "create",
          targetId: vars.targetId,
          title: displayLabel,
          platform: vars.platform,
          statusText: stepText,
          progress: pct,
          state: "saving",
          mediaCount: mediaTotal,
          updatedAt: Date.now(),
        });
      };

      const endpoint = !vars.isEdit
        ? "/api/dashboard/social-posts"
        : `/api/dashboard/social-posts/${encodeURIComponent(vars.targetId!)}`;
      const method: "POST" | "PATCH" = !vars.isEdit ? "POST" : "PATCH";

      let resData: { ok: boolean; status: number; json: Record<string, unknown> };
      if (filesToUpload.length > 0) {
        const fd = new FormData();
        fd.append("title", vars.title);
        fd.append("platform", vars.platform);
        fd.append("status", vars.status);
        fd.append("content", vars.content);
        fd.append("hashtags", vars.parsedTags.join(" "));
        for (const file of filesToUpload) fd.append("media", file, file.name);
        resData = await sendWithProgress(endpoint, method, fd, {}, onStepProgress);
      } else {
        const payload = JSON.stringify({
          title: vars.title,
          platform: vars.platform,
          status: vars.status,
          content: vars.content,
          hashtags: vars.parsedTags,
        });
        resData = await sendWithProgress(
          endpoint,
          method,
          payload,
          { "Content-Type": "application/json" },
          onStepProgress,
        );
      }

      if (!resData.ok) {
        const errObj = resData.json as { error?: string; message?: string };
        throw new Error(errObj?.error || errObj?.message || `HTTP ${resData.status}`);
      }

      const dataObj = (resData.json?.data || {}) as { id?: string };
      const resolvedId = !vars.isEdit ? dataObj?.id || vars.title || undefined : vars.targetId!;

      let replacedCount = 0;
      if (vars.isEdit && resolvedId && replacementEntries.length > 0) {
        onStepProgress(98, "server");
        for (const [oldFilename, newFile] of replacementEntries) {
          if (oldFilename === newFile.name) {
            replacedCount += 1;
            continue;
          }
          const delRes = await fetch(
            `/api/dashboard/social-posts/${encodeURIComponent(resolvedId)}/files/${encodeURIComponent(oldFilename)}`,
            { method: "DELETE" },
          );
          if (delRes.ok) replacedCount += 1;
        }
      }

      onStepProgress(100, "server");
      return { resolvedId, uploadedCount: filesToUpload.length, replacedCount };
    },
    onSuccess: async (result, vars) => {
      const labelName = vars.title || result.resolvedId || (isVi ? "bài viết" : "post");
      const mediaNote =
        result.replacedCount > 0
          ? isVi
            ? ` (đã thay thế ${result.replacedCount} tệp)`
            : ` (replaced ${result.replacedCount} file(s))`
          : result.uploadedCount > 0
            ? isVi
              ? ` kèm ${result.uploadedCount} tệp media`
              : ` with ${result.uploadedCount} media file(s)`
            : "";

      const msg = !vars.isEdit
        ? isVi
          ? `Đã tạo bài viết ${labelName}${result.resolvedId && result.resolvedId !== vars.title ? ` (${result.resolvedId})` : ""} thành công${mediaNote} (100%).`
          : `Created post ${labelName} successfully${mediaNote} (100%).`
        : isVi
          ? `Đã cập nhật bài viết ${labelName} thành công${mediaNote} (100%).`
          : `Updated post ${labelName} successfully${mediaNote} (100%).`;

      upsertPostSaveJob({
        id: vars.jobId,
        mode: vars.isEdit ? "edit" : "create",
        targetId: result.resolvedId ?? vars.targetId,
        title: labelName,
        platform: vars.platform,
        statusText: msg,
        progress: 100,
        state: "success",
        mediaCount: result.uploadedCount,
        updatedAt: Date.now(),
      });

      toast.success(msg, { id: vars.toastId, duration: 4000 });
      await queryClient.invalidateQueries({ queryKey: SAMPLE_POSTS_QUERY_KEY });
      if (result.resolvedId) setSelectedId(result.resolvedId);
    },
    onError: (err, vars) => {
      const reason =
        err instanceof Error ? err.message : isVi ? "Lưu bài viết thất bại" : "Failed to save post";
      const postLabel = vars.title || vars.targetId || (isVi ? "bài viết" : "post");
      const failMsg = isVi
        ? `Lưu bài viết ${postLabel} thất bại: ${reason}`
        : `Failed to save post ${postLabel}: ${reason}`;

      upsertPostSaveJob({
        id: vars.jobId,
        mode: vars.isEdit ? "edit" : "create",
        targetId: vars.targetId,
        title: postLabel,
        platform: vars.platform,
        statusText: failMsg,
        progress: 100,
        state: "error",
        mediaCount: vars.files.length + Object.keys(vars.replacements).length,
        updatedAt: Date.now(),
      });

      toast.error(failMsg, { id: vars.toastId, duration: 5000 });
      window.dispatchEvent(
        new CustomEvent("orchestrator:notify", {
          detail: {
            id: `post-fail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: isVi ? `Bài viết "${postLabel}" thất bại` : `Post "${postLabel}" failed`,
            detail: reason,
            level: "warning",
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            read: false,
            retryDraft: {
              mode: vars.isEdit ? "edit" : "create",
              targetId: vars.targetId,
              title: vars.title,
              platform: vars.platform,
              status: vars.status,
              content: vars.content,
              hashtags: vars.hashtagsRaw,
            } satisfies RetryPostDraft,
          },
        }),
      );
    },
  });

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = modalMode === "edit";
    if (isEdit && !modalTargetId) return;

    const parsedTags = parseHashtagsInput(formHashtags);
    const cleanTitle = formTitle.trim();
    const cleanPlatform = formPlatform.trim() || "general";
    const cleanStatus = formStatus.trim() || "draft";
    const filesSnapshot = [...selectedFiles];
    const replacementsSnapshot = Object.fromEntries(
      Object.entries(replacements).map(([k, v]) => [k, v.file]),
    );
    const displayLabel = cleanTitle || modalTargetId || (isVi ? "bài viết" : "post");
    const mediaTotal = filesSnapshot.length + Object.keys(replacementsSnapshot).length;

    const startText = !isEdit
      ? isVi
        ? `Đang tạo bài viết ${displayLabel} (1%)...`
        : `Creating post ${displayLabel} (1%)...`
      : isVi
        ? `Đang cập nhật bài viết ${displayLabel} (1%)...`
        : `Updating post ${displayLabel} (1%)...`;

    const jobId = `post-job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    upsertPostSaveJob({
      id: jobId,
      mode: isEdit ? "edit" : "create",
      targetId: modalTargetId,
      title: displayLabel,
      platform: cleanPlatform,
      statusText: startText,
      progress: 1,
      state: "saving",
      mediaCount: mediaTotal,
      updatedAt: Date.now(),
    });

    const toastId = toast.loading(startText, { duration: Infinity });
    closeModal();

    savePostMutation.mutate({
      jobId,
      isEdit,
      targetId: modalTargetId,
      title: cleanTitle,
      platform: cleanPlatform,
      status: cleanStatus,
      content: formContent,
      hashtagsRaw: formHashtags,
      parsedTags,
      files: filesSnapshot,
      replacements: replacementsSnapshot,
      toastId,
    });
  };

  const handleDeletePost = async (post: SamplePostItem) => {
    if (deletingId) return;
    setDeletingId(post.id);
    const tId = toast.loading(
      isVi ? `Đang xóa thư mục ${post.id} ...` : `Deleting folder ${post.id} ...`,
    );
    try {
      const res = await fetch(`/api/dashboard/social-posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      if (modalTargetId === post.id) closeModal();
      toast.success(isVi ? `Đã xóa thư mục ${post.id} thành công.` : `Deleted folder ${post.id}.`, {
        id: tId,
      });
      await loadPosts();
    } catch (err) {
      toast.error((err as Error).message || (isVi ? "Xóa bài viết thất bại" : "Delete failed"), {
        id: tId,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteExistingFile = async (postId: string, filename: string) => {
    const key = `${postId}/${filename}`;
    if (deletingFileKey) return;
    setDeletingFileKey(key);
    const tId = toast.loading(
      isVi ? `Đang xóa tệp ${filename} ...` : `Deleting file ${filename} ...`,
    );
    try {
      const res = await fetch(
        `/api/dashboard/social-posts/${encodeURIComponent(postId)}/files/${encodeURIComponent(filename)}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      setSelectedExistingFiles((prev) => prev.filter((f) => f !== filename));
      cancelReplacement(filename);
      toast.success(
        isVi ? `Đã xóa tệp ${filename} khỏi ${postId}.` : `Deleted file ${filename} from ${postId}.`,
        { id: tId },
      );
      await loadPosts(postId);
    } catch (err) {
      toast.error(
        (err as Error).message || (isVi ? "Xóa tệp media thất bại" : "Delete media failed"),
        { id: tId },
      );
    } finally {
      setDeletingFileKey(null);
    }
  };

  const handleDeleteSelectedExistingFiles = async (postId: string, filenames: string[]) => {
    if (!filenames.length || bulkDeleting) return;
    setBulkDeleting(true);
    const tId = toast.loading(
      isVi
        ? `Đang xóa ${filenames.length} tệp media ...`
        : `Deleting ${filenames.length} media file(s) ...`,
    );

    let successCount = 0;
    const failedNames: string[] = [];

    for (const filename of filenames) {
      try {
        const res = await fetch(
          `/api/dashboard/social-posts/${encodeURIComponent(postId)}/files/${encodeURIComponent(filename)}`,
          { method: "DELETE" },
        );
        if (!res.ok) failedNames.push(filename);
        else {
          successCount += 1;
          cancelReplacement(filename);
        }
      } catch {
        failedNames.push(filename);
      }
    }

    setSelectedExistingFiles(failedNames);
    setBulkDeleting(false);
    await loadPosts(postId);

    if (failedNames.length === 0) {
      toast.success(
        isVi ? `Đã xóa ${successCount} tệp media thành công.` : `Deleted ${successCount} media file(s).`,
        { id: tId },
      );
    } else {
      toast.error(
        isVi
          ? `Xóa thành công ${successCount} tệp, lỗi ${failedNames.length} tệp (${failedNames.join(", ")})`
          : `Deleted ${successCount}, failed ${failedNames.length} (${failedNames.join(", ")})`,
        { id: tId },
      );
    }
  };

  const handleCopyPost = async (post: SamplePostItem) => {
    const text = `${post.content}\n\n${post.hashtags.join(" ")}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(post.id);
      toast.success(isVi ? "Đã sao chép nội dung bài viết." : "Copied post content.");
      window.setTimeout(() => setCopiedId((prev) => (prev === post.id ? null : prev)), 1500);
    } catch {}
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        <PostSaveProgressBar />

        <BlurFade delay={0.04} inView={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/85 p-4">
            <div className="space-y-1">
              <div className="inline-flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-400">
                <FileText className="h-4 w-4" />
                <span>
                  {isVi
                    ? "Kho bài viết thật (/sdcard/SocialPosts)"
                    : "Live Social Posts (/sdcard/SocialPosts)"}
                </span>
                <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300">
                  <NumberTicker value={posts.length} /> {isVi ? "bài" : "posts"} ·{" "}
                  <NumberTicker value={totalMediaCount} /> media
                </span>
              </div>
              <h1 className="text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
                {isVi
                  ? "Bài viết mẫu (Content, Hashtag & Media)"
                  : "Sample Posts (Content, Hashtags & Media)"}
              </h1>
              <p className="text-xs text-zinc-400">
                {isVi
                  ? "Bấm vào thẻ để mở nhanh Chi tiết/Media dạng modal, tránh cuộn trang dài."
                  : "Click any card to open Details/Media in a modal and avoid long vertical scrolling."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 font-mono text-xs text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isVi ? "Tạo bài mới" : "New Post"}</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => void loadPosts(selectedId ?? undefined)}
                disabled={loading}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 font-mono text-xs text-zinc-300 transition hover:border-zinc-700 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>{isVi ? "Tải lại" : "Refresh"}</span>
              </motion.button>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isVi ? "Tìm nội dung, #tag, folder..." : "Search copy, #tag, folder..."}
                  className="h-8 w-44 rounded-lg border border-zinc-800 bg-zinc-900/90 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/60 focus:outline-none sm:w-52"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-0.5">
                {["ALL", "Facebook", "TikTok", "Instagram"].map((plat) => {
                  const active = platformFilter === plat;
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setPlatformFilter(plat)}
                      className={`relative h-7 rounded-lg px-2.5 font-mono text-xs transition ${
                        active ? "text-cyan-200" : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sample-post-platform-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg border border-cyan-400/50 bg-cyan-500/20"
                        />
                      )}
                      <span className="relative z-10">
                        {plat === "ALL" ? (isVi ? "Tất cả" : "All") : plat}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </BlurFade>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 font-mono text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {loading && posts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 px-6 py-12 text-center font-mono text-xs text-zinc-400">
            {isVi
              ? "Đang tải dữ liệu từ /api/dashboard/social-posts..."
              : "Loading live posts..."}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 px-6 py-14 text-center">
            <Inbox className="mb-2.5 h-7 w-7 text-zinc-500" />
            <div className="text-sm font-medium text-zinc-200">
              {isVi ? "Chưa có bài viết nào trong kho" : "No posts found"}
            </div>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              {isVi
                ? "Bấm “Tạo bài mới” để tạo thư mục HH-mm-ss_DD-MM-YYYY và tải ảnh/video gốc 100%."
                : "Click “New Post” to create an HH-mm-ss_DD-MM-YYYY folder and upload 100% raw media."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPosts.map((post, idx) => {
              const isSelected = selectedId === post.id;
              return (
                <BlurFade key={post.id} delay={Math.min(idx * 0.03, 0.24)} inView={false}>
                  <MagicCard
                    className={`relative overflow-hidden rounded-2xl border transition ${
                      isSelected
                        ? "border-cyan-400/50 bg-zinc-950/90"
                        : "border-zinc-800/80 bg-zinc-950/75 hover:border-zinc-700"
                    }`}
                  >
                    {isSelected && <BorderBeam duration={7} />}

                    <div className="relative z-10 flex h-full flex-col justify-between gap-3 p-4">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => openDetailModal(post)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openDetailModal(post);
                          }
                        }}
                        className="cursor-pointer space-y-2 text-left"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
                          <span className="truncate">{post.folderName}</span>
                          <span className="shrink-0 rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-[10px] text-cyan-300">
                            {post.platform} · {post.status}
                          </span>
                        </div>

                        <div className="line-clamp-1 text-sm font-semibold text-zinc-100">
                          {post.title}
                        </div>

                        <p className="line-clamp-2 font-sans text-[12.5px] leading-relaxed text-zinc-400">
                          {post.content || (isVi ? "(Chưa có nội dung)" : "(No content)")}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                            {post.mediaType === "Video" ? (
                              <Video className="h-3.5 w-3.5" />
                            ) : (
                              <ImageIcon className="h-3.5 w-3.5" />
                            )}
                            {post.mediaCount} {post.mediaType.toLowerCase()}
                          </span>
                          <span className="truncate font-mono text-zinc-500">
                            {post.hashtags.slice(0, 3).join(" ")}
                          </span>
                        </div>
                      </div>

                        {renderCardThumbnails(post.id, post.files)}

                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-800/80 pt-2.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetailModal(post)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2 font-mono text-[11px] text-cyan-200 transition hover:bg-cyan-500/20"
                          >
                            <Eye className="h-3 w-3" />
                            <span>{isVi ? "Xem / Media" : "View / Media"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(post)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>{isVi ? "Sửa" : "Edit"}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyPost(post)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 font-mono text-[11px] text-zinc-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                          >
                            {copiedId === post.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span>{isVi ? "Đã chép" : "Copied"}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(post)}
                            aria-label={isVi ? "Xóa bài viết" : "Delete post"}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-300 transition hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </MagicCard>
                </BlurFade>
              );
            })}
          </div>
        )}

        <AnimatePresence>
          {modalMode !== "none" && (
            <motion.div
              key="sample-posts-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeModal}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
            >
              <motion.div
                key={`sample-posts-modal-${modalMode}`}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ type: "spring", stiffness: 380, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                className="mx-auto max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl"
              >
                <MagicCard className="relative w-full overflow-hidden rounded-2xl border border-cyan-400/30 bg-zinc-950/95 shadow-2xl">
                  <BorderBeam duration={8} />

                  <div className="relative z-10 w-full p-4 sm:p-5">
                    {(modalMode === "create" || modalMode === "edit") && (
                      <form onSubmit={handleSaveForm} className="w-full space-y-3.5">
                        <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
                          <div className="font-mono text-xs uppercase tracking-wider text-cyan-300">
                            {modalMode === "create"
                              ? isVi
                                ? "Tạo bài viết mới (tự sinh folder HH-mm-ss_DD-MM-YYYY)"
                                : "Create New Post (auto HH-mm-ss_DD-MM-YYYY folder)"
                              : isVi
                                ? `Chỉnh sửa bài viết: ${modalPost?.id || modalTargetId || ""}`
                                : `Edit Post: ${modalPost?.id || modalTargetId || ""}`}
                          </div>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            type="button"
                            onClick={closeModal}
                            className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                          >
                            <X className="h-4 w-4" />
                          </motion.button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <label className="font-mono text-[11px] text-zinc-400">
                              {isVi ? "Tiêu đề" : "Title"}
                            </label>
                            <input
                              type="text"
                              value={formTitle}
                              onChange={(e) => setFormTitle(e.target.value)}
                              placeholder={isVi ? "Tiêu đề bài post..." : "Post title..."}
                              className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="font-mono text-[11px] text-zinc-400">
                              {isVi ? "Nền tảng" : "Platform"}
                            </label>
                            <select
                              value={formPlatform}
                              onChange={(e) => setFormPlatform(e.target.value)}
                              className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                            >
                              <option value="Facebook">Facebook</option>
                              <option value="TikTok">TikTok</option>
                              <option value="Instagram">Instagram</option>
                              <option value="general">General</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="font-mono text-[11px] text-zinc-400">
                              {isVi ? "Trạng thái" : "Status"}
                            </label>
                            <select
                              value={formStatus}
                              onChange={(e) => setFormStatus(e.target.value)}
                              className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                            >
                              <option value="draft">draft</option>
                              <option value="ready">ready</option>
                              <option value="published">published</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="font-mono text-[11px] text-zinc-400">
                            {isVi ? "Nội dung bài viết" : "Content"}
                          </label>
                          <textarea
                            rows={4}
                            value={formContent}
                            onChange={(e) => setFormContent(e.target.value)}
                            placeholder={isVi ? "Nhập nội dung bài post..." : "Write post content..."}
                            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 p-3 text-xs leading-relaxed text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-mono text-[11px] text-zinc-400">
                            Hashtags (
                            {isVi ? "cách nhau bởi dấu cách hoặc dấu phẩy" : "space or comma separated"})
                          </label>
                          <input
                            type="text"
                            value={formHashtags}
                            onChange={(e) => setFormHashtags(e.target.value)}
                            placeholder="#social #termux #campaign"
                            className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 font-mono text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                          />
                        </div>

                        {modalMode === "edit" && modalPost && (
                          <div className="space-y-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-mono text-[11px] text-cyan-300">
                                {isVi
                                  ? `Media hiện tại trong bài (${modalPost.files.length})`
                                  : `Current Post Media (${modalPost.files.length})`}
                              </div>

                              {modalPost.files.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => toggleSelectAllExistingFiles(modalPost.files)}
                                    className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-200"
                                  >
                                    {selectedExistingFiles.length === modalPost.files.length
                                      ? isVi
                                        ? "Bỏ chọn hết"
                                        : "Unselect all"
                                      : isVi
                                        ? "Chọn tất cả"
                                        : "Select all"}
                                  </button>

                                  {selectedExistingFiles.length > 0 && (
                                    <button
                                      type="button"
                                      disabled={bulkDeleting}
                                      onClick={() =>
                                        void handleDeleteSelectedExistingFiles(
                                          modalPost.id,
                                          selectedExistingFiles,
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 font-mono text-[10px] text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      <span>
                                        {isVi
                                          ? `Xóa đã chọn (${selectedExistingFiles.length})`
                                          : `Delete selected (${selectedExistingFiles.length})`}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {modalPost.files.length === 0 ? (
                              <p className="font-mono text-[11px] text-zinc-500">
                                {isVi
                                  ? "Bài viết này chưa có ảnh hoặc video nào."
                                  : "No existing image or video in this post."}
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {modalPost.files.map((file) => {
                                  const fileKey = `${modalPost.id}/${file}`;
                                  const streamUrl = `/api/dashboard/social-posts/${encodeURIComponent(modalPost.id)}/files/${encodeURIComponent(file)}`;
                                  const repl = replacements[file];
                                  const previewSrc = repl ? repl.previewUrl : streamUrl;
                                  const isVid = repl
                                    ? isVideoFile(repl.file.name, repl.file.type)
                                    : isVideoFile(file);
                                  const isImg = repl
                                    ? isImageFile(repl.file.name, repl.file.type)
                                    : isImageFile(file);
                                  const checked = selectedExistingFiles.includes(file);

                                  return (
                                    <div
                                      key={file}
                                      className={`overflow-hidden rounded-xl border transition ${
                                        repl
                                          ? "border-amber-400/50 bg-zinc-950/90"
                                          : checked
                                            ? "border-rose-500/50 bg-zinc-950/90"
                                            : "border-zinc-800 bg-zinc-950/80"
                                      }`}
                                    >
                                      <div className="relative">
                                        {isVid ? (
                                          <video
                                            src={previewSrc}
                                            controls
                                            preload="none"
                                            className="aspect-video w-full bg-black object-contain"
                                          />
                                        ) : isImg ? (
                                          <img
                                            src={previewSrc}
                                            alt={file}
                                            loading="lazy"
                                            className="aspect-video w-full bg-zinc-950 object-cover"
                                          />
                                        ) : (
                                          <div className="flex aspect-video w-full items-center justify-center bg-zinc-950 font-mono text-xs text-zinc-400">
                                            {repl ? repl.file.name : file}
                                          </div>
                                        )}

                                        <label className="absolute left-2 top-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-700/90 bg-zinc-950/85 px-2 py-1 font-mono text-[10px] text-zinc-200 backdrop-blur-xs">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleSelectExistingFile(file)}
                                            className="h-3 w-3 accent-rose-500"
                                          />
                                          <span>{isVi ? "Chọn" : "Select"}</span>
                                        </label>

                                        {repl && (
                                          <span className="absolute right-2 top-2 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                                            {isVi ? "Sẽ thay thế" : "Will replace"}
                                          </span>
                                        )}
                                      </div>

                                      <div className="space-y-1.5 p-2.5">
                                        <div className="truncate font-mono text-[11px] text-zinc-200">
                                          {repl ? `${file} → ${repl.file.name}` : file}
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => triggerReplaceFile(file)}
                                              className="inline-flex h-6 items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2 font-mono text-[10px] text-cyan-200 hover:bg-cyan-500/20"
                                            >
                                              <Replace className="h-3 w-3" />
                                              <span>{isVi ? "Thay thế" : "Replace"}</span>
                                            </button>

                                            {repl && (
                                              <button
                                                type="button"
                                                onClick={() => cancelReplacement(file)}
                                                className="inline-flex h-6 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-200"
                                              >
                                                <span>{isVi ? "Hủy đổi" : "Undo"}</span>
                                              </button>
                                            )}
                                          </div>

                                          <button
                                            type="button"
                                            disabled={deletingFileKey === fileKey}
                                            onClick={() =>
                                              void handleDeleteExistingFile(modalPost.id, file)
                                            }
                                            className="inline-flex h-6 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                            <span>{isVi ? "Xóa" : "Delete"}</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <input
                              ref={replaceInputRef}
                              type="file"
                              accept="image/*,video/*"
                              onChange={handleReplaceFileChange}
                              className="hidden"
                            />
                          </div>
                        )}

                        <div className="space-y-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-mono text-[11px] text-zinc-300">
                              {isVi
                                ? "Thêm ảnh / video mới (giữ nguyên chất lượng 100%)"
                                : "Add new images / videos (100% original quality)"}
                            </div>
                            <input
                              ref={fileInputRef}
                              type="file"
                              multiple
                              accept="image/*,video/*"
                              onChange={handleFileChange}
                              className="hidden"
                            />
                            <motion.button
                              whileTap={{ scale: 0.96 }}
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 font-mono text-xs text-cyan-200 transition hover:bg-cyan-500/20"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>{isVi ? "Chọn ảnh / video" : "Choose images / videos"}</span>
                            </motion.button>
                          </div>

                          {newFilePreviews.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                              {newFilePreviews.map(({ file, url }, idx) => {
                                const isVid = isVideoFile(file.name, file.type);
                                const isImg = isImageFile(file.name, file.type);
                                return (
                                  <div
                                    key={`${file.name}-${file.size}-${idx}`}
                                    className="overflow-hidden rounded-xl border border-emerald-500/35 bg-zinc-950"
                                  >
                                    {isVid ? (
                                      <video
                                        src={url}
                                        controls
                                        preload="none"
                                        className="aspect-video w-full bg-black object-contain"
                                      />
                                    ) : isImg ? (
                                      <img
                                        src={url}
                                        alt={file.name}
                                        className="aspect-video w-full bg-zinc-950 object-cover"
                                      />
                                    ) : (
                                      <div className="flex aspect-video w-full items-center justify-center bg-zinc-950 font-mono text-xs text-zinc-400">
                                        {file.name}
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200">
                                      <span className="truncate">{file.name}</span>
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        <span className="text-[10px] text-zinc-500">
                                          {formatBytes(file.size)}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => removePendingFile(idx)}
                                          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-300"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="font-mono text-[11px] text-zinc-500">
                              {isVi
                                ? "Chưa chọn tệp mới. Có thể chọn nhiều ảnh hoặc video gốc."
                                : "No new files selected. You can attach multiple images or videos."}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-zinc-800/80 pt-3">
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={closeModal}
                            className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-xs text-zinc-400 hover:text-zinc-200"
                          >
                            {isVi ? "Hủy" : "Cancel"}
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            type="submit"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3.5 font-mono text-xs text-emerald-200 transition hover:bg-emerald-500/25"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>{isVi ? "Lưu bài viết" : "Save Post"}</span>
                          </motion.button>
                        </div>
                      </form>
                    )}

                    {modalMode === "detail" && modalPost && (
                      <div className="w-full space-y-4">
                        <div className="space-y-2 border-b border-zinc-800/80 pb-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                              {modalPost.folderName} · {modalPost.platform} · {modalPost.status}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <motion.button
                                whileTap={{ scale: 0.96 }}
                                type="button"
                                onClick={() => openEditModal(modalPost)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 font-mono text-[11px] text-zinc-200 transition hover:border-cyan-400/60"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>{isVi ? "Sửa" : "Edit"}</span>
                              </motion.button>
                              <motion.button
                                whileTap={{ scale: 0.96 }}
                                type="button"
                                onClick={() => void handleCopyPost(modalPost)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2.5 font-mono text-[11px] text-cyan-200 transition hover:bg-cyan-500/20"
                              >
                                {copiedId === modalPost.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-400" />
                                    <span>{isVi ? "Đã chép" : "Copied"}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </motion.button>
                              <motion.button
                                whileTap={{ scale: 0.94 }}
                                type="button"
                                onClick={closeModal}
                                aria-label={isVi ? "Đóng modal" : "Close modal"}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                              >
                                <X className="h-3.5 w-3.5" />
                              </motion.button>
                            </div>
                          </div>

                          <h2 className="w-full font-sans text-[15px] font-semibold leading-snug text-zinc-100 sm:text-base">
                            {modalPost.title &&
                            modalPost.content &&
                            modalPost.title.trim() === modalPost.content.trim()
                              ? isVi
                                ? `Thư mục ${modalPost.folderName}`
                                : `Folder ${modalPost.folderName}`
                              : modalPost.title}
                          </h2>
                        </div>

                        <div className="space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                            <span>{isVi ? "Nội dung bài viết" : "Post Content"}</span>
                          </div>
                          <div className="max-h-52 overflow-y-auto rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-zinc-100 sm:text-sm">
                            {modalPost.content || (isVi ? "(Trống)" : "(Empty)")}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                            <Hash className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Hashtags</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {modalPost.hashtags.length > 0 ? (
                              modalPost.hashtags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300"
                                >
                                  {tag}
                                </span>
                              ))
                            ) : (
                              <span className="font-mono text-xs text-zinc-500">-</span>
                            )}
                          </div>
                        </div>

                        {modalPost.files.length > 0 && (
                          <div className="space-y-2">
                            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                              {isVi ? "Media trong thư mục" : "Folder Media"} ({modalPost.files.length})
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {modalPost.files.map((file) => {
                                const fileKey = `${modalPost.id}/${file}`;
                                const isVid = isVideoFile(file);
                                const isImg = isImageFile(file);
                                const streamUrl = `/api/dashboard/social-posts/${encodeURIComponent(modalPost.id)}/files/${encodeURIComponent(file)}`;

                                return (
                                  <div
                                    key={file}
                                    className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70"
                                  >
                                    {isVid ? (
                                      <video
                                        src={streamUrl}
                                        controls
                                        preload="none"
                                        className="aspect-video w-full bg-black object-contain"
                                      />
                                    ) : isImg ? (
                                      <img
                                        src={streamUrl}
                                        alt={file}
                                        loading="lazy"
                                        className="aspect-video w-full bg-zinc-950 object-cover"
                                      />
                                    ) : (
                                      <div className="flex aspect-video w-full items-center justify-center bg-zinc-950 font-mono text-xs text-zinc-400">
                                        {file}
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
                                      <span className="truncate">{file}</span>
                                      <div className="flex shrink-0 items-center gap-1">
                                        <a
                                          href={`${streamUrl}?download=1`}
                                          download={file}
                                          className="inline-flex items-center gap-1 rounded border border-zinc-700/80 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-cyan-300 hover:border-cyan-400/60"
                                        >
                                          <Download className="h-3 w-3" />
                                          <span>{isVi ? "Tải gốc" : "Raw"}</span>
                                        </a>
                                        <button
                                          type="button"
                                          disabled={deletingFileKey === fileKey}
                                          onClick={() =>
                                            void handleDeleteExistingFile(modalPost.id, file)
                                          }
                                          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-300 disabled:opacity-50"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {modalMode === "delete" && modalPost && (
                      <div className="w-full space-y-4">
                        <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
                          <div className="font-mono text-xs uppercase tracking-wider text-rose-300">
                            {isVi ? "Xác nhận xóa thư mục bài viết" : "Confirm Delete Post Folder"}
                          </div>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            type="button"
                            onClick={closeModal}
                            className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                          >
                            <X className="h-4 w-4" />
                          </motion.button>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {isVi
                            ? `Bạn có chắc muốn xóa bài viết và thư mục ${modalPost.folderName} (${modalPost.mediaCount} tệp media)?`
                            : `Delete post and folder ${modalPost.folderName} (${modalPost.mediaCount} media file(s))?`}
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={closeModal}
                            className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-xs text-zinc-400 hover:text-zinc-200"
                          >
                            {isVi ? "Hủy" : "Cancel"}
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            disabled={deletingId === modalPost.id}
                            onClick={() => void handleDeletePost(modalPost)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3.5 font-mono text-xs text-rose-200 transition hover:bg-rose-500/30 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                              {deletingId === modalPost.id
                                ? isVi
                                  ? "Đang xóa..."
                                  : "Deleting..."
                                : isVi
                                  ? "Xóa ngay"
                                  : "Delete"}
                            </span>
                          </motion.button>
                        </div>
                      </div>
                    )}
                  </div>
                </MagicCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
