import { redirect } from "next/navigation";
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
import { numberProven } from "@/lib/proven";
import { photoUrl } from "@/lib/photos";
import { recomputeRating } from "@/lib/reviews";
import Act from "../Act";
export const dynamic = "force-dynamic";

async function setStatus(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id), status = String(fd.get("status"));
  const why = status === "rejected" ? reason(fd) : null; // VER-02: a rejection says why
  if (!["approved", "rejected"].includes(status) || why === "") return;
  const b = await db.business.update({ where: { id }, data: { status, reviewNote: why, reviewStartedAt: null } });
  await notifyOwner(id, status === "approved" ? `${b.name} is approved and live.` : `${b.name} wasn't approved: ${why}`, `/dashboard/${id}`);
  await audit(admin.id, `business.${status === "approved" ? "approve" : "reject"}`, `business:${id}`, why ?? undefined);
  revalidatePath("/admin/approvals");
}

// VER-01: says who is on it, and tells the owner it is being looked at
async function startReview(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("approvals", id);
  const r = await db.business.updateMany({ where: { id, status: "pending", reviewStartedAt: null }, data: { reviewStartedAt: new Date() } });
  if (!r.count) return;
  await notifyOwner(id, "Our team has started reviewing your listing.", `/dashboard/${id}`);
  await audit(admin.id, "business.review_start", `business:${id}`);
  revalidatePath("/admin/approvals");
}

// ADM-03: the same decision on every ticked row; each row is permission-checked on its own, for destination-limited roles
async function bulkReviews(fd: FormData) {
  "use server";
  const status = String(fd.get("status"));
  if (status === "rejected" && !reason(fd)) redirect("/admin/approvals?msg=Give+a+reason+to+reject+reviews.");
  for (const id of fd.getAll("ids")) {
    const one = new FormData();
    one.set("id", String(id)); one.set("status", status); one.set("reason", String(fd.get("reason") ?? ""));
    await moderateReview(one);
  }
}

async function bulkDismiss(fd: FormData) {
  "use server";
  for (const key of fd.getAll("ids")) {
    const [id, photo] = String(key).split(":"), one = new FormData();
    one.set("id", id); one.set("photo", photo); one.set("remove", "0");
    await handleReport(one);
  }
}

// ADM-03: how long something has waited, red past the 48-hour target
function Waiting({ since }: { since: Date }) {
  const h = Math.floor((Date.now() - since.getTime()) / 3600_000);
  return <span className={`text-xs ${h >= 48 ? "font-bold text-red-700" : "text-gray-500"}`}>waiting {h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`}{h >= 48 && " (overdue)"}</span>;
}

// REV-07/08: publish or reject held and reported reviews; reports are cleared either way
async function moderateReview(fd: FormData) {
  "use server";
  const rid = Number(fd.get("id")), target = await db.review.findUnique({ where: { id: rid }, select: { businessId: true } });
  if (!target) return;
  const admin = await requireAdminFor("approvals", target.businessId), status = String(fd.get("status"));
  const why = status === "rejected" ? reason(fd) : null;
  if (!["published", "rejected"].includes(status) || why === "") return;
  const r = await db.review.update({ where: { id: rid }, data: { status, reports: 0, reportNote: "", holdReason: null, removeReason: why } });
  if (why) await notifyUsers([r.userId], `Your review wasn't published: ${why}`, "/account");
  await recomputeRating(r.businessId);
  await audit(admin.id, `review.${status === "published" ? "publish" : "reject"}`, `review:${r.id}`, `business:${r.businessId}${why ? ` · ${why}` : ""}`);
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
  if (fd.get("remove") === "1" && photo && !(await removePhoto({ ...admin, isAdmin: true }, id, photo, reason(fd))).ok) return;
  await resolveReports(id, photo);
  await audit(admin.id, fd.get("remove") === "1" ? "report.remove_photo" : "report.dismiss", `business:${id}`, photo ? `photo:${photo}` : undefined);
  revalidatePath("/admin/approvals");
}

export default async function Approvals({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const scope = scopeOf(await requireAdmin("approvals")), here = scope ? { destinationId: { in: scope } } : {};
  const [list, reviews, claims, changes, cats] = await Promise.all([
    db.business.findMany({ where: { status: "pending", ...here }, orderBy: { submittedAt: "asc" }, include: { category: true, destination: true, owner: { select: { mobile: true } }, photos: { orderBy: { position: "asc" } } } }),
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
      {msg && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{msg}</p>}
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">Pending approvals ({list.length})</h1>
      {list.map((b) => (
        <div key={b.id} className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-4">
          <div><b>{b.name}</b><p className="text-sm">{b.category.name} · {b.destination.name} · {b.whatsapp}</p><p className="text-sm text-gray-600">{b.address}</p><a className="text-xs underline" href={`/dashboard/${b.id}`}>dashboard</a>
            {b.lat != null && <a className="ml-3 text-xs underline" target="_blank" rel="noopener" href={`https://www.openstreetmap.org/?mlat=${b.lat}&mlon=${b.lng}#map=16/${b.lat}/${b.lng}`}>map pin</a>}
            <span className="ml-3"><Waiting since={b.submittedAt} />{b.reviewStartedAt && <span className="ml-2 text-xs font-bold text-pine-700">under review</span>}</span>
            {!numberProven(b, b.owner?.mobile) && <p className="text-xs font-bold text-orange-700">WhatsApp number not confirmed by the owner</p>}
            {!!dups.get(b.id)?.length && <p className="text-xs font-bold text-red-700">Possible duplicate of {dups.get(b.id)!.map((d, i) => <a key={d.id} href={`/dashboard/${d.id}`} className="underline">{i > 0 && ", "}{d.name}</a>)}</p>}
            {/* MEDIA-07: new businesses' photos are checked here, before the listing goes live */}
            <div className="mt-1 flex gap-1">{b.photos.map((p) => <img key={p.id} src={photoUrl(p.file, true)} alt={p.alt} className="h-12 w-16 rounded object-cover" />)}</div></div>
          <div className="flex gap-2">
            {!b.reviewStartedAt && <Act action={startReview} fields={{ id: b.id }} className="bg-pine-700">Start review</Act>}
            <Act action={setStatus} fields={{ id: b.id, status: "approved" }} className="bg-green-700">Approve</Act>
            <Act action={setStatus} fields={{ id: b.id, status: "rejected" }} ask="Why? The owner sees this" className="bg-red-600">Reject</Act>
            <Act action={requestChanges} fields={{ id: b.id }} ask="What should they change?" className="bg-gray-600">Request changes</Act></div>
        </div>
      ))}
      <h2 className="pt-4 text-xl font-bold">Reports ({reports.length})</h2>
      {reports.length > 1 && <form id="bulk-reports" action={bulkDismiss}><button className="btn h-9 bg-gray-600 px-3 text-sm text-white">Dismiss ticked</button></form>}
      {reports.map((r) => (
        <div key={`${r.businessId}:${r.photoId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
          <div className="flex items-center gap-3">{reports.length > 1 && <input type="checkbox" form="bulk-reports" name="ids" value={`${r.businessId}:${r.photoId ?? ""}`} aria-label={`Select report on ${r.name}`} />}{r.photo && <img src={photoUrl(r.photo, true)} alt="Reported photo" className="h-14 w-20 rounded object-cover" />}
            <div><a className="font-bold underline" href={`/business/${r.slug}`}>{r.name}</a> · {r.photoId ? "photo" : "listing"} · {r.count} report(s) · <Waiting since={r.since} />
              <p className="text-gray-600">{Object.entries(r.reasons).map(([k, n]) => `${k} (${n})`).join(", ")}</p>
              {r.notes.slice(0, 3).map((n, i) => <p key={i} className="text-gray-500">“{n}”</p>)}</div></div>
          <div className="flex flex-wrap gap-2">
            {r.photoId && <Act action={handleReport} fields={{ id: r.businessId, photo: r.photoId, remove: 1 }} ask="Why? The owner sees this" className="bg-red-600">Remove photo</Act>}
            <Act action={handleReport} fields={{ id: r.businessId, photo: r.photoId ?? "", remove: 0 }} className="bg-gray-600">Dismiss</Act></div>
        </div>
      ))}
      <h2 className="pt-4 text-xl font-bold">Edited listings ({changes.length})</h2>
      {changes.map((c) => { const p = parseFields(c.fields) as Record<string, unknown>, b = c.business as unknown as Record<string, unknown>, show = (k: string, v: unknown) => (k === "categoryId" ? catName.get(Number(v)) : v) ?? "none"; return (
        <div key={c.id} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
          <p><a className="font-bold underline" href={`/dashboard/${c.businessId}`}>{c.business.name}</a> · <Waiting since={c.updatedAt} /></p>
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
      {reviews.length > 1 && <form id="bulk-reviews" action={bulkReviews} className="flex gap-2">
        <select name="status" aria-label="What to do with ticked reviews" className="h-9 px-2 text-sm"><option value="published">Publish</option><option value="rejected">Reject</option></select>
        <input name="reason" maxLength={300} placeholder="Reason, needed to reject" aria-label="Reason" className="h-9 w-56 px-3 text-sm" />
        <button className="btn h-9 bg-gray-800 px-3 text-sm text-white">Apply to ticked</button></form>}
      {reviews.map((r) => (
        <div key={r.id} className="space-y-1 rounded-2xl border border-gray-200/80 bg-white p-4">
          <p className="text-sm">{reviews.length > 1 && <input type="checkbox" form="bulk-reviews" name="ids" value={r.id} aria-label={`Select review of ${r.business.name}`} className="mr-2" />}<b>{r.business.name}</b> · <Waiting since={r.updatedAt} /> · {r.rating}★ · {r.status}{r.holdReason && ` · held: ${r.holdReason}`}{r.reports > 0 && ` · ${r.reports} report(s)${r.reportNote && `: ${r.reportNote}`}`}</p>
          <p className="text-sm">{r.text}</p>
          {r.photos && <div className="flex gap-1">{r.photos.split(",").map((f) => <a key={f} href={photoUrl(f)} target="_blank"><img src={photoUrl(f, true)} alt="Review photo" className="h-16 w-20 rounded object-cover" /></a>)}</div>}
          <div className="flex gap-2">
            <Act action={moderateReview} fields={{ id: r.id, status: "published" }} className="bg-green-700">Publish</Act>
            <Act action={moderateReview} fields={{ id: r.id, status: "rejected" }} ask="Why? The reviewer sees this" className="bg-red-600">Reject</Act></div>
        </div>
      ))}
    </main>
  );
}
