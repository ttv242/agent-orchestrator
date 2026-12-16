import axios, { AxiosError } from 'axios';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeSuperAdminRequest } from '@/lib/auth-session';

export async function GET(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code, detail: auth.error },
      { status: auth.status },
    );
  }

  const email = (auth.actor.email || 'super-admin').trim();
  const internalToken = (
    req.headers.get('x-internal-token') ||
    process.env.ORCHESTRATOR_INTERNAL_TOKEN ||
    'bypass-dev-token'
  ).trim();

  const baseUrl =
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000';

  try {
    const upstream = await axios.get(`${baseUrl.replace(/\/+$/, '')}/admin/project-scan`, {
      headers: {
        'x-user-role': auth.actor.role,
        'x-user-email': email,
        'x-internal-token': internalToken,
      },
      timeout: 30000,
    });

    return NextResponse.json(upstream.data, { status: upstream.status });
  } catch (err: unknown) {
    if (axios.isAxiosError(err)) {
      const axErr = err as AxiosError<{ error?: string; detail?: string; message?: string }>;
      const status = axErr.response?.status || 502;
      const rawData = axErr.response?.data;
      const detailMsg =
        rawData?.detail ||
        rawData?.error ||
        rawData?.message ||
        axErr.message ||
        'Lỗi kết nối đến dịch vụ quét dự án phía Backend.';

      return NextResponse.json(
        {
          error: 'Lỗi quét dự án từ hệ thống thượng nguồn',
          detail: detailMsg,
        },
        { status },
      );
    }

    const message = err instanceof Error ? err.message : 'Không thể kết nối đến agent-orchestrator.';
    return NextResponse.json(
      { error: 'Lỗi kết nối thượng nguồn', detail: message },
      { status: 502 },
    );
  }
}
