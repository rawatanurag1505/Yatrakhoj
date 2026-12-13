import { PaperPlaneTilt } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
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
  const label = (k: string) => SEGMENTS[k as keyof typeof SEGMENTS] ?? `Travellers who enquired in ${dests.find((d) => `travellers:${d.slug}` === k)?.name ?? k.slice(11)}`;
  return (
    <div className="space-y-6">
      <PageHeader title="Broadcast" sub="Send an offer on WhatsApp or web push to people who opted in.">
        <Drawer label="New broadcast" primary icon={<PaperPlaneTilt size={16} />}>
          <form action={create} className="grid gap-4">
        <p className="text-sm text-gray-600">Only people who opted in to offers receive it, at most one offer a week each. WhatsApp sends the approved <b>yk_update</b> template with your text. Nothing is sent between 9 pm and 8 am IST.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="seg">Segment</label>
            <select id="seg" name="segment" className="input">
              {Object.entries(SEGMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              {dests.map((d) => <option key={d.id} value={`travellers:${d.slug}`}>Travellers who enquired in {d.name}</option>)}
            </select></div>
          <div className="field"><label className="label" htmlFor="ch">Channel</label>
            <select id="ch" name="channel" className="input"><option value="whatsapp">WhatsApp</option><option value="push">Web push</option></select></div>
        </div>
        <div className="field"><label className="label" htmlFor="msg">Message (200 characters)</label><textarea id="msg" name="message" required maxLength={200} rows={5} className="w-full px-3 py-2" /></div>
        <button className="btn-primary h-11 w-full">Send now</button>
      </form>
        </Drawer>
      </PageHeader>
      {sp.err && <p role="alert" className="notice border-red-200 bg-red-50 text-red-800">{sp.err}</p>}
      <Section title="Sent" count={list.length} sub={list.length === 20 ? "Latest 20 shown." : undefined} empty="Nothing sent yet. New broadcasts and how many reached people appear here.">
        {list.map((b) => (
          <div key={b.id} className="grid items-start gap-x-6 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0"><p className="max-w-[65ch] text-pine-900">{b.message}</p>
              <p className="text-gray-600">{label(b.segment)} · {b.channel === "push" ? "Web push" : "WhatsApp"} · <span className="font-mono text-xs">{b.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span></p></div>
            <div className="flex flex-wrap items-center gap-4">
              {(["sent", "failed", "skipped"] as const).map((k) => <p key={k} className="text-center"><span className={`block font-mono text-base font-semibold ${k === "failed" && n(b.id, k) ? "text-red-700" : "text-pine-900"}`}>{n(b.id, k)}</span><span className="text-xs text-gray-500">{k}</span></p>)}
              {n(b.id, "failed") > 0 && <Act action={retry} fields={{ id: b.id }}>Retry failed</Act>}
            </div>
          </div>))}
      </Section>
    </div>
  );
}
