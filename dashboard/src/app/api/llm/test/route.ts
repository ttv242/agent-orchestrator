import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_ORCHESTRATOR_URL =
  "http://172.19.0.3:3000/orchestrator/llm/test";

function resolveTimeoutMs(): number {
  const raw = process.env.ORCHESTRATOR_LLM_TIMEOUT_MS;
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 120000) {
    return Math.round(parsed);
  }
  return DEFAULT_TIMEOUT_MS;
}

function parseUpstreamBody(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { output: parsed };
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

  const upstreamLlmUrl =
    process.env.ORCHESTRATOR_LLM_TEST_URL?.trim() || DEFAULT_ORCHESTRATOR_URL;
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

    return NextResponse.json(parsed, { status: upstreamRes.status });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return NextResponse.json(
      {
        error: isTimeout
          ? `Upstream LLM timeout after ${timeoutMs}ms`
          : `Upstream LLM unavailable (${upstreamLlmUrl})`,
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
