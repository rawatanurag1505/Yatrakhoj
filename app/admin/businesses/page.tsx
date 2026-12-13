import { Plus, UploadSimple } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, reason, requireAdmin, requireAdminFor } from "@/lib/admin";
import { importListings } from "@/lib/listings";
import { changeSlug } from "@/lib/redirects";
import { scopeOf } from "@/lib/roles";
import { endVerification } from "@/lib/verification";
import { db } from "@/lib/db";
import { notifyOwner } from "@/lib/inbox";
import { newExpiry } from "@/lib/payments";
import Act from "../Act";
export const dynamic = "force-dynamic";

const STATUSES = ["pending", "changes", "approved", "rejected", "suspended"];
const PLANS = ["free", "starter", "growth", "business", "premium"];

// VER-11: suspend hides the listing from search and its public page (every public query filters status: "approved")
async function setStatus(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), status = String(fd.get("status")), why = reason(fd);
  if (!["approved", "suspended"].includes(status) || !why) return;
  const b = await db.business.update({ where: { id }, data: { status } });
  if (status === "suspended") await endVerification(id, `Suspended: ${why}`); // VER-09; reinstating doesn't bring the badge back
  // VER-03: the owner hears about every status change, with the reason
  await notifyOwner(id, status === "suspended" ? `${b.name} was suspended: ${why}` : `${b.name} is live again.`, `/dashboard/${id}`);
  await audit(admin.id, status === "suspended" ? "business.suspend" : "business.reinstate", `business:${id}`, why);
  revalidatePath("/admin/businesses");
  revalidatePath(`/business/${b.slug}`);
}

// PAY-13: manual plan change (comp, correction), reason mandatory. Same plan = extend; free clears the expiry.
async function setPlan(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), plan = String(fd.get("plan")), months = Number(fd.get("months")), why = reason(fd);
  if (!PLANS.includes(plan) || !why || (plan !== "free" && !(Number.isInteger(months) && months >= 1 && months <= 36))) return;
  const before = await db.business.findUnique({ where: { id }, select: { plan: true, planExpiresAt: true } });
  if (!before) return;
  const planExpiresAt = plan === "free" ? null : newExpiry(before, before.plan === plan ? "renewal" : "new", months);
  await db.business.update({ where: { id }, data: { plan, planExpiresAt, remindersSent: "" } });
  await audit(admin.id, "business.plan", `business:${id}`, `${before.plan} -> ${plan}${planExpiresAt ? ` until ${planExpiresAt.toISOString().slice(0, 10)}` : ""}: ${why}`);
  revalidatePath("/admin/businesses");
}

// FEAT-01/03/04: Recommended is an editorial flag, set with a reason that goes to the audit log
async function setRecommended(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), on = fd.get("on") === "1", why = reason(fd);
  if (!why) return;
  const b = await db.business.update({ where: { id }, data: { recommended: on } });
  await audit(admin.id, on ? "business.recommend" : "business.unrecommend", `business:${id}`, why);
  revalidatePath("/admin/businesses");
  revalidatePath(`/business/${b.slug}`);
}

async function setSlug(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), slug = String(fd.get("slug") ?? "");
  const err = await changeSlug(id, slug);
  if (!err) await audit(admin.id, "business.slug", `business:${id}`, slug);
  redirect(`/admin/businesses?msg=${encodeURIComponent(err ?? "Page address changed. The old one redirects.")}`);
}

// FEAT-01/04: an admin flag, with the reason in the audit log
async function setFeatured(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), on = fd.get("on") === "1", why = reason(fd);
  if (!why) return;
  const b = await db.business.update({ where: { id }, data: { featured: on } });
  await audit(admin.id, on ? "business.feature" : "business.unfeature", `business:${id}`, why);
  revalidatePath("/admin/businesses");
  revalidatePath(`/business/${b.slug}`);
}

// ADM-08: what search engines see for this profile; empty falls back to the automatic text
async function setSeo(fd: FormData) {
  "use server";
  const id = Number(fd.get("id")), admin = await requireAdminFor("businesses", id), t = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max) || null;
  const b = await db.business.update({ where: { id }, data: { seoTitle: t("seoTitle", 70), seoDescription: t("seoDescription", 170) } });
  await audit(admin.id, "business.seo", `business:${id}`);
  revalidatePath(`/business/${b.slug}`);
  revalidatePath("/admin/businesses");
}

// BIZ-09: not offered to destination-limited roles, since a file can name any destination
async function importCsv(fd: FormData) {
  "use server";
  const admin = await requireAdmin("businesses"), file = fd.get("file");
  if (scopeOf(admin) || !(file instanceof File) || !file.size || file.size > 500_000) return;
  const r = await importListings(await file.text());
  await audit(admin.id, "business.import", "business:csv", `${r.added} added, ${r.skipped.length} skipped`);
  redirect(`/admin/businesses?msg=${encodeURIComponent(`${r.added} listing(s) added for approval.${r.skipped.length ? ` Skipped ${r.skipped.length}: ${r.skipped.slice(0, 15).join("; ")}` : ""}`)}`);
}

export default async function Businesses({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; msg?: string }> }) {
  const scope = scopeOf(await requireAdmin("businesses"));
  const sp = await searchParams, q = (sp.q ?? "").trim(), status = STATUSES.includes(sp.status ?? "") ? sp.status : undefined;
  const list = await db.business.findMany({
    where: { status, ...(scope && { destinationId: { in: scope } }), ...(q && { OR: [{ name: { contains: q } }, { whatsapp: { contains: q } }, { owner: { mobile: { contains: q } } }] }) },
    include: { owner: { select: { mobile: true } }, category: true, destination: true, _count: { select: { enquiries: true } } },
    orderBy: { createdAt: "desc" }, take: 100, // ponytail: first 100 only; add paging when the list outgrows it
  });
  const i = "h-9 px-3 text-sm";
  return (
    <main className="space-y-3">
      <PageHeader title="Businesses">
        {!scope && <>
          <Drawer label="Import" title="Import listings" icon={<UploadSimple size={16} />}>
          <p className="mb-4 text-gray-600">Upload a CSV with the columns: name, owner, mobile, category, destination, address, description (optional).</p>
          <form action={importCsv} className="space-y-4"><input type="file" name="file" aria-label="CSV file" accept=".csv,text/csv" required /><button className="btn-primary h-11 w-full">Import</button></form>
        </Drawer>
          <Link href="/sales/listings" className="btn-primary h-10 px-4"><Plus size={16} />Add listing</Link>
        </>}
      </PageHeader>
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} aria-label="Name or mobile" placeholder="Name or mobile" className={`${i} flex-1`} />
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className={i}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn h-9 bg-gray-900 px-4 text-white">Filter</button>
      </form>
      {sp.msg && <p role="status" className="notice">{sp.msg}</p>}
      <p className="text-sm text-gray-600">{list.length} shown</p>
      {list.map((b) => (
        <div key={b.id} className="space-y-2 rounded-2xl border border-gray-200/80 bg-white p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <div><Link href={`/dashboard/${b.id}`} className="font-semibold underline">{b.name}</Link>
              <p className="text-sm text-gray-600">{b.category.name} · {b.destination.name} · owner {b.owner?.mobile ?? "unclaimed"} · {b._count.enquiries} enquiries</p></div>
            <p className="text-sm"><span className="rounded bg-gray-100 px-2 py-0.5">{b.status}</span> <span className="rounded bg-amber-50 px-2 py-0.5">{b.plan}{b.planExpiresAt && ` until ${b.planExpiresAt.toLocaleDateString("en-IN")}`}</span></p>
          </div>
          <details className="text-sm"><summary className="w-fit cursor-pointer py-1 font-semibold text-pine-800">Manage<span className="sr-only"> {b.name}</span></summary>
          <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-3">
            {b.status === "approved" && <Act action={setStatus} fields={{ id: b.id, status: "suspended" }} ask="Reason to suspend" className="bg-red-600">Suspend</Act>}
            {b.status === "suspended" && <Act action={setStatus} fields={{ id: b.id, status: "approved" }} ask="Reason to reinstate" className="bg-green-700">Reinstate</Act>}
            <Act action={setRecommended} fields={{ id: b.id, on: b.recommended ? "0" : "1" }} ask={b.recommended ? "Reason to remove" : "Why recommend?"} className={b.recommended ? "bg-gray-600" : "bg-pine-700"}>{b.recommended ? "Unrecommend" : "Recommend"}</Act>
            <Act action={setFeatured} fields={{ id: b.id, on: b.featured ? "0" : "1" }} ask={b.featured ? "Reason to remove" : "Why feature?"} className={b.featured ? "bg-gray-600" : "bg-pine-700"}>{b.featured ? "Unfeature" : "Feature"}</Act>
            <form action={setPlan} className="flex flex-wrap gap-1">
              <input type="hidden" name="id" value={b.id} />
              <select name="plan" defaultValue={b.plan} aria-label="Plan" className={i}>{PLANS.map((p) => <option key={p}>{p}</option>)}</select>
              <input name="months" type="number" aria-label="Months" min={1} max={36} defaultValue={12} title="Months (ignored for free)" className={`${i} w-16`} />
              <input name="reason" required maxLength={300} aria-label="Reason for plan change" placeholder="Reason for plan change" className={`${i} w-44`} />
              <button className="btn h-9 bg-gray-800 px-4 text-white hover:bg-gray-700">Set plan</button>
            </form>
          </div>
          <details className="text-sm"><summary className="cursor-pointer text-gray-600">Page address</summary>
            <form action={setSlug} className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="id" value={b.id} /><span className="text-gray-500">/business/</span>
              <input name="slug" required maxLength={100} defaultValue={b.slug} aria-label="Page address" className={`${i} flex-1`} /><button className="btn h-9 bg-gray-700 px-3 text-white">Change</button></form></details>
          <details className="text-sm"><summary className="cursor-pointer text-gray-600">Search engine text</summary>
            <form action={setSeo} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="id" value={b.id} />
              <input name="seoTitle" maxLength={70} defaultValue={b.seoTitle ?? ""} placeholder="Page title (optional)" aria-label="SEO title" className={`${i} w-64`} />
              <input name="seoDescription" maxLength={170} defaultValue={b.seoDescription ?? ""} placeholder="Description (optional)" aria-label="SEO description" className={`${i} flex-1`} />
              <button className="btn h-9 bg-gray-700 px-3 text-white">Save</button></form></details>
          </div>
          </details>
        </div>
      ))}
    </main>
  );
}
