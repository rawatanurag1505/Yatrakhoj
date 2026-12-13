import Drawer from "@/components/Drawer";
import { randomBytes } from "node:crypto";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { LinkSimple, LockSimple, MegaphoneSimple, QrCode } from "@phosphor-icons/react/dist/ssr";
import { PERIODS, range, type Period } from "@/lib/analytics";
import { db } from "@/lib/db";
import { currentUser, permsFor } from "@/lib/session";
import { Change } from "./Analytics";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
// Plan matrix: promotional tools are Business and Premium
export const canPromote = (plan: string, isAdmin: boolean) => isAdmin || plan === "business" || plan === "premium";
const COLS = [["link_click", "Clicks"], ["profile_view", "Profile visits"], ["whatsapp_click", "WhatsApp"], ["call_click", "Phone"]] as const;
const span = (r: { from: string; to: string }) => ({ gte: new Date(`${r.from}T00:00:00+05:30`), lte: new Date(`${r.to}T23:59:59.999+05:30`) });

// Owner (or admin) of a business on an eligible plan, or null
export async function manageable(bid: number) {
  const user = await currentUser(), b = user && (await db.business.findUnique({ where: { id: bid } }));
  return b && (await permsFor(user, b)).has("staff") && canPromote(b.plan, user.isAdmin) ? b : null;
}

async function create(fd: FormData) {
  "use server";
  const b = await manageable(Number(fd.get("bid")));
  const name = String(fd.get("name") ?? "").trim().slice(0, 60), exp = String(fd.get("expires") ?? "");
  if (!b || !name) return;
  // TRK-08: 48 random bits, unguessable; the unique index makes a collision fail loudly rather than share a link
  await db.campaign.create({
    data: { businessId: b.id, name, code: randomBytes(6).toString("base64url"), target: fd.get("target") === "destination" ? "destination" : "profile",
      expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(exp) ? new Date(`${exp}T23:59:59.999+05:30`) : null },
  });
  revalidatePath(`/dashboard/${b.id}`);
}

async function setStatus(fd: FormData) {
  "use server";
  const b = await manageable(Number(fd.get("bid"))), status = String(fd.get("status"));
  if (!b || !["active", "paused", "archived"].includes(status)) return;
  await db.campaign.updateMany({ where: { id: Number(fd.get("cid")), businessId: b.id, status: { notIn: ["draft", "removed"] } }, data: { status } }); // removed = admin takedown, final
  revalidatePath(`/dashboard/${b.id}`);
}

// TRK-05: per-campaign performance for the dashboard period, against the period before
export default async function Campaigns({ b, period, isAdmin }: { b: { id: number; plan: string; destination: { name: string } }; period: Period; isAdmin: boolean }) {
  if (!canPromote(b.plan, isAdmin)) return (
    <section id="campaigns" className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">Campaign links</h2>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-dashed border-gray-300 p-5">
        <p className="flex items-center gap-2 text-sm text-gray-600"><LockSimple size={18} className="shrink-0 text-gray-400" />Tracked links and QR codes for your posts, flyers and hoardings come with the Business and Premium plans.</p>
        <Link href={`/dashboard/${b.id}/billing`} className="btn-primary h-9">Upgrade</Link>
      </div>
    </section>
  );
  const days = PERIODS[period], cur = range(days), prev = range(days, days);
  const [list, ev, evPrev, enq, enqPrev] = await Promise.all([
    db.campaign.findMany({ where: { businessId: b.id, status: { not: "draft" } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }] }),
    db.event.groupBy({ by: ["campaignId", "type"], where: { businessId: b.id, campaignId: { not: null }, day: { gte: cur.from, lte: cur.to } }, _count: true }),
    db.event.groupBy({ by: ["campaignId", "type"], where: { businessId: b.id, campaignId: { not: null }, day: { gte: prev.from, lte: prev.to } }, _count: true }),
    db.enquiry.groupBy({ by: ["campaignId"], where: { businessId: b.id, campaignId: { not: null }, createdAt: span(cur) }, _count: true }),
    db.enquiry.groupBy({ by: ["campaignId"], where: { businessId: b.id, campaignId: { not: null }, createdAt: span(prev) }, _count: true }),
  ]);
  const n = (rows: { campaignId: number | null; type?: string; _count: number }[], id: number, type?: string) => rows.find((r) => r.campaignId === id && r.type === type)?._count ?? 0;

  return (
    <section id="campaigns" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-xl font-semibold tracking-tight">Campaign links</h2>
          <p className="text-xs text-gray-500">Put a link in a post, ad or flyer. Visits, clicks and enquiries within 30 days of tapping it are credited to it.</p></div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/dashboard/${b.id}/promote`} className="btn-ghost h-10 px-4"><MegaphoneSimple size={16} />Promote my business</Link>
          <Drawer label="New link" title="New campaign link" primary icon={<LinkSimple size={16} />}>
          <form action={create} className="space-y-4">
        <input type="hidden" name="bid" value={b.id} />
        <div className="field"><label htmlFor="cmp-name" className="label">Campaign name</label><input id="cmp-name" name="name" required maxLength={60} placeholder="Diwali Instagram post" className="input" /></div>
        <div className="field"><label htmlFor="cmp-target" className="label">Opens</label>
          <select id="cmp-target" name="target" className="input"><option value="profile">Your page</option><option value="destination">{b.destination.name} page</option></select></div>
        <div className="field"><label htmlFor="cmp-exp" className="label">Ends <span className="text-gray-400">(optional)</span></label><input id="cmp-exp" name="expires" type="date" className="input" /></div>
        <button className="btn-primary h-11 w-full"><LinkSimple size={16} />Create link</button>
      </form>
        </Drawer>
        </div>
      </div>


      {list.length ? (
        <div className="overflow-x-auto rounded-[1.25rem] border border-gray-200/80 bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-gray-500"><tr className="border-b border-gray-200">
              <th className="p-4 font-medium">Campaign</th>{COLS.map(([, l]) => <th key={l} className="p-4 text-right font-medium">{l}</th>)}<th className="p-4 text-right font-medium">Enquiries</th><th className="p-4" /></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {list.map((c) => {
                const url = `${SITE}/go/${c.code}`, expired = !!c.expiresAt && c.expiresAt < new Date();
                const state = c.status === "active" && expired ? "expired" : c.status === "removed" ? "taken down" : c.status;
                return (
                  <tr key={c.id} className={c.status === "archived" ? "text-gray-400" : ""}>
                    <td className="space-y-1.5 p-4">
                      <div className="flex items-center gap-2">{c.templateId ? <Link href={`/dashboard/${b.id}/promote?c=${c.id}`} className="font-medium hover:underline">{c.name}</Link> : <b className="font-medium">{c.name}</b>}
                        {state !== "active" && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-600">{state}</span>}</div>
                      <div className="flex items-center gap-2">
                        <label htmlFor={`cmp-url-${c.id}`} className="sr-only">Link for {c.name}</label>
                        <input id={`cmp-url-${c.id}`} readOnly value={url} className="h-8 w-56 rounded-lg border border-gray-200 bg-gray-50 px-2 font-mono text-xs" />
                        <a href={`/go/${c.code}/qr`} target="_blank" rel="noopener" download={`yatrakhoj-${c.code}.svg`} className="flex items-center gap-1 text-xs text-pine-700 hover:underline"><QrCode size={14} />QR</a>
                      </div>
                      {c.expiresAt && <p className="text-xs text-gray-500">{expired ? "Ended" : "Ends"} {c.expiresAt.toLocaleDateString("en-IN")}</p>}
                    </td>
                    {COLS.map(([t]) => (
                      <td key={t} className="p-4 text-right align-top"><span className="font-mono">{n(ev, c.id, t)}</span>
                        <span className="flex justify-end"><Change n={n(ev, c.id, t)} before={n(evPrev, c.id, t)} /></span></td>
                    ))}
                    <td className="p-4 text-right align-top"><span className="font-mono">{n(enq, c.id)}</span>
                      <span className="flex justify-end"><Change n={n(enq, c.id)} before={n(enqPrev, c.id)} /></span></td>
                    <td className="p-4 text-right align-top">
                      {c.status !== "removed" && <form action={setStatus} className="flex justify-end gap-1"><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="cid" value={c.id} />
                        {c.status === "active" && <button name="status" value="paused" className="btn-ghost h-8 px-3 text-xs">Pause</button>}
                        {c.status !== "active" && <button name="status" value="active" className="btn-ghost h-8 px-3 text-xs">{c.status === "archived" ? "Restore" : "Resume"}</button>}
                        {c.status !== "archived" && <button name="status" value="archived" className="btn-ghost h-8 px-3 text-xs">Archive</button>}
                      </form>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="rounded-[1.5rem] border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-500">No campaign links yet. Create one for your next post and see what it brings in.</p>}
    </section>
  );
}
