import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { isSuperAdminEmail } from "@/lib/auth-helpers";

export type NormalizedRole = "SUPER_ADMIN" | "OPERATOR" | "USER" | "UNKNOWN";

export interface SessionActor {
  hasSession: boolean;
  email: string;
  role: NormalizedRole;
  rawRole: string;
  isSuperAdmin: boolean;
}

export function normalizeRoleValue(raw?: string | null): NormalizedRole {
  const cleaned = (raw || "").trim().toUpperCase().replaceAll("-", "_");
  if (cleaned === "SUPER_ADMIN" || cleaned === "SUPERADMIN") {
    return "SUPER_ADMIN";
  }
  if (cleaned === "OPERATOR") return "OPERATOR";
  if (cleaned === "USER") return "USER";
  return "UNKNOWN";
}

export function isSuperAdminValue(role?: string | null): boolean {
  return normalizeRoleValue(role) === "SUPER_ADMIN";
}

export async function getServerSessionActor(): Promise<SessionActor> {
  const cookieStore = await cookies();
  const hasSession = Boolean(cookieStore.get("orch_session")?.value);
  const email = (cookieStore.get("orch_user_email")?.value || "").trim();
  const rawRole = (cookieStore.get("orch_user_role")?.value || "").trim();
  const role = isSuperAdminEmail(email) ? "SUPER_ADMIN" : normalizeRoleValue(rawRole);

  return {
    hasSession,
    email,
    role,
    rawRole,
    isSuperAdmin: hasSession && role === "SUPER_ADMIN",
  };
}

export function authorizeSuperAdminRequest(
  req: NextRequest
):
  | { ok: true; actor: SessionActor }
  | { ok: false; status: 401 | 403; error: string; code: string } {
  const sessionCookie = req.cookies.get("orch_session")?.value || "";
  const cookieRole =
    req.cookies.get("orch_user_role")?.value ||
    req.cookies.get("user_role")?.value ||
    req.cookies.get("role")?.value ||
    "";
  const cookieEmail =
    req.cookies.get("orch_user_email")?.value ||
    req.cookies.get("user_email")?.value ||
    "";

  const headerRole = req.headers.get("x-user-role") || "";
  const headerEmail = req.headers.get("x-user-email") || "";

  const effectiveRawRole = cookieRole || headerRole;
  const effectiveEmail = (cookieEmail || headerEmail).trim();
  const role = isSuperAdminEmail(effectiveEmail) ? "SUPER_ADMIN" : normalizeRoleValue(effectiveRawRole);
  const hasSession = Boolean(sessionCookie);

  if (!hasSession) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED_SESSION_REQUIRED",
      error: "Authentication required",
    };
  }

  if (role !== "SUPER_ADMIN") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_SUPER_ADMIN_ONLY",
      error: "Super Admin access required",
    };
  }

  return {
    ok: true,
    actor: {
      hasSession: true,
      email: effectiveEmail,
      role,
      rawRole: effectiveRawRole,
      isSuperAdmin: true,
    },
  };
}
