import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operator Dashboard",
  robots: { index: false, follow: false },
};
import { cookies } from "next/headers";
import { TerminalDashboard } from "@/components/terminal-dashboard";

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const [resolvedParams, cookieStore] = await Promise.all([
    searchParams,
    cookies(),
  ]);

  const hasSession = Boolean(cookieStore.get("orch_session")?.value);
  const userEmail =
    cookieStore.get("orch_user_email")?.value || "operator@luannt2445.id.vn";
  const userRole = cookieStore.get("orch_user_role")?.value || "operator";

  const initialUser = hasSession
    ? { email: userEmail, role: userRole }
    : null;

  return (
    <TerminalDashboard
      initialUser={initialUser}
      authError={resolvedParams?.auth_error}
      forceLoginFirst={!hasSession}
    />
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-950" />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
