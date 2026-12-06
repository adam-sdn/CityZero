import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  // Preserve the repository's hand-maintained engineering-team instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
