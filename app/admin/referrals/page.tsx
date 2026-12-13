import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import { revalidatePath } from "next/cache";
import { audit, reason, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Referrals" };

// PAY-16: take a referral credit away (fraud, a mistaken code). Reason mandatory, audit-logged. A credit already spent stays spent.
async function voidReferral(fd: FormData) {
  "use server";
  const admin = await requireAdmin("referrals"), id = Number(fd.get("id")), why = reason(fd);
  if (!why) return;
  const r = await db.referral.findUnique({ where: { id } });
  if (!r || !["pending", "earned"].includes(r.status)) return;
  await db.referral.update({ where: { id }, data: { status: "void" } });
  await audit(admin.id, "referral.void", `referral:${id}`, `${r.status} -> void: ${why}`);
  revalidatePath("/admin/referrals");
}

const STATUS: Record<string, string> = { pending: "waiting for first payment", earned: "credit ready", used: "credit spent", void: "voided" };
const date = (d: Date | null) => (d ? d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "-");

export default async function Referrals() {
  await requireAdmin("referrals");
  const list = await db.referral.findMany({ orderBy: { id: "desc" }, take: 200 });
  const names = new Map((await db.business.findMany({ where: { id: { in: list.flatMap((r) => [r.referrerId, r.referredId]) } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  const count = (s: string) => list.filter((r) => r.status === s).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Referrals" sub="A business that brings another gets a credit after the new one's first payment." />
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {([["Waiting", "pending"], ["Credits ready", "earned"], ["Spent", "used"], ["Voided", "void"]] as const).map(([label, s]) => (
          <div key={s}><dt className="text-xs text-gray-500">{label}</dt><dd className="font-mono text-2xl font-semibold text-pine-900">{count(s)}</dd></div>
        ))}
      </dl>
      <Section title="Referrals" count={list.length} sub={list.length === 200 ? "Latest 200 shown." : undefined} empty="No referrals yet. They appear when a new business enters another's referral code.">
        {list.map((r) => (
          <div key={r.id} className="grid items-center gap-x-6 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_14rem_auto]">
            <div className={`min-w-0 ${r.status === "void" ? "text-gray-500" : ""}`}>
              <p><b className="text-pine-900">{names.get(r.referrerId) ?? `#${r.referrerId}`}</b> referred <b className="text-pine-900">{names.get(r.referredId) ?? `#${r.referredId}`}</b></p>
              <p className="text-gray-600">Entered {date(r.createdAt)}{r.earnedAt && ` · earned ${date(r.earnedAt)}`}</p></div>
            <p className="text-gray-700 first-letter:uppercase">{STATUS[r.status] ?? r.status}{r.usedPaymentId ? ` (payment #${r.usedPaymentId})` : ""}</p>
            <div className="md:justify-self-end">{(r.status === "pending" || r.status === "earned") && <Act action={voidReferral} fields={{ id: r.id }} ask="Reason to void" tone="danger">Void</Act>}</div>
          </div>))}
      </Section>
    </div>
  );
}
