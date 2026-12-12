import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ERP pages read live DB data on every request; use traditional dynamic
  // rendering rather than the new component cache.
  cacheComponents: false,
  // Load the AWS SDK as a real Node external (required from node_modules) rather
  // than bundling it. Turbopack was emitting a broken hashed external reference
  // ("Cannot find module @aws-sdk/client-s3-<hash>"), which made S3 uploads
  // (invoice/challan PDFs, images) fail at runtime with a 500.
  serverExternalPackages: ["@aws-sdk/client-s3"],
  // Allow uploaded images served from the S3 bucket (virtual-hosted-style URLs)
  // through next/image. Components also pass `unoptimized`, but this covers any
  // that use the optimizer.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.s3.ap-southeast-2.amazonaws.com" },
      { protocol: "https", hostname: "*.s3.amazonaws.com" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
