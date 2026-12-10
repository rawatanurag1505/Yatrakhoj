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
      <div><h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">Referrals</h1>
        <p className="text-sm text-gray-600">{count("pending")} waiting, {count("earned")} credits ready, {count("used")} spent, {count("void")} voided. Latest 200 shown.</p></div>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-gray-500 uppercase"><tr><th className="py-2">Referrer</th><th>Referred business</th><th>Entered</th><th>Status</th><th>Credit earned</th><th /></tr></thead>
        <tbody>{list.map((r) => (
          <tr key={r.id} className={`border-t border-gray-200 ${r.status === "void" ? "text-gray-400" : ""}`}>
            <td className="py-2">{names.get(r.referrerId) ?? `#${r.referrerId}`}</td><td>{names.get(r.referredId) ?? `#${r.referredId}`}</td>
            <td>{date(r.createdAt)}</td><td>{STATUS[r.status] ?? r.status}{r.usedPaymentId ? ` (payment #${r.usedPaymentId})` : ""}</td><td>{date(r.earnedAt)}</td>
            <td>{(r.status === "pending" || r.status === "earned") && <Act action={voidReferral} fields={{ id: r.id }} ask="Reason to void" className="bg-red-600">Void</Act>}</td>
          </tr>))}</tbody>
      </table>
      {!list.length && <p className="text-gray-500">No referrals yet.</p>}
    </div>
  );
}
