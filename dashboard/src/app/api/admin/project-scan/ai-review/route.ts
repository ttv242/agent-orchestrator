import axios, { AxiosError } from 'axios';
import { NextRequest, NextResponse } from 'next/server';

function normalizeRole(raw?: string | null): string {
  return (raw || '').trim().toUpperCase();
}

export async function POST(req: NextRequest) {
  const roleHeader = req.headers.get('x-user-role');
  const roleCookie = req.cookies.get('user_role')?.value || req.cookies.get('role')?.value;
  const role = normalizeRole(roleHeader || roleCookie);

  if (role !== 'SUPER_ADMIN' && role !== 'SUPERADMIN') {
    return NextResponse.json(
      { error: 'Forbidden: SUPER_ADMIN role is required for AI deep review.' },
      { status: 403 },
    );
  }

  const email =
    req.headers.get('x-user-email') ||
    req.cookies.get('user_email')?.value ||
    'super-admin';

  const baseUrl =
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000';

  try {
    const upstream = await axios.post(
      `${baseUrl.replace(/\/+$/, '')}/admin/project-scan/ai-review`,
      {},
      {
        headers: {
          'x-user-role': role,
          'x-user-email': email,
        },
        timeout: 40000,
      },
    );

    return NextResponse.json(upstream.data, { status: upstream.status });
  } catch (err: unknown) {
    if (axios.isAxiosError(err)) {
      const axErr = err as AxiosError;
      const status = axErr.response?.status || 502;
      const data = axErr.response?.data ?? {
        error: 'Upstream AI review error',
        detail: axErr.message,
      };
      return NextResponse.json(data, { status });
    }
    const message = err instanceof Error ? err.message : 'Failed to reach agent-orchestrator';
    return NextResponse.json(
      { error: 'Upstream AI review error', detail: message },
      { status: 502 },
    );
  }
}
