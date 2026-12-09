import { revalidatePath } from "next/cache";
import { audit, requireSales } from "@/lib/admin";
import { db } from "@/lib/db";
import { handledBy, OPEN, STATUSES, updatePromotion } from "@/lib/promotions";
export const dynamic = "force-dynamic";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const LABEL:Record<string, string> = { new: "New", in_progress: "In progress", done: "Done", declined: "Declined" };

async function update(fd: FormData) {
  "use server";
  const u = await requireSales(), id = Number(fd.get("id")), status = String(fd.get("status"));
  if (await updatePromotion(u, id, status, String(fd.get("reply") ?? ""))) await audit(u.id, "promo.update", `promo:${id}`, status);
  revalidatePath("/sales/promotions");
}

// PROMO-13: requests from Premium owners. Admins see all; a sales executive sees their own accounts.
export default async function Promotions({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const u = await requireSales(), all = !!(await searchParams).all;
  const list = await db.promoRequest.findMany({
    where: { ...handledBy(u), ...(all ? {} : { status: { in: OPEN } }) }, orderBy: { createdAt: "asc" }, take: 200,
    include: { business: { select: { id: true, name: true, ownerName: true, whatsapp: true, createdById: true, destination: { select: { name: true } } } } },
  });
  const creatives = new Map((await db.campaign.findMany({ where: { id: { in: list.flatMap((r) => r.campaignId ?? []) } }, select: { id: true, name: true, code: true } })).map((c) => [c.id, c]));
  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">Promotion requests</h1>
          <p className="text-sm text-gray-600">Premium owners asking us to run a promotion. Agree the plan and payment with them, then mark it done with a note they will see.</p></div>
        <a href={all ? "?" : "?all=1"} className="btn-ghost h-9 text-sm">{all ? "Open only" : "Show all"}</a>
      </div>
      {list.length ? list.map((r) => { const c = r.campaignId ? creatives.get(r.campaignId) : null; return (
        <div key={r.id} className="space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><b className="font-medium">{r.business.name}</b> <span className="text-gray-500">· {r.business.destination.name}</span>
              <p className="text-xs text-gray-500">{r.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {LABEL[r.status]}{u.isAdmin && !r.business.createdById && <span className="text-red-700"> · no sales owner</span>}</p></div>
            <b className="font-mono text-base">₹{r.budget.toLocaleString("en-IN")}</b>
          </div>
          <p className="text-gray-700">{r.note}</p>
          {/* the creative's tracked link, so the promotion's clicks show up in the owner's campaign report */}
          {c && <p className="text-xs">Creative: {c.name} · use link <span className="font-mono">{SITE}/go/{c.code}</span></p>}
          <a href={`https://wa.me/${r.business.whatsapp}?text=${encodeURIComponent(`Namaste ${r.business.ownerName}, this is YatraKhoj about your promotion request for ${r.business.name}.`)}`} target="_blank" rel="noopener" className="inline-block text-xs text-pine-700 underline">WhatsApp {r.business.ownerName}</a>
          <form action={update} className="flex flex-wrap items-center gap-2"><input type="hidden" name="id" value={r.id} />
            <select name="status" defaultValue={r.status} aria-label="Status" className="h-9 px-2 text-sm">{STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select>
            <input name="reply" defaultValue={r.reply} maxLength={1000} placeholder="Note for the owner" aria-label="Note for the owner" className="h-9 min-w-0 flex-1 px-3" />
            <button className="btn-primary h-9 px-4">Save</button></form>
        </div>); })
        : <p className="rounded-[1.5rem] border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-500">No {all ? "" : "open "}promotion requests.</p>}
    </main>
  );
}
