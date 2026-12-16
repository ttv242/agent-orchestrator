import { NextRequest, NextResponse } from "next/server";

function getNestBaseUrl(): string {
  const raw =
    process.env.NEST_API_URL ||
    process.env.ORCHESTRATOR_API_URL ||
    process.env.AGENT_ORCHESTRATOR_URL ||
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    "http://127.0.0.1:8080";
  return raw.replace(/\/+$/, "");
}

function sanitizeDownloadFilename(name: string): string {
  return name.replace(/[\r\n"]/g, "_");
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; filename: string }> },
) {
  try {
    const { id, filename } = await context.params;
    const target = `${getNestBaseUrl()}/social-posts/${encodeURIComponent(id)}/files/${encodeURIComponent(filename)}`;
    const rangeHeader = req.headers.get("range");
    const forceDownload = req.nextUrl.searchParams.get("download") === "1";

    const res = await fetch(target, {
      signal: AbortSignal.timeout(20000),
      method: "GET",
      cache: "no-store",
      headers: rangeHeader ? { Range: rangeHeader } : undefined,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => "");
      return new NextResponse(errText || `Media stream failed (${res.status})`, {
        status: res.status || 502,
      });
    }

    const headers = new Headers();
    headers.set("Content-Type", res.headers.get("content-type") || "application/octet-stream");
    headers.set("Cache-Control", "no-store");
    headers.set("X-Content-Type-Options", "nosniff");

    const contentLength = res.headers.get("content-length");
    const contentRange = res.headers.get("content-range");
    const acceptRanges = res.headers.get("accept-ranges");

    if (contentLength) headers.set("Content-Length", contentLength);
    if (contentRange) headers.set("Content-Range", contentRange);
    if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);
    if (forceDownload) {
      headers.set(
        "Content-Disposition",
        `attachment; filename="${sanitizeDownloadFilename(filename)}"`,
      );
    }

    return new NextResponse(res.body, {
      status: res.status,
      headers,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to stream media file", detail: (err as Error).message },
      { status: 502 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; filename: string }> },
) {
  try {
    const { id, filename } = await context.params;
    const target = `${getNestBaseUrl()}/social-posts/${encodeURIComponent(id)}/files/${encodeURIComponent(filename)}`;
    const res = await fetch(target, {
      signal: AbortSignal.timeout(20000), method: "DELETE", cache: "no-store" });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to delete media file", detail: (err as Error).message },
      { status: 502 },
    );
  }
}
