import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The repository root has its own lockfile (Lucid Proxy); pin the app root here.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
