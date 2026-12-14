import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const redirectTo = new URL("/dashboard", url.origin);

  const response = NextResponse.redirect(redirectTo, { status: 302 });
  response.cookies.set("orch_session", "authenticated-operator", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  response.cookies.set("orch_user_email", "operator@luannt2445.id.vn", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  return response;
}
