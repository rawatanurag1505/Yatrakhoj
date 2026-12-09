import { revalidatePath } from "next/cache";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { decideClaim } from "@/lib/claim";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/photos";
import { recomputeRating } from "@/lib/reviews";
import Act from "../Act";
export const dynamic = "force-dynamic";

async function setStatus(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), status = String(fd.get("status")), id = Number(fd.get("id"));
  if (!["approved", "rejected"].includes(status)) return;
  await db.business.update({ where: { id }, data: { status } });
  await audit(admin.id, `business.${status === "approved" ? "approve" : "reject"}`, `business:${id}`);
  revalidatePath("/admin/approvals");
}

// REV-07/08: publish or reject held and reported reviews; reports are cleared either way
async function moderateReview(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), status = String(fd.get("status"));
  if (!["published", "rejected"].includes(status)) return;
  const r = await db.review.update({ where: { id: Number(fd.get("id")) }, data: { status, reports: 0, holdReason: null } });
  await recomputeRating(r.businessId);
  await audit(admin.id, `review.${status === "published" ? "publish" : "reject"}`, `review:${r.id}`, `business:${r.businessId}`);
  revalidatePath("/admin/approvals");
}

// BIZ-11: public claims; the claimant already proved the listed number by OTP
async function claim(fd: FormData) {
  "use server";
  const admin = await requireAdmin(), id = Number(fd.get("id")), approve = fd.get("ok") === "1";
  if (await decideClaim(id, Number(fd.get("user")), approve)) await audit(admin.id, `business.claim_${approve ? "approve" : "reject"}`, `business:${id}`, approve ? undefined : reason(fd));
  revalidatePath("/admin/approvals");
}

export default async function Approvals() {
  await requireAdmin();
  const [list, reviews, claims] = await Promise.all([
    db.business.findMany({ where: { status: "pending" }, include: { category: true, destination: true, photos: { orderBy: { position: "asc" } } } }),
    db.review.findMany({ where: { OR: [{ status: "pending" }, { reports: { gt: 0 } }] }, include: { business: true }, orderBy: { reports: "desc" } }),
    db.business.findMany({ where: { ownerId: null, claimById: { not: null } }, include: { destination: true }, orderBy: { claimAt: "asc" } }),
  ]);
  const claimants = new Map((await db.user.findMany({ where: { id: { in: claims.map((c) => c.claimById!) } }, select: { id: true, mobile: true, name: true } })).map((u) => [u.id, u]));
  return (
    <main className="space-y-3">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Pending approvals ({list.length})</h1>
      {list.map((b) => (
        <div key={b.id} className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-4">
          <div><b>{b.name}</b><p className="text-sm">{b.category.name} · {b.destination.name} · {b.whatsapp}</p><a className="text-xs underline" href={`/dashboard/${b.id}`}>dashboard</a>
            {/* MEDIA-07: new businesses' photos are checked here, before the listing goes live */}
            <div className="mt-1 flex gap-1">{b.photos.map((p) => <img key={p.id} src={photoUrl(p.file, true)} alt={p.alt} className="h-12 w-16 rounded object-cover" />)}</div></div>
          <div className="flex gap-2">
            <Act action={setStatus} fields={{ id: b.id, status: "approved" }} className="bg-green-700">Approve</Act>
            <Act action={setStatus} fields={{ id: b.id, status: "rejected" }} className="bg-red-600">Reject</Act></div>
        </div>
      ))}
      <h2 className="pt-4 text-xl font-bold">Ownership claims ({claims.length})</h2>
      {claims.map((b) => { const u = claimants.get(b.claimById!); return (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-4">
          <div><b>{b.name}</b><p className="text-sm">{b.destination.name} · listed {b.whatsapp}{b.phone && ` / ${b.phone}`}</p>
            <p className="text-sm">Claimed by {u?.name ?? "—"} ({u?.mobile}), signed in by OTP with the listed number · {b.claimAt?.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            <a className="text-xs underline" href={`/business/${b.slug}`}>listing</a></div>
          <div className="flex gap-2">
            <Act action={claim} fields={{ id: b.id, user: b.claimById!, ok: 1 }} className="bg-green-700">Approve</Act>
            <Act action={claim} fields={{ id: b.id, user: b.claimById!, ok: 0 }} ask="Reason" className="bg-red-600">Reject</Act></div>
        </div>); })}
      <h2 className="pt-4 text-xl font-bold">Reviews to check ({reviews.length})</h2>
      {reviews.map((r) => (
        <div key={r.id} className="space-y-1 rounded-2xl border border-gray-200/80 bg-white p-4">
          <p className="text-sm"><b>{r.business.name}</b> · {r.rating}★ · {r.status}{r.holdReason && ` · held: ${r.holdReason}`}{r.reports > 0 && ` · ${r.reports} report(s)`}</p>
          <p className="text-sm">{r.text}</p>
          {r.photos && <div className="flex gap-1">{r.photos.split(",").map((f) => <a key={f} href={photoUrl(f)} target="_blank"><img src={photoUrl(f, true)} alt="Review photo" className="h-16 w-20 rounded object-cover" /></a>)}</div>}
          <div className="flex gap-2">
            <Act action={moderateReview} fields={{ id: r.id, status: "published" }} className="bg-green-700">Publish</Act>
            <Act action={moderateReview} fields={{ id: r.id, status: "rejected" }} className="bg-red-600">Reject</Act></div>
        </div>
      ))}
    </main>
  );
}
