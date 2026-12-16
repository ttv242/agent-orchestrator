import { NextRequest, NextResponse } from "next/server";
import { authorizeSuperAdminRequest } from "@/lib/auth-session";

const ORCHESTRATOR_BASE =
  process.env.ORCHESTRATOR_BASE_URL || "http://127.0.0.1:8080";

export async function GET(request: NextRequest) {
  const auth = authorizeSuperAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  const target = `${ORCHESTRATOR_BASE}/orchestrator/admin/users${qs ? `?${qs}` : ""}`;

  const res = await fetch(target, {
    method: "GET",
    headers: { "x-actor-email": auth.actor.email },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function POST(request: NextRequest) {
  const auth = authorizeSuperAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-actor-email": auth.actor.email,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function PATCH(request: NextRequest) {
  const auth = authorizeSuperAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const body = await request.json().catch(() => ({}));
  const targetId = encodeURIComponent(id || String(body?.id || ""));

  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users/${targetId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "x-actor-email": auth.actor.email,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(request: NextRequest) {
  const auth = authorizeSuperAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const url = new URL(request.url);
  const id = encodeURIComponent(url.searchParams.get("id") || "");
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users/${id}`, {
    method: "DELETE",
    headers: { "x-actor-email": auth.actor.email },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
