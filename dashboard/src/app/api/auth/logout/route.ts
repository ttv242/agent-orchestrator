import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("orch_session");
  response.cookies.delete("orch_user_email");
  return response;
}
