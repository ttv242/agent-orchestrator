import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const DEFAULT_TIMEOUT_MS = 30000;

function resolveTimeoutMs(): number {
  const raw = process.env.ORCHESTRATOR_LLM_TIMEOUT_MS;
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 120000) {
    return Math.round(parsed);
  }
  return DEFAULT_TIMEOUT_MS;
}

function parseUpstreamBody(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    return { output: rawText };
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = cookieStore.get("orch_session")?.value;

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const model =
    typeof body?.model === "string" && body.model.trim()
      ? body.model.trim()
      : "fast-llm";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }

  const upstreamLlmUrl = process.env.ORCHESTRATOR_LLM_TEST_URL;
  if (upstreamLlmUrl) {
    const timeoutMs = resolveTimeoutMs();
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
        signal: AbortSignal.timeout(timeoutMs),
      });

      const rawText = await upstreamRes.text();
      const parsed = parseUpstreamBody(rawText);

      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return NextResponse.json(parsed, { status: upstreamRes.status });
      }

      return NextResponse.json(
        { output: parsed },
        { status: upstreamRes.status }
      );
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError");
      return NextResponse.json(
        {
          error: isTimeout
            ? `Upstream LLM timeout after ${timeoutMs}ms`
            : "Upstream LLM unavailable",
        },
        { status: isTimeout ? 504 : 502 }
      );
    }
  }

  const output = prompt.toLowerCase().includes("pong")
    ? "pong"
    : `[${model}] echo: ${prompt.slice(0, 120)}`;

  return NextResponse.json({
    ok: true,
    model,
    output,
    proxiedVia: "/api/llm/test",
  });
}
