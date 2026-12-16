export type NormalizedRole = "SUPER_ADMIN" | "OPERATOR" | "USER" | "UNKNOWN";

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
