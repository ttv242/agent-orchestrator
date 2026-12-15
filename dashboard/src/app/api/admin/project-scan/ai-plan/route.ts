import axios, { AxiosError } from 'axios';
import { NextRequest, NextResponse } from 'next/server';

function normalizeRole(raw?: string | null): string {
  return (raw || '').trim().toUpperCase();
}

function getActorHeaders(req: NextRequest) {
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

  const baseUrl = (
    process.env.ORCHESTRATOR_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ||
    'http://127.0.0.1:3000'
  ).replace(/\/+$/, '');

  return { role, email, internalToken, baseUrl };
}

export async function GET(req: NextRequest) {
  const { role, email, internalToken, baseUrl } = getActorHeaders(req);

  if (role !== 'SUPER_ADMIN' && role !== 'SUPERADMIN') {
    return NextResponse.json(
      { error: 'Truy cập bị từ chối', detail: 'Yêu cầu quyền SUPER_ADMIN.' },
      { status: 403 },
    );
  }

  const taskId = (req.nextUrl.searchParams.get('taskId') || '').trim();
  if (!taskId) {
    return NextResponse.json(
      { error: 'Thiếu taskId', detail: 'Vui lòng cung cấp query taskId để kiểm tra tiến trình.' },
      { status: 400 },
    );
  }

  try {
    const upstream = await axios.get(
      `${baseUrl}/admin/project-scan/ai-plan/status/${encodeURIComponent(taskId)}`,
      {
        headers: {
          'x-user-role': role,
          'x-user-email': email,
          'x-internal-token': internalToken,
        },
        timeout: 10000,
      },
    );
    return NextResponse.json(upstream.data, { status: upstream.status });
  } catch (err: unknown) {
    if (axios.isAxiosError(err)) {
      const axErr = err as AxiosError<{ error?: string; detail?: string; message?: string }>;
      return NextResponse.json(
        {
          error: 'Lỗi lấy trạng thái AI plan',
          detail:
            axErr.response?.data?.detail ||
            axErr.response?.data?.error ||
            axErr.response?.data?.message ||
            axErr.message,
        },
        { status: axErr.response?.status || 502 },
      );
    }
    return NextResponse.json(
      { error: 'Lỗi kết nối trạng thái AI plan', detail: 'Không thể truy vấn tiến trình.' },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  const { role, email, internalToken, baseUrl } = getActorHeaders(req);

  if (role !== 'SUPER_ADMIN' && role !== 'SUPERADMIN') {
    return NextResponse.json(
      {
        error: 'Truy cập bị từ chối',
        detail: 'Yêu cầu quyền SUPER_ADMIN hợp lệ để tạo kế hoạch triển khai AI.',
      },
      { status: 403 },
    );
  }

  const taskId = (req.headers.get('x-ai-task-id') || '').trim();
  const body = await req.json().catch(() => ({}));

  try {
    const upstream = await axios.post(
      `${baseUrl}/admin/project-scan/ai-plan`,
      body,
      {
        headers: {
          'x-user-role': role,
          'x-user-email': email,
          'x-internal-token': internalToken,
          ...(taskId ? { 'x-ai-task-id': taskId } : {}),
        },
        timeout: 45000,
      },
    );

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
        'Lỗi từ dịch vụ AI plan phía Backend.';

      return NextResponse.json(
        {
          error: 'Lỗi AI plan từ hệ thống thượng nguồn',
          detail: detailMsg,
        },
        { status },
      );
    }
    const message = err instanceof Error ? err.message : 'Không thể kết nối đến agent-orchestrator.';
    return NextResponse.json(
      { error: 'Lỗi kết nối thượng nguồn AI plan', detail: message },
      { status: 502 },
    );
  }
}
