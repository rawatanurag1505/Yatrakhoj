// ADM-08: admin-defined redirects, consulted only when a destination, category or listing address would otherwise 404
import { headers } from "next/headers";
import { permanentRedirect } from "next/navigation";
import { db } from "./db";

// same-site paths only, so a redirect can't send visitors to another website
export const isPath = (p: string) => /^\/(?![\/\\])[^\s\\]*$/.test(p) && p.length <= 200;
export async function follow(from: string) {
  const r = await db.redirect.findUnique({ where: { from } });
  if (r) permanentRedirect((await headers()).get("x-lang") === "hi" ? `/hi${r.to}` : r.to);
}

// PROF-01: a new address for a listing. The old one redirects, and earlier redirects are repointed so they never chain.
export async function changeSlug(id: number, raw: string) {
  const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  const b = await db.business.findUnique({ where: { id }, select: { slug: true } });
  if (!b || !slug || slug === b.slug) return "Enter a different address.";
  if (await db.business.findUnique({ where: { slug } })) return "That address is already used.";
  const from = `/business/${b.slug}`, to = `/business/${slug}`;
  await db.$transaction([
    db.business.update({ where: { id }, data: { slug } }),
    db.redirect.deleteMany({ where: { from: to } }), // going back to an earlier address
    db.redirect.updateMany({ where: { to: from }, data: { to } }),
    db.redirect.upsert({ where: { from }, create: { from, to }, update: { to } }),
  ]);
  for (const p of await db.post.findMany({ where: { related: { contains: b.slug } }, select: { id: true, related: true } }))
    await db.post.update({ where: { id: p.id }, data: { related: p.related.split(",").map((s) => (s === b.slug ? slug : s)).join(",") } });
  return null;
}
