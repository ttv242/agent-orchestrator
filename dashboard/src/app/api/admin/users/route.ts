import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const ORCHESTRATOR_BASE =
  process.env.ORCHESTRATOR_BASE_URL || "http://127.0.0.1:8080";

async function authorizeSuperAdmin() {
  const cookieStore = await cookies();
  const session = cookieStore.get("orch_session")?.value;
  const email = cookieStore.get("orch_user_email")?.value || "";
  const role = cookieStore.get("orch_user_role")?.value || "";

  if (!session) {
    return { ok: false as const, status: 401, error: "Unauthorized", email: "" };
  }
  if (role !== "super_admin") {
    return { ok: false as const, status: 403, error: "Super Admin access required", email: "" };
  }
  return { ok: true as const, email };
}

export async function GET(request: Request) {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  const target = `${ORCHESTRATOR_BASE}/orchestrator/admin/users${qs ? `?${qs}` : ""}`;

  const res = await fetch(target, {
    method: "GET",
    headers: { "x-actor-email": auth.email },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function POST(request: Request) {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-actor-email": auth.email,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function PATCH(request: Request) {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const body = await request.json().catch(() => ({}));
  const targetId = encodeURIComponent(id || String(body?.id || ""));

  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users/${targetId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "x-actor-email": auth.email,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(request: Request) {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  const id = encodeURIComponent(url.searchParams.get("id") || "");
  const res = await fetch(`${ORCHESTRATOR_BASE}/orchestrator/admin/users/${id}`, {
    method: "DELETE",
    headers: { "x-actor-email": auth.email },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
