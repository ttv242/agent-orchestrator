import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { DashboardShell } from "@/components/admin/dashboard-shell";

export const metadata: Metadata = {
  title: "Operator Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const hasSession = Boolean(cookieStore.get("orch_session")?.value);
  const email =
    cookieStore.get("orch_user_email")?.value ||
    cookieStore.get("user_email")?.value ||
    "";
  const role =
    cookieStore.get("orch_user_role")?.value ||
    cookieStore.get("user_role")?.value ||
    cookieStore.get("role")?.value ||
    "operator";

  const user = hasSession
    ? {
        email: email || "operator@luannt2445.id.vn",
        role,
      }
    : null;

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
