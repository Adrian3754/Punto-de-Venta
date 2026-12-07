import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  deploymentId:
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 32) ||
    process.env.NEXT_DEPLOYMENT_ID?.slice(0, 32),
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    serverActions: {
      bodySizeLimit: "3mb",
    },
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;