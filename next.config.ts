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
