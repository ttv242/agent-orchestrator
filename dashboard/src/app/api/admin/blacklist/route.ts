import { NextRequest, NextResponse } from "next/server";
import { authorizeSuperAdminRequest } from "@/lib/auth-session";

const ORCHESTRATOR_BASE =
  process.env.ORCHESTRATOR_BASE_URL || "http://127.0.0.1:8080";

export async function GET(request: NextRequest) {
  const auth = authorizeSuperAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/blacklist`, {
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
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/blacklist`, {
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

  const body = await request.json().catch(() => ({}));
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/blacklist`, {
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
  const email = encodeURIComponent(url.searchParams.get("email") || "");
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/blacklist?email=${email}`, {
    method: "DELETE",
    headers: { "x-actor-email": auth.actor.email },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
