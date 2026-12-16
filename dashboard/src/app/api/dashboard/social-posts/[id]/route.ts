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

async function forwardById(
  req: NextRequest,
  id: string,
  method: "GET" | "PATCH" | "PUT" | "DELETE",
) {
  const target = `${getNestBaseUrl()}/social-posts/${encodeURIComponent(id)}`;
  const init: RequestInit = { method, cache: "no-store" };

  if (method === "PATCH" || method === "PUT") {
    init.headers = {
      "Content-Type": req.headers.get("content-type") || "application/json",
    };
    init.body = await req.arrayBuffer();
  }

  const timeoutMs = init.body ? 30000 : 10000;
  const res = await fetch(target, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return await forwardById(req, id, "GET");
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to read post", detail: (err as Error).message },
      { status: 502 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return await forwardById(req, id, "PATCH");
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to patch post", detail: (err as Error).message },
      { status: 502 },
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return await forwardById(req, id, "PUT");
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to put post", detail: (err as Error).message },
      { status: 502 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return await forwardById(req, id, "DELETE");
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to delete post", detail: (err as Error).message },
      { status: 502 },
    );
  }
}
