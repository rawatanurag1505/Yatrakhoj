import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/admin";
import { notify, quietHours, SEGMENTS, segmentMobiles } from "@/lib/notifications";
import Act from "../Act";
export const dynamic = "force-dynamic";
export const metadata = { title: "Broadcast" };

const send = (b: { id: number; channel: string; message: string }, mobile: string) =>
  notify({ mobile, channel: b.channel as "whatsapp" | "push", purpose: "marketing", event: "broadcast", dedupe: `broadcast:${b.id}:${mobile}:${b.channel}`, broadcastId: b.id,
    wa: { template: "yk_update", vars: [b.message] }, push: { title: "YatraKhoj", body: b.message, url: "/" } });

async function create(f: FormData) {
  "use server";
  const admin = await requireAdmin("broadcast");
  const segment = String(f.get("segment")), channel = f.get("channel") === "push" ? "push" : "whatsapp", message = String(f.get("message") ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const valid = segment in SEGMENTS || (segment.startsWith("travellers:") && !!(await db.destination.findUnique({ where: { slug: segment.slice(11) } })));
  if (!valid || !message) redirect("/admin/broadcast?err=Choose+a+segment+and+write+a+message");
  if (quietHours()) redirect("/admin/broadcast?err=Quiet+hours:+offers+are+not+sent+between+9+pm+and+8+am+IST");
  const b = await db.broadcast.create({ data: { segment, channel, message, createdBy: admin.id } });
  await audit(admin.id, "broadcast.send", `broadcast:${b.id}`, `${segment} · ${channel} · ${message.slice(0, 80)}`);
  for (const mobile of await segmentMobiles(segment)) await send(b, mobile);
  redirect("/admin/broadcast");
}

async function retry(f: FormData) {
  "use server";
  await requireAdmin("broadcast");
  const b = await db.broadcast.findUnique({ where: { id: Number(f.get("id")) } });
  if (!b) return;
  for (const n of await db.notification.findMany({ where: { broadcastId: b.id, status: "failed" } })) await send(b, n.mobile);
  redirect("/admin/broadcast");
}

export default async function Broadcast({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireAdmin("broadcast");
  const [sp, dests, list, counts] = await Promise.all([
    searchParams, db.destination.findMany({ orderBy: { name: "asc" } }),
    db.broadcast.findMany({ orderBy: { id: "desc" }, take: 20 }),
    db.notification.groupBy({ by: ["broadcastId", "status"], where: { broadcastId: { not: null } }, _count: true }),
  ]);
  const n = (id: number, s: string) => counts.find((c) => c.broadcastId === id && c.status === s)?._count ?? 0;
  return (
    <div className="space-y-8">
      <h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">Broadcast</h1>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <form action={create} className="panel grid max-w-2xl gap-4 p-6">
        <p className="text-sm text-gray-600">Only people who opted in to offers receive it, at most one offer a week each. WhatsApp sends the approved <b>yk_update</b> template with your text.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="seg">Segment</label>
            <select id="seg" name="segment" className="input">
              {Object.entries(SEGMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              {dests.map((d) => <option key={d.id} value={`travellers:${d.slug}`}>Travellers who enquired in {d.name}</option>)}
            </select></div>
          <div className="field"><label className="label" htmlFor="ch">Channel</label>
            <select id="ch" name="channel" className="input"><option value="whatsapp">WhatsApp</option><option value="push">Web push</option></select></div>
        </div>
        <div className="field"><label className="label" htmlFor="msg">Message (200 characters)</label><textarea id="msg" name="message" required maxLength={200} rows={3} className="input" /></div>
        <button className="btn-primary h-10 w-fit">Send</button>
      </form>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-gray-500 uppercase"><tr><th className="py-2">When</th><th>Segment</th><th>Channel</th><th>Message</th><th>Sent</th><th>Failed</th><th>Skipped</th><th /></tr></thead>
        <tbody>{list.map((b) => (
          <tr key={b.id} className="border-t border-gray-200 align-top">
            <td className="py-2 font-mono text-xs">{b.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td>{b.segment}</td><td>{b.channel}</td><td className="max-w-xs">{b.message}</td>
            <td>{n(b.id, "sent")}</td><td>{n(b.id, "failed")}</td><td>{n(b.id, "skipped")}</td>
            <td>{n(b.id, "failed") > 0 && <Act action={retry} fields={{ id: b.id }}>Retry failed</Act>}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
