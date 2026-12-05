import Link from "next/link";
import { redirect } from "next/navigation";
import { LockSimple, Megaphone } from "@phosphor-icons/react/dist/ssr";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { MAX_BUDGET, PROMO_PLAN, requestPromotion } from "@/lib/promotions";
import { currentUser, permsFor } from "@/lib/session";

const LABEL: Record<string, string> = { new: "Waiting", in_progress: "In progress", done: "Done", declined: "Declined" };

// PROMO-13: owner (or admin), same rule as the rest of the Promote page; requestPromotion checks the plan
async function ask(fd: FormData) {
  "use server";
  const user = await currentUser(), bid = Number(fd.get("bid"));
  const b = user && (await db.business.findUnique({ where: { id: bid } }));
  if (!user || !b || !(await permsFor(user, b)).has("staff")) return;
  const err = await requestPromotion(b, user.id, { budget: Number(fd.get("budget")), note: String(fd.get("note") ?? ""), campaignId: Number(fd.get("cid")) || undefined });
  if (!err) await audit(user.id, "promo.request", `business:${b.id}`, `₹${fd.get("budget")}`);
  redirect(`/dashboard/${b.id}/promote?${err ? "err" : "ok"}=${encodeURIComponent(err ?? "Request sent. Our team will get in touch to plan it.")}#promotion`);
}

export default async function PromoRequests({ b, creatives }: { b: { id: number; plan: string }; creatives: { id: number; name: string; status: string }[] }) {
  if (b.plan !== PROMO_PLAN) return (
    <section id="promotion" className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">Ask us to promote you</h2>
      <p className="flex items-center gap-2 rounded-[1.25rem] border border-dashed border-gray-300 p-5 text-sm text-gray-600"><LockSimple size={18} className="shrink-0 text-gray-400" />
        On the Premium plan our team runs paid promotions for you, within a budget you set. <Link href={`/dashboard/${b.id}/billing`} className="font-medium text-pine-700 underline">Upgrade</Link></p>
    </section>
  );
  const list = await db.promoRequest.findMany({ where: { businessId: b.id }, orderBy: { createdAt: "desc" }, take: 20 });
  const live = creatives.filter((c) => c.status !== "draft");
  return (
    <section id="promotion" className="scroll-mt-24 space-y-4">
      <div className="space-y-1"><h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><Megaphone size={20} />Ask us to promote you</h2>
        <p className="text-sm text-gray-600">Tell us what to promote and your budget. Our team gets in touch to plan it; payment is agreed with them, nothing is charged here.</p></div>
      <form action={ask} className="grid gap-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5 sm:grid-cols-2">
        <input type="hidden" name="bid" value={b.id} />
        <label className="space-y-1 text-sm"><span className="font-medium">Budget (₹)</span>
          <input name="budget" type="number" inputMode="numeric" min={1} max={MAX_BUDGET} step={1} required className="h-10 w-full px-3" /></label>
        <label className="space-y-1 text-sm"><span className="font-medium">Creative to promote <span className="font-normal text-gray-500">(optional)</span></span>
          <select name="cid" className="h-10 w-full px-3"><option value="">None</option>{live.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="space-y-1 text-sm sm:col-span-2"><span className="font-medium">What do you want?</span>
          <textarea name="note" required minLength={10} maxLength={1000} rows={3} placeholder="For example: more bookings for May–June, families from Delhi, on Instagram and Facebook" className="w-full px-3 py-2" /></label>
        <div className="sm:col-span-2"><button className="btn-primary h-10">Send request</button></div>
      </form>
      {list.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
          {list.map((r) => (
            <li key={r.id} className="space-y-1 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><b className="font-mono font-medium">₹{r.budget.toLocaleString("en-IN")}</b>
                <span className="text-xs text-gray-500">{LABEL[r.status] ?? r.status} · {r.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span></div>
              <p className="text-gray-700">{r.note}</p>
              {r.reply && <p className="rounded-xl bg-pine-50 px-3 py-2 text-pine-900">Our team: {r.reply}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
