import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  // /search stays crawlable on purpose: it carries noindex,follow, which crawlers can only see if allowed in
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/login", "/register", "/sales", "/claim/", "/api/"] }, sitemap: `${site}/sitemap.xml` };
}
