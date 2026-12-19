import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // photo uploads go through server actions; 10 MB per photo (MEDIA-02), room for 5 review photos at once
  // ffmpeg-static resolves its binary path at runtime; bundling breaks that path
  serverExternalPackages: ["ffmpeg-static"],
  // /hi/... renders the normal page; middleware.ts sets x-lang first (see lib/langurl.ts)
  rewrites: async () => ({ beforeFiles: [{ source: "/hi", destination: "/" }, { source: "/hi/:path*", destination: "/:path*" }], afterFiles: [], fallback: [] }),
  experimental: { serverActions: { bodySizeLimit: "60mb" } },
};

export default nextConfig;
