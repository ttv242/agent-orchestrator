import { NextRequest, NextResponse } from 'next/server';

function getOrchestratorUrl(): string {
  return (
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000'
  ).replace(/\/+$/, '');
}

function normalizeRole(raw?: string | null): string {
  const normalized = (raw || '').trim().toUpperCase();
  return normalized === 'SUPERADMIN' ? 'SUPER_ADMIN' : normalized;
}

function buildHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const roleHeader = req.headers.get('x-user-role');
  const roleCookie = req.cookies.get('user_role')?.value || req.cookies.get('role')?.value;
  const role = normalizeRole(roleHeader || roleCookie);

  const email = (
    req.headers.get('x-user-email') ||
    req.cookies.get('user_email')?.value ||
    'super-admin'
  ).trim();

  const internalToken = (
    req.headers.get('x-internal-token') ||
    process.env.ORCHESTRATOR_INTERNAL_TOKEN ||
    'bypass-dev-token'
  ).trim();

  if (role) headers['x-user-role'] = role;
  if (email) headers['x-user-email'] = email;
  if (internalToken) headers['x-internal-token'] = internalToken;
  return headers;
}

export async function GET(req: NextRequest) {
  try {
    const jobId = req.nextUrl.searchParams.get('jobId') || '';
    const upstream = await fetch(
      `${getOrchestratorUrl()}/admin/project-scan/ai-execute/status?jobId=${encodeURIComponent(jobId)}`,
      {
        method: 'GET',
        headers: buildHeaders(req),
        cache: 'no-store',
      },
    );
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi kết nối tới Orchestrator ai-execute status';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const upstream = await fetch(`${getOrchestratorUrl()}/admin/project-scan/ai-execute`, {
      method: 'POST',
      headers: buildHeaders(req),
      body: body || '{}',
      cache: 'no-store',
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi kết nối tới Orchestrator ai-execute';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
