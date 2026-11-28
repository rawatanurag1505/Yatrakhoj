import { parseInputs, renderCreative, SIZES, type Size } from "@/lib/creative";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses } from "@/lib/session";
import { imageSigOk } from "@/lib/social";

// PROMO-06: rendered on request from the stored inputs (nothing kept on disk). ?size=feed|story|link&fmt=png|jpg&dl=1
export async function GET(req: Request, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const user = await currentUser(), p = await params, q = new URL(req.url).searchParams;
  // SOC-02: Meta fetches the image itself, so a signed link (lib/social.ts, valid one hour) also opens a generated creative
  const signed = imageSigOk(Number(p.cid), Number(q.get("exp")), q.get("sig"));
  const b = user || signed ? await db.business.findFirst({ where: { id: Number(p.id), ...(signed ? {} : ownBusinesses(user!, "any")) }, include: { destination: true } }) : null;
  const c = b && (await db.campaign.findFirst({ where: { id: Number(p.cid), businessId: b.id, templateId: { not: null }, ...(signed ? { status: "active" } : {}) }, include: { template: true } }));
  if (!b || !c?.template) return new Response("Not found", { status: 404 });
  if (c.status === "removed") return new Response("This creative was taken down by YatraKhoj.", { status: 410 });
  const size = (q.get("size") ?? "feed") as Size, fmt = q.get("fmt") === "jpg" ? "jpg" : "png";
  if (!(size in SIZES)) return new Response("Unknown size", { status: 400 });
  const buf = await renderCreative(b, c.template, parseInputs(c.inputs), size, fmt);
  return new Response(new Uint8Array(buf), { headers: {
    "Content-Type": fmt === "jpg" ? "image/jpeg" : "image/png", "Cache-Control": "private, no-store",
    ...(q.has("dl") && { "Content-Disposition": `attachment; filename="yatrakhoj-${c.code}-${size}.${fmt}"` }),
  } });
}
