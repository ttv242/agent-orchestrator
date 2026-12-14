import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: [
    "w.luannt2445.id.vn",
    "180.93.130.171",
    "127.0.0.1",
    "localhost",
  ],
};

export default nextConfig;
