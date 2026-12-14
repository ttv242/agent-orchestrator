import type { NextConfig } from "next";

function getHostFromUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).host;
  } catch {
    return null;
  }
}

const envOrigins = (process.env.ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((item) => item.trim().replace(/^["']|["']$/g, ""))
  .filter(Boolean);

const redirectHost = getHostFromUrl(process.env.GOOGLE_REDIRECT_URI);

const allowedDevOrigins = Array.from(
  new Set([
    ...envOrigins,
    ...(redirectHost ? [redirectHost] : []),
    "127.0.0.1",
    "localhost",
  ])
);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins,
};

export default nextConfig;
