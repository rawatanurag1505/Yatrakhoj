import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { audit, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { hiddenSet, isStale, SECTIONS } from "@/lib/destination";
import { deletePhotoFiles, photoUrl, processPhoto } from "@/lib/photos";
export const dynamic = "force-dynamic";

// The text areas, with the format each one reads (lib/destination.ts). A blank area hides its section on the page.
const AREAS: [string, string, string, string][] = [
  ["howToReach", "How to reach", "Road | Delhi | 450 km | 10 hours\nRail | Haridwar | 200 km | 6 hours\nAir | Jolly Grant, Dehradun | 180 km | 5 hours", "One per line: mode | from | distance | usual time"],
  ["bestTime", "Best time to visit", "May to June and September to October are clear. Roads can close in heavy snow from December to March.", "A short paragraph"],
  ["places", "Places to visit", "Tungnath Temple: the highest Shiva temple, a short trek away", "One per line: place: why go"],
  ["tips", "Travel tips", "Carry warm clothes even in summer\nBook rooms early in the yatra season", "One tip per line"],
  ["faqs", "FAQs", "Is there mobile network? | Jio and Airtel work in most of the village.", "One per line: question | answer"],
  ["emergency", "Emergency information", "Hospital | District Hospital Ukhimath | 01364 233 000 | 2026-10-01", "One per line: kind | name | phone | date last checked (yyyy-mm-dd)"],
  ["nearby", "Nearby destinations", "tungnath | 4", "One per line: destination slug | distance in km"],
];

async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin("destinations"), id = Number(fd.get("id")), d = await db.destination.findUnique({ where: { id } });
  if (!d) return;
  const t = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const overview = t("overview", 1500);
  if (!overview) redirect(`/admin/destinations/${id}?msg=${encodeURIComponent("The overview can't be empty.")}`);
  // DEST-08: hero image (replaces the old one), SEO overrides and draft/published
  const hero = fd.get("hero");
  let file: string | undefined;
  if (hero instanceof File && hero.size) {
    try { file = await processPhoto(Buffer.from(await hero.arrayBuffer()), 1200); } catch (e) { redirect(`/admin/destinations/${id}?msg=${encodeURIComponent((e as Error).message)}`); }
  }
  // a new picture does not inherit the old one's credit
  const own = (v: string | null, was: string | null | undefined) => (file && v === was ? null : v);
  const source = t("heroSource", 500);
  const data = {
    heroCredit: own(t("heroCredit", 200) || null, d.heroCredit), heroSource: own(source.startsWith("https://") ? source : null, d.heroSource),
    published: !!fd.get("published"), metaTitle: t("metaTitle", 70) || null, metaDescription: t("metaDescription", 170) || null, ...(file && { hero: file }),
    overview, overviewHi: t("overviewHi", 1500) || null, nameHi: t("nameHi", 80) || null,
    ...Object.fromEntries(AREAS.map(([k]) => [k, t(k, 4000)])),
    hidden: SECTIONS.filter(([k]) => !fd.get(`show_${k}`)).map(([k]) => k).join(","),
    ...(fd.get("reviewed") && { reviewedAt: new Date() }),
  };
  await db.destination.update({ where: { id }, data });
  if (file && d.hero) await deletePhotoFiles(d.hero);
  await audit(admin.id, "destination.content", `destination:${id}`, `${d.name}${fd.get("reviewed") ? " · marked reviewed" : ""}`);
  redirect(`/admin/destinations/${id}?msg=${encodeURIComponent("Saved.")}`);
}

export default async function EditDestination({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("destinations");
  const d = await db.destination.findUnique({ where: { id: Number((await params).id) || 0 } }), { msg } = await searchParams;
  if (!d) notFound();
  const off = hiddenSet(d.hidden), rec = d as unknown as Record<string, string>;
  return (
    <main className="space-y-6">
      <div><Link href="/admin/destinations" className="text-sm text-gray-500 hover:text-ink">← Destinations</Link>
        <h1 className="text-pine-800 text-2xl font-extrabold tracking-[-0.03em]">{d.name}: guide content</h1>
        <p className="text-sm text-gray-600">Last updated {d.updatedAt.toLocaleDateString("en-IN")} · last reviewed {d.reviewedAt.toLocaleDateString("en-IN")}{isStale(d.reviewedAt) && <b className="text-red-700"> · review due (over 180 days)</b>}. <Link href={`/${d.slug}`} className="underline">View page</Link></p></div>
      {msg && <p role="status" className="notice">{msg}</p>}
      <form action={save} className="panel space-y-5 p-5 text-sm">
        <input type="hidden" name="id" value={d.id} />
        <label className="flex items-center gap-2 font-medium"><input type="checkbox" name="published" value="1" defaultChecked={d.published} className="size-4" />Published <span className="font-normal text-gray-500">(untick to keep it as a draft that only admins can see)</span></label>
        <div className="field"><label htmlFor="hero" className="label">Hero image (JPG, PNG or WebP, at least 1200 px)</label>
          {d.hero && <img src={photoUrl(d.hero, true)} alt="" className="mb-2 h-24 rounded-lg object-cover" />}<input id="hero" name="hero" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label htmlFor="heroCredit" className="label">Photo credit</label><input id="heroCredit" name="heroCredit" maxLength={200} defaultValue={d.heroCredit ?? ""} placeholder="Name, CC BY-SA 4.0" className="input h-10" /></div>
          <div className="field"><label htmlFor="heroSource" className="label">Photo source link (https)</label><input id="heroSource" name="heroSource" type="url" maxLength={500} defaultValue={d.heroSource ?? ""} className="input h-10" /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label htmlFor="metaTitle" className="label">SEO title (optional)</label><input id="metaTitle" name="metaTitle" maxLength={70} defaultValue={d.metaTitle ?? ""} className="input h-10" /></div>
          <div className="field"><label htmlFor="metaDescription" className="label">SEO description (optional)</label><input id="metaDescription" name="metaDescription" maxLength={170} defaultValue={d.metaDescription ?? ""} className="input h-10" /></div>
        </div>
        <div className="field"><label htmlFor="overview" className="label">Overview</label><textarea id="overview" name="overview" required rows={3} maxLength={1500} defaultValue={d.overview} className="w-full px-3 py-2" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label htmlFor="nameHi" className="label">Name in Hindi</label><input id="nameHi" name="nameHi" maxLength={80} defaultValue={d.nameHi ?? ""} className="input h-10" /></div>
          <div className="field"><label htmlFor="overviewHi" className="label">Overview in Hindi</label><textarea id="overviewHi" name="overviewHi" rows={2} maxLength={1500} defaultValue={d.overviewHi ?? ""} className="w-full px-3 py-2" /></div>
        </div>
        {AREAS.map(([k, label, example, hint]) => (
          <div key={k} className="field"><label htmlFor={k} className="label">{label}</label>
            <textarea id={k} name={k} rows={k === "bestTime" ? 3 : 4} maxLength={4000} defaultValue={rec[k]} placeholder={example} className="w-full px-3 py-2 font-mono text-xs" /><p className="hint">{hint}</p></div>
        ))}
        <fieldset className="space-y-2"><legend className="label">Sections shown on the page</legend>
          <div className="flex flex-wrap gap-2">{SECTIONS.map(([k, label]) => (
            <label key={k} className="chip h-9 cursor-pointer gap-1.5 has-[:checked]:border-pine-700 has-[:checked]:bg-pine-50"><input type="checkbox" name={`show_${k}`} value="1" defaultChecked={!off.has(k)} />{label}</label>))}</div>
          <p className="hint">A section also stays hidden while its text is empty. Weather needs no text: untick it to hide the forecast.</p></fieldset>
        <label className="flex items-center gap-2"><input type="checkbox" name="reviewed" value="1" className="size-4" />I checked this page and it is still correct (resets the 180-day review clock)</label>
        <button className="btn-primary h-10 px-5">Save</button>
      </form>
    </main>
  );
}
