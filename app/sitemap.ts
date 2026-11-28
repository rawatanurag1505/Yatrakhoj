import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { MIN_INDEXABLE } from "@/lib/enquiry";
import { visible } from "@/lib/blog";

export const dynamic = "force-dynamic";
const SITE = process.env.SITE_URL ?? "http://localhost:3000";

// ponytail: one sitemap; split by type with generateSitemaps() before it nears 50,000 URLs (SEO-04)
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [dests, cats, biz, combos, posts] = await Promise.all([
    db.destination.findMany({ select: { id: true, slug: true } }),
    db.category.findMany({ select: { id: true, slug: true } }),
    db.business.findMany({ where: { status: "approved" }, select: { slug: true, createdAt: true } }),
    db.business.groupBy({ by: ["destinationId", "categoryId"], where: { status: "approved" }, _count: true }),
    db.post.findMany({ where: visible(), include: { translation: true, translationOf: true } }),
  ]);
  const dSlug = new Map(dests.map((d) => [d.id, d.slug])), cSlug = new Map(cats.map((c) => [c.id, c.slug]));
  return [
    { url: SITE },
    ...dests.map((d) => ({ url: `${SITE}/${d.slug}` })),
    ...combos.filter((c) => c._count >= MIN_INDEXABLE).map((c) => ({ url: `${SITE}/${dSlug.get(c.destinationId)}/${cSlug.get(c.categoryId)}` })),
    { url: `${SITE}/blog` },
    ...posts.map((p) => {
      const o = p.translation ?? p.translationOf; // only a live partner counts
      const live = o && o.status === "published" && o.publishedAt && o.publishedAt <= new Date() ? o : null;
      return { url: `${SITE}/blog/${p.slug}`, lastModified: p.updatedAt, ...(live && { alternates: { languages: { [p.lang]: `${SITE}/blog/${p.slug}`, [live.lang]: `${SITE}/blog/${live.slug}` } } }) };
    }),
    ...biz.map((b) => ({ url: `${SITE}/business/${b.slug}`, lastModified: b.createdAt })),
  ];
}
