import type { NextConfig } from "next";

// No script-src: Tag Manager, Clarity, reCAPTCHA and Razorpay load their own scripts and would need a nonce set-up.
// HSTS leaves other subdomains alone.
const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
const csp = { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" };

const nextConfig: NextConfig = {
  // identity documents send their own policy (app/verify/doc), which this must not replace
  headers: async () => [{ source: "/:path*", headers: security }, { source: "/((?!verify/doc/).*)", headers: [csp] }],
  // photo uploads go through server actions; 10 MB per photo (MEDIA-02), room for 5 review photos at once
  // ffmpeg-static resolves its binary path at runtime; bundling breaks that path
  serverExternalPackages: ["ffmpeg-static"],
  // /hi/... renders the normal page; middleware.ts sets x-lang first (see lib/langurl.ts)
  rewrites: async () => ({ beforeFiles: [{ source: "/hi", destination: "/" }, { source: "/hi/:path*", destination: "/:path*" }], afterFiles: [], fallback: [] }),
  // middleware cuts a body off at 10 MB unless told otherwise, which broke larger photo uploads
  experimental: { serverActions: { bodySizeLimit: "60mb" }, middlewareClientMaxBodySize: "60mb" },
};

export default nextConfig;
