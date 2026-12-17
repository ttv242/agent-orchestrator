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

export async function GET(req: NextRequest) {
  try {
    const search = req.nextUrl.search || "";
    const target = `${getNestBaseUrl()}/social-posts${search}`;
    const res = await fetch(target, { cache: "no-store", signal: AbortSignal.timeout(Number(process.env.SOCIAL_POST_GET_TIMEOUT_MS || 30000)) });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to fetch /social-posts from NestJS", detail: (err as Error).message },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "application/json";
    const rawBody = await req.arrayBuffer();
    const target = `${getNestBaseUrl()}/social-posts`;

    const res = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: rawBody,
      signal: AbortSignal.timeout(
        Number(process.env.SOCIAL_POST_UPLOAD_TIMEOUT_MS || 300000),
      ),
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to create post via NestJS", detail: (err as Error).message },
      { status: 502 },
    );
  }
}
