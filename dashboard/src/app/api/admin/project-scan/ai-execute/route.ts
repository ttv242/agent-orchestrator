import { NextRequest, NextResponse } from 'next/server';
import { authorizeSuperAdminRequest } from '@/lib/auth-session';

function getOrchestratorUrl(): string {
  return (
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000'
  ).replace(/\/+$/, '');
}

function buildHeaders(req: NextRequest, role: string, email: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const internalToken = (
    req.headers.get('x-internal-token') ||
    process.env.ORCHESTRATOR_INTERNAL_TOKEN ||
    'bypass-dev-token'
  ).trim();

  headers['x-user-role'] = role;
  headers['x-user-email'] = (email || 'super-admin').trim();
  if (internalToken) headers['x-internal-token'] = internalToken;
  return headers;
}

export async function GET(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  try {
    const jobId = req.nextUrl.searchParams.get('jobId') || '';
    const upstream = await fetch(
      `${getOrchestratorUrl()}/admin/project-scan/ai-execute/status?jobId=${encodeURIComponent(jobId)}`,
      {
        method: 'GET',
        headers: buildHeaders(req, auth.actor.role, auth.actor.email),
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
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  try {
    const body = await req.text();
    const upstream = await fetch(`${getOrchestratorUrl()}/admin/project-scan/ai-execute`, {
      method: 'POST',
      headers: buildHeaders(req, auth.actor.role, auth.actor.email),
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
