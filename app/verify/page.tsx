import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin, requireVerifier } from "@/lib/admin";
import { db } from "@/lib/db";
import { requiredDocs, RETENTION } from "@/lib/verification";
export const dynamic = "force-dynamic";

const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

// VER-05: required documents per category, one per line (admin only)
async function setDocs(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), id = Number(fd.get("id"));
  const docs = String(fd.get("docs") ?? "").split("\n").map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 10).join("\n");
  await db.category.update({ where: { id }, data: { docs } });
  await audit(admin.id, "verify.docs", `category:${id}`, docs.replaceAll("\n", "; ") || "(default)");
  revalidatePath("/verify");
}

export default async function Queue() {
  const u = await requireVerifier(), now = new Date(), soon = new Date(now.getTime() + 30 * 86400_000);
  const [pending, due, recent, cats] = await Promise.all([
    db.business.findMany({ where: { verifyDocs: { some: { status: "pending", file: { not: null } } } }, include: { destination: true, category: true, verifyDocs: { where: { status: "pending" }, select: { createdAt: true }, orderBy: { createdAt: "asc" } } } }),
    db.business.findMany({ where: { verifiedUntil: { gt: now, lte: soon } }, orderBy: { verifiedUntil: "asc" } }),
    db.verification.findMany({ orderBy: { grantedAt: "desc" }, take: 10, include: { business: true } }),
    u.isAdmin ? db.category.findMany({ orderBy: { name: "asc" } }) : [],
  ]);
  pending.sort((a, b) => a.verifyDocs[0].createdAt.getTime() - b.verifyDocs[0].createdAt.getTime()); // oldest waiting first
  const head = "font-bold text-pine-900", count = "font-mono text-sm text-gray-500", row = "flex flex-wrap items-center justify-between gap-3 py-3", none = "border-b border-gray-200 py-6 text-gray-500";
  return (
    <main className="space-y-6 text-sm">
      <PageHeader title="Verification" sub="Check the documents businesses send in, and renew badges before they lapse." />
      <section className="border-t-2 border-pine-900 pt-3"><h2 className={head}>Documents waiting <span className={count}>{pending.length}</span></h2>
        {pending.length ? <ul className="divide-y divide-gray-200">{pending.map((b) => (
          <li key={b.id} className={row}>
            <div><p className="font-semibold text-pine-900">{b.name}</p><p className="text-gray-600">{b.category.name} · {b.destination.name} · <span className="capitalize">{b.status}</span> · {b.verifyDocs.length} to review, oldest {day(b.verifyDocs[0].createdAt)}</p></div>
            <Link href={`/verify/${b.id}`} className="btn-primary h-10 px-4">Review<span className="sr-only"> {b.name}</span></Link>
          </li>))}</ul> : <p className={none}>Nothing waiting.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="border-t-2 border-pine-900 pt-3"><h2 className={head}>Due for renewal in 30 days <span className={count}>{due.length}</span></h2>
          {due.length ? <ul className="divide-y divide-gray-200">{due.map((b) => (
            <li key={b.id} className={row}><Link href={`/verify/${b.id}`} className="font-semibold text-pine-900 hover:underline">{b.name}</Link><span className="text-gray-600">ends {day(b.verifiedUntil!)}</span></li>))}</ul>
            : <p className={none}>No badges ending soon.</p>}
        </section>
        <section className="border-t-2 border-pine-900 pt-3"><h2 className={head}>Recently verified <span className={count}>{recent.length}</span></h2>
          {recent.length ? <ul className="divide-y divide-gray-200">{recent.map((v) => (
            <li key={v.id} className={row}><Link href={`/verify/${v.businessId}`} className="font-semibold text-pine-900 hover:underline">{v.business.name}</Link>
              <span className="text-gray-600">{day(v.grantedAt)}{v.endedAt ? ` · ended ${day(v.endedAt)}: ${v.endReason}` : ` · until ${day(v.expiresAt)}`}</span></li>))}</ul>
            : <p className={none}>None yet.</p>}
        </section>
      </div>

      {u.isAdmin && (
        <section className="border-t-2 border-pine-900 pt-3"><h2 className={head}>Required documents by category</h2>
          <p className="text-gray-600">Files are deleted {RETENTION.rejectedDays} days after rejection, and {RETENTION.afterEndDays} days after a business stops being verified.</p>
          <ul className="divide-y divide-gray-200">{cats.map((c) => { const fallback = requiredDocs({ docs: "", groupName: c.groupName }).join("\n"); return (
            <li key={c.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p><b className="text-pine-900">{c.name}</b> <span className="text-xs text-gray-500">{c.docs ? "Custom" : "Default"}</span></p>
                <p className="text-gray-600">{(c.docs || fallback).split("\n").join(", ")}</p></div>
              <Drawer label="Edit" ariaLabel={`Edit documents for ${c.name}`} title={`Documents for ${c.name}`}>
                <form action={setDocs} className="space-y-4"><input type="hidden" name="id" value={c.id} />
                  <label className="label">One per line<textarea name="docs" rows={8} defaultValue={c.docs} placeholder={fallback} className="w-full px-3 py-2" /></label>
                  <p className="hint">Leave empty to use the default list shown in grey.</p>
                  <button className="btn-primary h-11 w-full">Save</button></form>
              </Drawer>
            </li>); })}</ul>
        </section>
      )}
    </main>
  );
}
