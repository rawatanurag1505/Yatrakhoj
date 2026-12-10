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
  const box = "divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm";
  return (
    <main className="space-y-10">
      <section className="space-y-3"><h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">Documents waiting <span className="font-mono text-base text-gray-500">{pending.length}</span></h1>
        {pending.length ? <ul className={box}>{pending.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><Link href={`/verify/${b.id}`} className="font-medium hover:underline">{b.name}</Link><span className="text-gray-500"> · {b.category.name} · {b.destination.name} · <span className="capitalize">{b.status}</span></span></div>
            <span className="text-xs text-gray-600">{b.verifyDocs.length} to review, oldest {day(b.verifyDocs[0].createdAt)}</span>
          </li>))}</ul> : <p className="text-sm text-gray-500">Nothing waiting.</p>}
      </section>

      <section className="space-y-3"><h2 className="text-lg font-semibold">Re-verification due within 30 days</h2>
        {due.length ? <ul className={box}>{due.map((b) => (
          <li key={b.id} className="flex justify-between gap-3 p-4"><Link href={`/verify/${b.id}`} className="font-medium hover:underline">{b.name}</Link><span className="text-xs text-gray-600">badge ends {day(b.verifiedUntil!)}</span></li>))}</ul>
          : <p className="text-sm text-gray-500">None.</p>}
      </section>

      <section className="space-y-3"><h2 className="text-lg font-semibold">Recently verified</h2>
        {recent.length ? <ul className={box}>{recent.map((v) => (
          <li key={v.id} className="flex flex-wrap justify-between gap-3 p-4"><Link href={`/verify/${v.businessId}`} className="font-medium hover:underline">{v.business.name}</Link>
            <span className="text-xs text-gray-600">{day(v.grantedAt)}{v.endedAt ? ` · ended ${day(v.endedAt)}: ${v.endReason}` : ` · until ${day(v.expiresAt)}`}</span></li>))}</ul>
          : <p className="text-sm text-gray-500">None yet.</p>}
      </section>

      {u.isAdmin && (
        <section className="space-y-3"><h2 className="text-lg font-semibold">Required documents by category</h2>
          <p className="text-sm text-gray-600">One per line. Leave empty to use the default shown. Files are deleted {RETENTION.rejectedDays} days after rejection, and {RETENTION.afterEndDays} days after a business stops being verified.</p>
          <div className="grid gap-3 md:grid-cols-2">{cats.map((c) => (
            <form key={c.id} action={setDocs} className="space-y-2 rounded-[1.25rem] border border-gray-200/80 bg-white p-4"><input type="hidden" name="id" value={c.id} />
              <label className="label">{c.name}<textarea name="docs" rows={3} defaultValue={c.docs} placeholder={requiredDocs({ docs: "", groupName: c.groupName }).join("\n")} className="input h-auto py-2 text-xs" /></label>
              <button className="btn-ghost h-8 px-3 text-xs">Save</button></form>))}</div>
        </section>
      )}
    </main>
  );
}
