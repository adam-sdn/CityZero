import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  // Preserve the repository's hand-maintained engineering-team instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Vector tiles are gzip-compressed MVT protobuf bytes stored as immutable
  // static assets. The browser decodes Content-Encoding before MapLibre reads
  // the protobuf; the .gz suffix is part of the URL, not the media type.
  async headers() {
    return [{
      source: '/geospatial/tiles/:path*',
      headers: [
        { key: 'Content-Type', value: 'application/vnd.mapbox-vector-tile' },
        { key: 'Content-Encoding', value: 'gzip' },
        { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        { key: 'X-Data-Source', value: 'OpenStreetMap contributors; ODbL-1.0' },
      ],
    }];
  },
};

export default nextConfig;
