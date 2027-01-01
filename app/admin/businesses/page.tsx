import StatusPill from "@/components/StatusPill";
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
  const prev = await db.business.findUnique({ where: { id }, select: { approvedAt: true } });
  // suspend a live listing or reinstate a suspended one; waiting listings are decided under Approvals
  const r = await db.business.updateMany({ where: { id, status: status === "approved" ? "suspended" : "approved" }, data: { status, ...(status === "approved" && !prev?.approvedAt ? { approvedAt: new Date() } : {}) } });
  if (!r.count) return;
  const b = await db.business.findUniqueOrThrow({ where: { id } });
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
    where: { status, ...(scope && { destinationId: { in: scope } }), ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { whatsapp: { contains: q, mode: "insensitive" } }, { owner: { mobile: { contains: q, mode: "insensitive" } } }] }) },
    include: { owner: { select: { mobile: true } }, category: true, destination: true, _count: { select: { enquiries: true } } },
    orderBy: { createdAt: "desc" }, take: 100, // ponytail: first 100 only; add paging when the list outgrows it
  });
  return (
    <main className="space-y-5">
      <PageHeader title="Businesses">
        {!scope && <>
          <Drawer label="Import" title="Import listings" icon={<UploadSimple size={16} />}>
          <p className="mb-4 text-gray-600">Upload a CSV with the columns: name, owner, mobile, category, destination, address, description (optional).</p>
          <form action={importCsv} className="space-y-4"><input type="file" name="file" aria-label="CSV file" accept=".csv,text/csv" required /><button className="btn-primary h-11 w-full">Import</button></form>
        </Drawer>
          <Link href="/sales/listings" className="btn-primary h-10 px-4"><Plus size={16} />Add listing</Link>
        </>}
      </PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Status" className="flex max-w-full overflow-x-auto rounded-xl bg-gray-100 p-1 text-sm">
          {[undefined, ...STATUSES].map((s) => (
            <Link key={s ?? "all"} href={`?${new URLSearchParams({ ...(q && { q }), ...(s && { status: s }) })}`} aria-current={s === status ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 whitespace-nowrap capitalize ${s === status ? "bg-white font-semibold text-pine-900 shadow-sm" : "text-gray-600 hover:text-pine-900"}`}>{s ?? "All"}</Link>
          ))}
        </nav>
        <form className="flex w-full gap-2 sm:w-auto">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={q} aria-label="Name or mobile" placeholder="Name or mobile" className="h-10 min-w-0 flex-1 px-3 text-sm sm:w-64" />
          <button className="btn-ghost h-10 px-4">Search</button>
        </form>
      </div>
      {sp.msg && <p role="status" className="notice">{sp.msg}</p>}
      {!list.length && <p className="border-y border-gray-200 py-10 text-sm text-gray-500">No listings match. Try another status or search.</p>}
      {!!list.length && (
        <section className="border-t-2 border-pine-900 pt-3">
          <h2 className="font-bold text-pine-900">Listings <span className="font-mono text-sm text-gray-500">{list.length}{list.length === 100 && "+"}</span></h2>
          <ul className="divide-y divide-gray-200 text-sm">{list.map((b) => (
            <li key={b.id} className="grid items-center gap-x-5 gap-y-2 py-3 xl:grid-cols-[minmax(0,1fr)_10rem_15rem_auto]">
              <div className="min-w-0"><Link href={`/dashboard/${b.id}`} className="font-semibold text-pine-900 hover:underline">{b.name}</Link>
                <p className="text-gray-600">{b.category.name} · {b.destination.name}</p></div>
              <p className="text-gray-600"><span className="font-mono">{b.owner?.mobile ?? "Unclaimed"}</span><span className="block text-xs">{b._count.enquiries} enquiries</span></p>
              <p className="flex flex-wrap items-center gap-1.5"><StatusPill status={b.status} />
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${b.plan === "free" ? "bg-gray-100 text-gray-600" : "bg-orange-50 text-orange-800"}`}><span className="capitalize">{b.plan}</span>{b.planExpiresAt && ` to ${b.planExpiresAt.toLocaleDateString("en-IN")}`}</span></p>
              <div className="xl:justify-self-end">
                <Drawer label="Manage" ariaLabel={`Manage ${b.name}`} title={b.name}>
                  <div className="space-y-6">
                    <section className="space-y-3">
                      <h3 className="font-bold text-pine-900">Visibility</h3>
                      <div className="flex flex-wrap items-start gap-2">
                        <Act action={setRecommended} fields={{ id: b.id, on: b.recommended ? "0" : "1" }} ask={b.recommended ? "Reason to remove" : "Why recommend?"}>{b.recommended ? "Unrecommend" : "Recommend"}</Act>
                        <Act action={setFeatured} fields={{ id: b.id, on: b.featured ? "0" : "1" }} ask={b.featured ? "Reason to remove" : "Why feature?"}>{b.featured ? "Unfeature" : "Feature"}</Act>
                        {b.status === "approved" && <Act action={setStatus} fields={{ id: b.id, status: "suspended" }} ask="Reason to suspend" tone="danger">Suspend</Act>}
                        {b.status === "suspended" && <Act action={setStatus} fields={{ id: b.id, status: "approved" }} ask="Reason to reinstate" tone="go">Reinstate</Act>}
                      </div>
                      <p className="hint">Each change asks for a reason, which is kept in the audit log.</p>
                    </section>
                    <form action={setPlan} className="grid grid-cols-2 gap-4 border-t border-gray-200 pt-5">
                      <input type="hidden" name="id" value={b.id} />
                      <label className="label">Plan<select name="plan" defaultValue={b.plan} className="input capitalize">{PLANS.map((p) => <option key={p}>{p}</option>)}</select></label>
                      <label className="label">Months<input name="months" type="number" min={1} max={36} defaultValue={12} title="Ignored for free" className="input" /></label>
                      <label className="label col-span-2">Reason for the change<input name="reason" required maxLength={300} className="input" /></label>
                      <button className="btn-ghost col-span-2 h-11">Set plan</button>
                    </form>
                    <form action={setSlug} className="space-y-3 border-t border-gray-200 pt-5"><input type="hidden" name="id" value={b.id} />
                      <label className="label">Page address, after /business/<input name="slug" required maxLength={100} defaultValue={b.slug} className="input" /></label>
                      <button className="btn-ghost h-11 w-full">Change address</button></form>
                    <form action={setSeo} className="space-y-3 border-t border-gray-200 pt-5"><input type="hidden" name="id" value={b.id} />
                      <label className="label">Search result title (optional)<input name="seoTitle" maxLength={70} defaultValue={b.seoTitle ?? ""} className="input" /></label>
                      <label className="label">Search result description (optional)<textarea name="seoDescription" maxLength={170} rows={3} defaultValue={b.seoDescription ?? ""} className="w-full px-3 py-2" /></label>
                      <button className="btn-ghost h-11 w-full">Save search text</button></form>
                  </div>
                </Drawer>
              </div>
            </li>
          ))}</ul>
        </section>
      )}
    </main>
  );
}
