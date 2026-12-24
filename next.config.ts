import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // AGENTS.md holds this repo's rules. Next must not append its own.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  // Browser protection headers on every page (security review, 2026-12-20).
  // No script policy yet: Next.js renders inline scripts, which would need
  // nonces. The policy only stops framing, plugins and a changed base address.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // The admin pages that moved with the new menu (R29) keep working.
  async redirects() {
    return [
      { source: "/admin/todo", destination: "/admin/dashboard#to-do", permanent: false },
      { source: "/admin/outbox", destination: "/admin/activity/outbox", permanent: false },
      { source: "/admin/audit", destination: "/admin/activity/audit", permanent: false },
      { source: "/admin/activity", destination: "/admin/activity/outbox", permanent: false },
    ];
  },
};

export default nextConfig;
