import React from "react";
import { WindowsFileExplorer } from "@/components/admin/windows-file-explorer";
import { getServerSessionActor } from "@/lib/auth-session";

export default async function DashboardRootExplorerPage() {
  const actor = await getServerSessionActor();
  return (
    <div className="space-y-4">
      <WindowsFileExplorer
        userRole={actor.role}
        userEmail={actor.email}
        rootLabel="/root/workspaces"
      />
    </div>
  );
}
