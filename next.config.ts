import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // photo uploads go through server actions; 10 MB per photo (MEDIA-02), room for 5 review photos at once
  experimental: { serverActions: { bodySizeLimit: "60mb" } },
};

export default nextConfig;
