import { SITEMAPS } from "@/lib/sitemaps";

export function GET() {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const body = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${SITEMAPS.map((s) => `<sitemap><loc>${site}/sitemap/${s}.xml</loc></sitemap>`).join("")}</sitemapindex>`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
