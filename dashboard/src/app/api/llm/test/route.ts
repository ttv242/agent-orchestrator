import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = cookieStore.get("orch_session")?.value;

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const model = typeof body?.model === "string" && body.model.trim() ? body.model.trim() : "fast-llm";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const upstreamLlmUrl = process.env.ORCHESTRATOR_LLM_TEST_URL;
  if (upstreamLlmUrl) {
    try {
      const upstreamRes = await fetch(upstreamLlmUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.ORCHESTRATOR_INTERNAL_TOKEN
            ? { Authorization: `Bearer ${process.env.ORCHESTRATOR_INTERNAL_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ model, prompt }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const data = await upstreamRes.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstreamRes.status });
    } catch {
      return NextResponse.json({ error: "Upstream LLM unavailable" }, { status: 502 });
    }
  }

  const output =
    prompt.toLowerCase().includes("pong")
      ? "pong"
      : `[${model}] echo: ${prompt.slice(0, 120)}`;

  return NextResponse.json({
    ok: true,
    model,
    output,
    proxiedVia: "/api/llm/test",
  });
}
