import { revalidatePath } from "next/cache";
import { audit, reason, requireAdmin, requireAdminFor } from "@/lib/admin";
import { scopeOf } from "@/lib/roles";
import { decideClaim } from "@/lib/claim";
import { approveChange, FIELDS, parseFields, rejectChange } from "@/lib/changes";
import { db } from "@/lib/db";
import { notifyOwner, notifyUsers } from "@/lib/inbox";
import { removePhoto } from "@/lib/media";
import { openReports, resolveReports } from "@/lib/reports";
import { duplicatesOf } from "@/lib/listings";
import { photoUrl } from "@/lib/photos";
import { recomputeRating } from "@/lib/reviews";
import Act from "../Act";
export const dynamic = "force-dynamic";

async function setStatus(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id), status = String(fd.get("status"));
  if (!["approved", "rejected"].includes(status)) return;
  const b = await db.business.update({ where: { id }, data: { status } });
  await notifyOwner(id, status === "approved" ? `${b.name} is approved and live.` : `${b.name} wasn't approved.`, `/dashboard/${id}`);
  await audit(admin.id, `business.${status === "approved" ? "approve" : "reject"}`, `business:${id}`);
  revalidatePath("/admin/approvals");
}

// REV-07/08: publish or reject held and reported reviews; reports are cleared either way
async function moderateReview(fd: FormData) {
  "use server";
  const rid = Number(fd.get("id")), target = await db.review.findUnique({ where: { id: rid }, select: { businessId: true } });
  if (!target) return;
  const admin = await requireAdminFor("approvals", target.businessId), status = String(fd.get("status"));
  if (!["published", "rejected"].includes(status)) return;
  const r = await db.review.update({ where: { id: Number(fd.get("id")) }, data: { status, reports: 0, holdReason: null } });
  await recomputeRating(r.businessId);
  await audit(admin.id, `review.${status === "published" ? "publish" : "reject"}`, `review:${r.id}`, `business:${r.businessId}`);
  revalidatePath("/admin/approvals");
}

// BIZ-11: public claims; the claimant already proved the listed number by OTP
async function claim(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id), approve = fd.get("ok") === "1";
  const claimant = Number(fd.get("user"));
  if (await decideClaim(id, claimant, approve)) await notifyUsers([claimant], approve ? "Your ownership claim was approved." : "Your ownership claim wasn't approved.", approve ? `/dashboard/${id}` : "/dashboard");
  else return;
  await audit(admin.id, `business.claim_${approve ? "approve" : "reject"}`, `business:${id}`, approve ? undefined : reason(fd));
  revalidatePath("/admin/approvals");
}

// DASH-05: sensitive edits to live listings
async function decideChange(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id);
  if (fd.get("ok") === "1") {
    const err = await approveChange(id);
    await audit(admin.id, "business.change_approve", `business:${id}`, err ?? undefined);
  } else {
    const why = reason(fd);
    if (!why) return;
    await rejectChange(id, why);
    await audit(admin.id, "business.change_reject", `business:${id}`, why);
  }
  revalidatePath("/admin/approvals");
}

const LABEL: Record<string, string> = { name: "Name", categoryId: "Category", phone: "Phone", whatsapp: "WhatsApp", address: "Address", lat: "Latitude", lng: "Longitude" };

// send a new listing back to its owner with what needs fixing
async function requestChanges(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id), why = reason(fd);
  if (!why) return;
  const r = await db.business.updateMany({ where: { id, status: "pending" }, data: { status: "changes", reviewNote: why } });
  if (!r.count) return;
  await notifyOwner(id, `Please update your listing: ${why}`, `/dashboard/${id}`);
  await audit(admin.id, "business.request_changes", `business:${id}`, why);
  revalidatePath("/admin/approvals");
}

// PROF-08 / MEDIA-08: dismiss a group of reports, or take the reported photo down
async function handleReport(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id), photo = Number(fd.get("photo")) || null;
  if (fd.get("remove") === "1" && photo) await removePhoto({ ...admin, isAdmin: true }, id, photo);
  await resolveReports(id, photo);
  await audit(admin.id, fd.get("remove") === "1" ? "report.remove_photo" : "report.dismiss", `business:${id}`, photo ? `photo:${photo}` : undefined);
  revalidatePath("/admin/approvals");
}

export default async function Approvals() {
  const scope = scopeOf(await requireAdmin("approvals")), here = scope ? { destinationId: { in: scope } } : {};
  const [list, reviews, claims, changes, cats] = await Promise.all([
    db.business.findMany({ where: { status: "pending", ...here }, include: { category: true, destination: true, photos: { orderBy: { position: "asc" } } } }),
    db.review.findMany({ where: { business: here, OR: [{ status: "pending" }, { reports: { gt: 0 } }] }, include: { business: true }, orderBy: { reports: "desc" } }),
    db.business.findMany({ where: { ownerId: null, claimById: { not: null }, ...here }, include: { destination: true }, orderBy: { claimAt: "asc" } }),
    db.businessChange.findMany({ where: { status: "pending", business: here }, include: { business: true }, orderBy: { updatedAt: "asc" } }),
    db.category.findMany({ select: { id: true, name: true } }),
  ]);
  const mine = scope && new Set((await db.business.findMany({ where: here, select: { id: true } })).map((b) => b.id));
  const reports = (await openReports()).filter((r) => !mine || mine.has(r.businessId));
  const dups = new Map(await Promise.all(list.map(async (b) => [b.id, await duplicatesOf(b)] as const))); // BIZ-10
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const claimants = new Map((await db.user.findMany({ where: { id: { in: claims.map((c) => c.claimById!) } }, select: { id: true, mobile: true, name: true } })).map((u) => [u.id, u]));
  return (
    <main className="space-y-3">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Pending approvals ({list.length})</h1>
      {list.map((b) => (
        <div key={b.id} className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-4">
          <div><b>{b.name}</b><p className="text-sm">{b.category.name} · {b.destination.name} · {b.whatsapp}</p><a className="text-xs underline" href={`/dashboard/${b.id}`}>dashboard</a>
            {!!dups.get(b.id)?.length && <p className="text-xs font-bold text-red-700">Possible duplicate of {dups.get(b.id)!.map((d, i) => <a key={d.id} href={`/dashboard/${d.id}`} className="underline">{i > 0 && ", "}{d.name}</a>)}</p>}
            {/* MEDIA-07: new businesses' photos are checked here, before the listing goes live */}
            <div className="mt-1 flex gap-1">{b.photos.map((p) => <img key={p.id} src={photoUrl(p.file, true)} alt={p.alt} className="h-12 w-16 rounded object-cover" />)}</div></div>
          <div className="flex gap-2">
            <Act action={setStatus} fields={{ id: b.id, status: "approved" }} className="bg-green-700">Approve</Act>
            <Act action={setStatus} fields={{ id: b.id, status: "rejected" }} className="bg-red-600">Reject</Act>
            <Act action={requestChanges} fields={{ id: b.id }} ask="What should they change?" className="bg-gray-600">Request changes</Act></div>
        </div>
      ))}
      <h2 className="pt-4 text-xl font-bold">Reports ({reports.length})</h2>
      {reports.map((r) => (
        <div key={`${r.businessId}:${r.photoId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
          <div className="flex items-center gap-3">{r.photo && <img src={photoUrl(r.photo, true)} alt="Reported photo" className="h-14 w-20 rounded object-cover" />}
            <div><a className="font-bold underline" href={`/business/${r.slug}`}>{r.name}</a> · {r.photoId ? "photo" : "listing"} · {r.count} report(s)
              <p className="text-gray-600">{Object.entries(r.reasons).map(([k, n]) => `${k} (${n})`).join(", ")}</p>
              {r.notes.slice(0, 3).map((n, i) => <p key={i} className="text-gray-500">“{n}”</p>)}</div></div>
          <div className="flex flex-wrap gap-2">
            {r.photoId && <Act action={handleReport} fields={{ id: r.businessId, photo: r.photoId, remove: 1 }} className="bg-red-600">Remove photo</Act>}
            <Act action={handleReport} fields={{ id: r.businessId, photo: r.photoId ?? "", remove: 0 }} className="bg-gray-600">Dismiss</Act></div>
        </div>
      ))}
      <h2 className="pt-4 text-xl font-bold">Edited listings ({changes.length})</h2>
      {changes.map((c) => { const p = parseFields(c.fields) as Record<string, unknown>, b = c.business as unknown as Record<string, unknown>, show = (k: string, v: unknown) => (k === "categoryId" ? catName.get(Number(v)) : v) ?? "none"; return (
        <div key={c.id} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
          <p><a className="font-bold underline" href={`/dashboard/${c.businessId}`}>{c.business.name}</a></p>
          <ul className="space-y-1">{FIELDS.filter((k) => k in p).map((k) => <li key={k}><span className="text-gray-500">{LABEL[k]}:</span> <s className="text-gray-400">{String(show(k, b[k]))}</s> → <b>{String(show(k, p[k]))}</b></li>)}</ul>
          <div className="flex flex-wrap gap-2"><Act action={decideChange} fields={{ id: c.businessId, ok: 1 }} className="bg-green-700">Approve</Act>
            <Act action={decideChange} fields={{ id: c.businessId, ok: 0 }} ask="Reason shown to the owner" className="bg-red-600">Reject</Act></div>
        </div>); })}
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
