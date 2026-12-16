"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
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

type ModalMode = "none" | "create" | "edit" | "detail" | "delete";

function normalizePost(raw: RawTermuxPost): SamplePostItem {
  const id = String(raw.id || "");
  const files = Array.isArray(raw.files) ? raw.files : [];
  const hasVideo = files.some((f) => /\.(mp4|mov|mkv|webm)$/i.test(f));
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

export default function SamplePostsPage() {
  const { locale } = useI18n();
  const isVi = locale === "vi";

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [posts, setPosts] = useState<SamplePostItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingFileKey, setDeletingFileKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal Toggle tập trung để tránh cuộn dài
  const [modalMode, setModalMode] = useState<ModalMode>("none");
  const [modalTargetId, setModalTargetId] = useState<string | null>(null);

  const [formTitle, setFormTitle] = useState("");
  const [formPlatform, setFormPlatform] = useState("Facebook");
  const [formStatus, setFormStatus] = useState("draft");
  const [formContent, setFormContent] = useState("");
  const [formHashtags, setFormHashtags] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const loadPosts = useCallback(async (preferredId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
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
      const normalized = listRaw.map(normalizePost).filter((p) => Boolean(p.id));
      setPosts(normalized);

      if (preferredId) {
        setSelectedId(preferredId);
      } else if (normalized.length > 0) {
        setSelectedId((prev) =>
          prev && normalized.some((item) => item.id === prev) ? prev : normalized[0].id,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setErrorMsg((err as Error).message || "Không tải được danh sách bài post");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const closeModal = useCallback(() => {
    setModalMode("none");
    setModalTargetId(null);
    setSelectedFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  useEffect(() => {
    if (modalMode === "none") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalMode, closeModal]);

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

  const resetFileInput = () => {
    setSelectedFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const openCreateModal = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setModalTargetId(null);
    setFormTitle("");
    setFormPlatform("Facebook");
    setFormStatus("draft");
    setFormContent("");
    setFormHashtags("");
    resetFileInput();
    setModalMode("create");
  };

  const openEditModal = (post: SamplePostItem) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setSelectedId(post.id);
    setModalTargetId(post.id);
    setFormTitle(post.title);
    setFormPlatform(post.platform || "Facebook");
    setFormStatus(post.status || "draft");
    setFormContent(post.content);
    setFormHashtags(post.hashtags.join(" "));
    resetFileInput();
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
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removePendingFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const isEdit = modalMode === "edit";
    if (isEdit && !modalTargetId) return;

    setSubmitting(true);
    setErrorMsg(null);
    setNoticeMsg(null);

    const parsedTags = parseHashtagsInput(formHashtags);
    const cleanTitle = formTitle.trim();
    const cleanPlatform = formPlatform.trim() || "general";
    const cleanStatus = formStatus.trim() || "draft";

    try {
      let res: Response;
      if (selectedFiles.length > 0) {
        const fd = new FormData();
        fd.append("title", cleanTitle);
        fd.append("platform", cleanPlatform);
        fd.append("status", cleanStatus);
        fd.append("content", formContent);
        fd.append("hashtags", parsedTags.join(" "));
        for (const file of selectedFiles) {
          fd.append("media", file, file.name);
        }

        const endpoint = !isEdit
          ? "/api/dashboard/social-posts"
          : `/api/dashboard/social-posts/${encodeURIComponent(modalTargetId!)}`;
        const method = !isEdit ? "POST" : "PATCH";
        res = await fetch(endpoint, { method, body: fd });
      } else {
        const payload = {
          title: cleanTitle,
          platform: cleanPlatform,
          status: cleanStatus,
          content: formContent,
          hashtags: parsedTags,
        };
        const endpoint = !isEdit
          ? "/api/dashboard/social-posts"
          : `/api/dashboard/social-posts/${encodeURIComponent(modalTargetId!)}`;
        const method = !isEdit ? "POST" : "PATCH";
        res = await fetch(endpoint, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      }

      const targetId = !isEdit ? (json?.data?.id as string | undefined) : modalTargetId!;
      const uploadedCount = selectedFiles.length;
      closeModal();
      setNoticeMsg(
        !isEdit
          ? isVi
            ? `Đã tạo bài viết${targetId ? ` (${targetId})` : ""}${uploadedCount ? ` kèm ${uploadedCount} tệp media` : ""}.`
            : `Created post${targetId ? ` (${targetId})` : ""}${uploadedCount ? ` with ${uploadedCount} media file(s)` : ""}.`
          : isVi
            ? `Đã cập nhật bài ${targetId}${uploadedCount ? ` và tải lên ${uploadedCount} tệp media` : ""}.`
            : `Updated post ${targetId}${uploadedCount ? ` and uploaded ${uploadedCount} media file(s)` : ""}.`,
      );
      await loadPosts(targetId);
    } catch (err) {
      setErrorMsg((err as Error).message || "Lưu bài viết thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePost = async (post: SamplePostItem) => {
    if (deletingId) return;
    setDeletingId(post.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch(`/api/dashboard/social-posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      }
      if (modalTargetId === post.id) {
        closeModal();
      }
      setNoticeMsg(isVi ? `Đã xóa thư mục ${post.id}.` : `Deleted folder ${post.id}.`);
      await loadPosts();
    } catch (err) {
      setErrorMsg((err as Error).message || "Xóa bài viết thất bại");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteExistingFile = async (postId: string, filename: string) => {
    const key = `${postId}/${filename}`;
    if (deletingFileKey) return;
    setDeletingFileKey(key);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch(
        `/api/dashboard/social-posts/${encodeURIComponent(postId)}/files/${encodeURIComponent(filename)}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      }
      setNoticeMsg(
        isVi ? `Đã xóa tệp ${filename} khỏi ${postId}.` : `Deleted file ${filename} from ${postId}.`,
      );
      await loadPosts(postId);
    } catch (err) {
      setErrorMsg((err as Error).message || "Xóa tệp media thất bại");
    } finally {
      setDeletingFileKey(null);
    }
  };

  const handleCopyPost = async (post: SamplePostItem) => {
    const text = `${post.content}\n\n${post.hashtags.join(" ")}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(post.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === post.id ? null : prev)), 1500);
    } catch {}
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* Header & Filter Bar gọn gàng */}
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

        {noticeMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 font-mono text-xs text-emerald-300">
            {noticeMsg}
          </div>
        )}

        {/* Danh sách dạng grid thẻ gọn, mở modal chi tiết/sửa/xóa/media thay vì kéo dài */}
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

                      {/* Thanh thao tác nhanh gọn trên từng thẻ */}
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

        {/* MODAL TOGGLE: Create / Edit / Detail & Media / Delete */}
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
                className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-4 shadow-2xl sm:p-5"
              >
                {/* Modal Tạo / Sửa */}
                {(modalMode === "create" || modalMode === "edit") && (
                  <form onSubmit={handleSaveForm} className="space-y-3.5">
                    <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
                      <div className="font-mono text-xs uppercase tracking-wider text-cyan-300">
                        {modalMode === "create"
                          ? isVi
                            ? "Tạo bài viết mới (tự sinh folder HH-mm-ss_DD-MM-YYYY)"
                            : "Create New Post (auto HH-mm-ss_DD-MM-YYYY folder)"
                          : isVi
                            ? `Chỉnh sửa bài viết: ${modalPost?.id || ""}`
                            : `Edit Post: ${modalPost?.id || ""}`}
                      </div>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                      >
                        <X className="h-4 w-4" />
                      </button>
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
                          className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-mono text-[11px] text-zinc-400">
                          {isVi ? "Nền tảng" : "Platform"}
                        </label>
                        <select
                          value={formPlatform}
                          onChange={(e) => setFormPlatform(e.target.value)}
                          className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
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
                          className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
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
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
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
                        className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-xs text-zinc-100 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-mono text-[11px] text-zinc-300">
                          {isVi
                            ? "Tệp ảnh / video đính kèm (giữ nguyên chất lượng 100%)"
                            : "Attach images / videos (100% original quality)"}
                        </div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/*,video/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 font-mono text-xs text-cyan-200 transition hover:bg-cyan-500/20"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{isVi ? "Chọn ảnh / video" : "Choose images / videos"}</span>
                        </button>
                      </div>

                      {selectedFiles.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {selectedFiles.map((file, idx) => {
                            const isVid =
                              file.type.startsWith("video/") ||
                              /\.(mp4|mov|mkv|webm)$/i.test(file.name);
                            return (
                              <div
                                key={`${file.name}-${file.size}-${idx}`}
                                className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-200"
                              >
                                {isVid ? (
                                  <Video className="h-3.5 w-3.5 text-amber-400" />
                                ) : (
                                  <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                                )}
                                <span className="max-w-[180px] truncate">{file.name}</span>
                                <span className="text-[10px] text-zinc-500">
                                  ({formatBytes(file.size)})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removePendingFile(idx)}
                                  className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-300"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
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
                      <button
                        type="button"
                        onClick={closeModal}
                        className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        {isVi ? "Hủy" : "Cancel"}
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3.5 font-mono text-xs text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>
                          {submitting
                            ? isVi
                              ? "Đang tải lên & lưu..."
                              : "Uploading & saving..."
                            : isVi
                              ? "Lưu bài viết"
                              : "Save Post"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Modal Chi tiết & Media */}
                {modalMode === "detail" && modalPost && (
                  <div className="space-y-4 pr-10 sm:pr-0">
                    <div className="space-y-2 border-b border-zinc-800/80 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                          {modalPost.folderName} · {modalPost.platform} · {modalPost.status}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(modalPost)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 font-mono text-[11px] text-zinc-200 transition hover:border-cyan-400/60"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>{isVi ? "Sửa" : "Edit"}</span>
                          </button>
                          <button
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
                          </button>
                          <button
                            type="button"
                            onClick={closeModal}
                            aria-label={isVi ? "Đóng modal" : "Close modal"}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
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
                            const isVid = /\.(mp4|mov|mkv|webm)$/i.test(file);
                            const isImg = /\.(jpg|jpeg|png|webp|gif)$/i.test(file);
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
                                    preload="metadata"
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
                                      onClick={() => void handleDeleteExistingFile(modalPost.id, file)}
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

                {/* Modal Xác nhận xóa */}
                {modalMode === "delete" && modalPost && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
                      <div className="font-mono text-xs uppercase tracking-wider text-rose-300">
                        {isVi ? "Xác nhận xóa thư mục bài viết" : "Confirm Delete Post Folder"}
                      </div>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {isVi
                        ? `Bạn có chắc muốn xóa bài viết và thư mục ${modalPost.folderName} (${modalPost.mediaCount} tệp media)?`
                        : `Delete post and folder ${modalPost.folderName} (${modalPost.mediaCount} media file(s))?`}
                    </p>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="h-8 rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        {isVi ? "Hủy" : "Cancel"}
                      </button>
                      <button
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
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
