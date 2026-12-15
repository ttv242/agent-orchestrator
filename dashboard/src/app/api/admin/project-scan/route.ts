import axios, { AxiosError } from 'axios';
import { NextRequest, NextResponse } from 'next/server';

function normalizeRole(raw?: string | null): string {
  const normalized = (raw || '').trim().toUpperCase();
  return normalized === 'SUPERADMIN' ? 'SUPER_ADMIN' : normalized;
}

export async function GET(req: NextRequest) {
  const roleHeader = req.headers.get('x-user-role');
  const roleCookie = req.cookies.get('user_role')?.value || req.cookies.get('role')?.value;
  const role = normalizeRole(roleHeader || roleCookie);

  if (role !== 'SUPER_ADMIN') {
    return NextResponse.json(
      {
        error: 'Truy cập bị từ chối',
        detail: 'Yêu cầu chính xác quyền SUPER_ADMIN để thực hiện quét toàn bộ đa tầng dự án.',
      },
      { status: 403 },
    );
  }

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

  const baseUrl =
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000';

  try {
    const upstream = await axios.get(`${baseUrl.replace(/\/+$/, '')}/admin/project-scan`, {
      headers: {
        'x-user-role': role,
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
