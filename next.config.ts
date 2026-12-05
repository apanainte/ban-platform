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
};

export default nextConfig;
