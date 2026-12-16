import { HttpException, Injectable, InternalServerErrorException } from "@nestjs/common";
import { Readable } from "node:stream";

export interface TermuxPostRecord {
  id: string;
  title?: string;
  content?: string;
  hashtags?: string[];
  platform?: string;
  status?: string;
  extra?: unknown;
  files?: string[];
  fileUrls?: string[];
  folderPath?: string;
  createdAt?: string;
  updatedAt?: string;
}

@Injectable()
export class SocialPostsService {
  private readonly baseUrl = (
    process.env.TERMUX_SOCIAL_POSTS_URL || "http://127.0.0.1:8787"
  ).replace(/\/+$/, "");

  private readonly apiKey = process.env.TERMUX_SOCIAL_POSTS_API_KEY || "";

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      ...(extra || {}),
    };
    if (this.apiKey) {
      headers["x-api-key"] = this.apiKey;
    }
    return headers;
  }

  private async forwardJson(
    path: string,
    init: { method: string; body?: BodyInit; contentType?: string },
  ) {
    const url = `${this.baseUrl}${path}`;
    const headers = this.buildHeaders(
      init.contentType ? { "Content-Type": init.contentType } : undefined,
    );

    let res: Response;
    try {
      const uploadTimeoutMs = Number(process.env.TERMUX_UPLOAD_TIMEOUT_MS || 300000);
      const timeoutMs = init.contentType && init.contentType.includes("multipart/form-data") ? uploadTimeoutMs : 15000;
      res = await fetch(url, {
        method: init.method,
        headers,
        body: init.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new InternalServerErrorException(
        `Cannot reach Termux Social Post API at ${this.baseUrl}: ${(err as Error).message}`,
      );
    }

    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      throw new HttpException(
        parsed || { error: `Termux API responded with ${res.status}` },
        res.status,
      );
    }

    return parsed;
  }

  listPosts(query?: { q?: string; tag?: string }) {
    const params = new URLSearchParams();
    if (query?.q) params.set("q", query.q);
    if (query?.tag) params.set("tag", query.tag);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.forwardJson(`/api/posts${qs}`, { method: "GET" });
  }

  getPost(id: string) {
    return this.forwardJson(`/api/posts/${encodeURIComponent(id)}`, { method: "GET" });
  }

  createPost(payload: Record<string, unknown>) {
    return this.forwardJson("/api/posts", {
      method: "POST",
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  }

  createPostMultipart(rawBody: Buffer, contentType: string) {
    return this.forwardJson("/api/posts", {
      method: "POST",
      contentType,
      body: new Uint8Array(rawBody),
    });
  }

  replacePost(id: string, payload: Record<string, unknown>) {
    return this.forwardJson(`/api/posts/${encodeURIComponent(id)}`, {
      method: "PUT",
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  }

  updatePost(id: string, payload: Record<string, unknown>) {
    return this.forwardJson(`/api/posts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  }

  updatePostMultipart(
    method: "PUT" | "PATCH",
    id: string,
    rawBody: Buffer,
    contentType: string,
  ) {
    return this.forwardJson(`/api/posts/${encodeURIComponent(id)}`, {
      method,
      contentType,
      body: new Uint8Array(rawBody),
    });
  }

  deletePost(id: string) {
    return this.forwardJson(`/api/posts/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  deleteFile(id: string, filename: string) {
    return this.forwardJson(
      `/api/posts/${encodeURIComponent(id)}/files/${encodeURIComponent(filename)}`,
      { method: "DELETE" },
    );
  }

  async openFileStream(id: string, filename: string, rangeHeader?: string) {
    const url = `${this.baseUrl}/api/posts/${encodeURIComponent(id)}/files/${encodeURIComponent(filename)}`;
    const headers = this.buildHeaders(rangeHeader ? { Range: rangeHeader } : undefined);

    let res: Response;
    try {
      res = await fetch(url, { method: "GET", headers, signal: AbortSignal.timeout(20000) });
    } catch (err) {
      throw new InternalServerErrorException(
        `Cannot stream media from Termux API: ${(err as Error).message}`,
      );
    }

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => "");
      throw new HttpException(errText || `Media fetch failed (${res.status})`, res.status || 502);
    }

    const nodeStream = Readable.fromWeb(res.body as import("node:stream/web").ReadableStream);
    return {
      status: res.status,
      stream: nodeStream,
      contentType: res.headers.get("content-type") || "application/octet-stream",
      contentLength: res.headers.get("content-length"),
      contentRange: res.headers.get("content-range"),
      acceptRanges: res.headers.get("accept-ranges"),
    };
  }
}
