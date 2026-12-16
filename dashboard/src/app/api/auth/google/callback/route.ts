import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { resolveEffectiveRole, shouldUseSecureCookie } from '@/lib/auth-helpers';

function getPublicOrigin(request: Request): string {
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (redirectUri) {
    try {
      return new URL(redirectUri).origin;
    } catch {
      // fallback below
    }
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (forwardedHost && !forwardedHost.startsWith('0.0.0.0') && !forwardedHost.startsWith('127.0.0.1')) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  return 'https://luannt2445.id.vn';
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const publicOrigin = getPublicOrigin(request);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/?authError=${encodeURIComponent(oauthError)}`, publicOrigin),
      { status: 302 },
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get('orch_oauth_state')?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      new URL('/?authError=invalid_oauth_state', publicOrigin),
      { status: 302 },
    );
  }

  const orchestratorAuthUrl =
    process.env.ORCHESTRATOR_GOOGLE_AUTH_URL ||
    'http://127.0.0.1:8080/orchestrator/auth/google';
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    'https://luannt2445.id.vn/api/auth/google/callback';

  const authRes = await fetch(orchestratorAuthUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirectUri }),
    cache: 'no-store',
  });

  if (!authRes.ok) {
    return NextResponse.redirect(
      new URL('/?authError=orchestrator_auth_failed', publicOrigin),
      { status: 302 },
    );
  }

  const data = await authRes.json();
  const authStatus = String(data?.status || 'approved');
  const userEmail = String(data?.user?.email || '');
  const isSecure = shouldUseSecureCookie(request);
  const userRole = resolveEffectiveRole(String(data?.user?.role || 'operator'), userEmail);
  const userId = String(data?.user?.id || '');
  const pendingTicket = String(data?.pendingTicket || '');

  if (authStatus === 'blacklisted') {
    const response = NextResponse.redirect(
      new URL(`/?authError=blacklisted&email=${encodeURIComponent(userEmail)}`, publicOrigin),
      { status: 302 },
    );
    response.cookies.delete('orch_oauth_state');
    response.cookies.delete('orch_session');
    response.cookies.delete('orch_user_email');
    response.cookies.delete('orch_user_role');
    response.cookies.delete('orch_pending_ticket');
    return response;
  }

  if (authStatus === 'pending' && pendingTicket) {
    const response = NextResponse.redirect(new URL('/auth/pending', publicOrigin), {
      status: 302,
    });
    response.cookies.delete('orch_oauth_state');
    response.cookies.delete('orch_session');
    response.cookies.set('orch_pending_ticket', pendingTicket, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      maxAge: 60 * 15,
    });
    return response;
  }

  const response = NextResponse.redirect(new URL('/dashboard', publicOrigin), {
    status: 302,
  });

  response.cookies.delete('orch_oauth_state');
  response.cookies.delete('orch_pending_ticket');
  response.cookies.set('orch_session', userId || 'authenticated-operator', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  if (userEmail) {
    response.cookies.set('orch_user_email', userEmail, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      maxAge: 60 * 60 * 24,
    });
  }
  response.cookies.set('orch_user_role', userRole, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  return response;
}
