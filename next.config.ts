import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  // Preserve the repository's hand-maintained engineering-team instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The engine reads the OpenStreetMap datasets from disk, so serverless functions must bundle them.
  outputFileTracingIncludes: { '/api/**/*': ['./data/leeds/**/*', './public/data/leeds/**/*'] },
};

export default nextConfig;
