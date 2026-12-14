import { Suspense } from "react";
import { TerminalDashboard } from "@/components/terminal-dashboard";

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const resolvedParams = await searchParams;

  return (
    <TerminalDashboard
      initialUser={null}
      authError={resolvedParams?.auth_error}
      forceLoginFirst={true}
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
