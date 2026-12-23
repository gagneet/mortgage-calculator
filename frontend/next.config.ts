import type { NextConfig } from "next";

// The browser always calls /api on its own origin. In production nginx sends that to the
// backend; this rewrite covers local development and direct access.
const backend =
  process.env.BACKEND_URL ??
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "http://127.0.0.1:8001");

/** Build settings, and the /api rewrite to the backend. */
const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
