import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get("orch_session")?.value;

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const upstreamUrl = process.env.ORCHESTRATOR_HEALTH_URL;
  if (upstreamUrl) {
    try {
      const upstreamRes = await fetch(upstreamUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      const data = await upstreamRes.json().catch(() => ({}));
      return NextResponse.json(
        { status: upstreamRes.ok ? "ok" : "degraded", upstream: data },
        { status: upstreamRes.status }
      );
    } catch {
      return NextResponse.json(
        { status: "degraded", layerProxy: "active" },
        { status: 502 }
      );
    }
  }

  return NextResponse.json({
    status: "ok",
    proxyOnly: true,
    layers: ["L1", "L2", "L3", "L4", "L5"],
    timestamp: new Date().toISOString(),
  });
}
