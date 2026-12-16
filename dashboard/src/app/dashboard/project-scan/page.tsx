import React from "react";
import { ProjectLayerScanner } from "@/components/admin/project-layer-scanner";
import { getServerSessionActor } from "@/lib/auth-session";

export default async function DashboardProjectScanPage() {
  const actor = await getServerSessionActor();
  return (
    <div className="space-y-4">
      <ProjectLayerScanner
        userRole={actor.role}
        userEmail={actor.email}
      />
    </div>
  );
}
