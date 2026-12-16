import type { NextRequest } from "next/server";

export function isSuperAdminEmail(email?: string | null): boolean {
  const target = (email || "").trim().toLowerCase();
  if (!target) return false;
  const rawList = process.env.SUPER_ADMIN_EMAILS || process.env.SUPER_ADMIN_EMAIL || "";
  const allowed = rawList
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(target);
}

export function resolveEffectiveRole(rawRole?: string | null, email?: string | null): string {
  if (isSuperAdminEmail(email)) return "SUPER_ADMIN";
  return (rawRole || "").trim() || "operator";
}

export function shouldUseSecureCookie(request: Request | NextRequest): boolean {
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ||
    new URL(request.url).protocol.replace(":", "").toLowerCase();
  return proto === "https";
}
