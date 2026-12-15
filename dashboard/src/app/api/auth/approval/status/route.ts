import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export async function GET() {
  const cookieStore = await cookies();
  const ticket = cookieStore.get('orch_pending_ticket')?.value;

  if (!ticket) {
    return NextResponse.json({ status: 'expired' }, { status: 404 });
  }

  const orchestratorBase =
    process.env.ORCHESTRATOR_BASE_URL || 'http://127.0.0.1:8080';

  const statusRes = await fetch(
    `${orchestratorBase}/orchestrator/auth/approval/status?ticket=${encodeURIComponent(ticket)}`,
    { cache: 'no-store' },
  );

  if (!statusRes.ok) {
    return NextResponse.json({ status: 'expired' }, { status: 400 });
  }

  const data = await statusRes.json();

  if (data.status === 'approved') {
    const consumeRes = await fetch(
      `${orchestratorBase}/orchestrator/auth/approval/consume`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket }),
        cache: 'no-store',
      },
    );

    if (consumeRes.ok) {
      const consumed = await consumeRes.json();
      const userId = String(consumed?.user?.id || '');
      const userEmail = String(consumed?.user?.email || '');
      const userRole = String(consumed?.user?.role || 'operator');

      const response = NextResponse.json({
        status: 'approved',
        redirectTo: '/dashboard',
      });
      response.cookies.delete('orch_pending_ticket');
      response.cookies.set('orch_sessionn', userId || 'authenticated-operator', {
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: 60 * 60 * 24,
      });
      if (userEmail) {
        response.cookies.set('orch_user_email', userEmail, {
          httpOnly: true,
          sameSite: 'lax',
          secure: true,
          path: '/',
          maxAge: 60 * 60 * 24,
        });
      }
      response.cookies.set('orch_user_role', userRole, {
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: 60 * 60 * 24,
      });
      return response;
    }
  }

  if (data.status === 'blacklisted' || data.status === 'expired') {
    const response = NextResponse.json({
      status: data.status,
      email: data?.user?.email || '',
      redirectTo:
        data.status === 'blacklisted'
          ? `/?authError=blacklisted&email=${encodeURIComponent(String(data?.user?.email || ''))}`
          : '/?authError=approval_expired',
    });
    response.cookies.delete('orch_pending_ticket');
    response.cookies.delete('orch_session');
    return response;
  }

  return NextResponse.json({ status: 'pending' });
}
