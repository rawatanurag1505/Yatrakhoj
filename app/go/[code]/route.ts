import { NextResponse } from "next/server";
import { CMP_COOKIE, CMP_DAYS, isBot, record } from "@/lib/analytics";
import { analyticsOn } from "@/lib/consent";
import { db } from "@/lib/db";
import { visitor } from "@/lib/session";

// TRK-01/03/07: /go/<code> → profile or destination page with UTM tags; a live link records the click and starts attribution.
// Paused, archived or expired links still land on the profile, untracked.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await db.campaign.findUnique({ where: { code: (await params).code }, include: { business: { select: { slug: true, status: true, destination: { select: { slug: true } } } } } });
  if (!c || c.business.status !== "approved") return NextResponse.redirect(new URL("/", req.url));
  const live = c.status === "active" && (!c.expiresAt || c.expiresAt > new Date());
  const url = new URL(live && c.target === "destination" ? `/${c.business.destination.slug}` : `/business/${c.business.slug}`, req.url);
  if (!live) return NextResponse.redirect(url);
  url.search = new URLSearchParams({ utm_source: "campaign", utm_medium: "link", utm_campaign: c.code }).toString();
  if (!(await analyticsOn())) return NextResponse.redirect(url); // opt-in: no consent, no click row and no attribution cookie
  const who = await visitor(req);
  await record([{ type: "link_click", businessId: c.businessId, campaignId: c.id, source: "campaign" }], who);
  if (!isBot(who.ua) && !who.isAdmin && !who.teamOf.has(c.businessId))
    who.jar.set(CMP_COOKIE, `${c.id}.${Date.now()}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: CMP_DAYS * 86400 });
  return NextResponse.redirect(url);
}
