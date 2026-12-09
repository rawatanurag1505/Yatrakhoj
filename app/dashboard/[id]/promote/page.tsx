import { createHash, randomBytes } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowsClockwise, DownloadSimple, LockSimple, QrCode, ShareNetwork, Sparkle } from "@phosphor-icons/react/dist/ssr";
import CopyButton from "@/components/CopyButton";
import { availableTemplates, blocked, caption, CREATIVE_QUOTA, CTAS, fromForm, parseInputs, quotaUsed, SIZE_LABEL, SIZES, type Size } from "@/lib/creative";
import { db } from "@/lib/db";
import { deletePhotoFiles, photoUrl, processPhoto } from "@/lib/photos";
import { permsFor, requireUser } from "@/lib/session";
import { canPublish, expire, imageSig, PLATFORMS, publish, SocialError, type Platform } from "@/lib/social";
import { audit } from "@/lib/admin";
import { canPromote, manageable } from "../Campaigns";
import PromoRequests from "../PromoRequests";
export const dynamic = "force-dynamic";
export const metadata = { title: "Promote my business", robots: { index: false } };

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const go = (bid: number, q: string): never => redirect(`/dashboard/${bid}/promote${q}`);

// PROMO-01: pick a template (or re-run an old creative) → a draft campaign that saves progress as you go
async function start(fd: FormData) {
  "use server";
  const b = await manageable(Number(fd.get("bid")));
  if (!b) return;
  const user = (await requireUser("/dashboard")), cat = await db.category.findUnique({ where: { id: b.categoryId } });
  const from = fd.get("from") ? await db.campaign.findFirst({ where: { id: Number(fd.get("from")), businessId: b.id, templateId: { not: null } } }) : null;
  const tid = from?.templateId ?? Number(fd.get("tid"));
  const t = (await availableTemplates(b.plan, cat!.slug, user.isAdmin)).find((x) => x.id === tid);
  if (!t) go(b.id, "?err=" + encodeURIComponent("That template is not available any more."));
  const cover = await db.photo.findFirst({ where: { businessId: b.id }, orderBy: { position: "asc" } });
  const inputs = from?.inputs ?? JSON.stringify({ headline: t!.headline, highlights: [], cta: "whatsapp", ...(cover && { photo: cover.file }) });
  const c = await db.campaign.create({ data: { businessId: b.id, name: t!.name, code: randomBytes(6).toString("base64url"), status: "draft", templateId: t!.id, inputs } });
  go(b.id, `?c=${c.id}`);
}

// Saves the draft (preview) or generates it (quota, content checks, then it becomes a live campaign)
async function save(fd: FormData) {
  "use server";
  const b = await manageable(Number(fd.get("bid"))), cid = Number(fd.get("cid"));
  if (!b) return;
  const user = await requireUser("/dashboard"), back = (err: string) => go(b.id, `?c=${cid}&err=${encodeURIComponent(err)}`);
  const c = await db.campaign.findFirst({ where: { id: cid, businessId: b.id, status: "draft" } });
  if (!c) return go(b.id, "");
  const logo = fd.get("logo");
  if (logo instanceof File && logo.size) {
    try {
      const file = await processPhoto(Buffer.from(await logo.arrayBuffer()), 200);
      await db.business.update({ where: { id: b.id }, data: { logo: file } });
      if (b.logo) await deletePhotoFiles(b.logo);
    } catch (e) { back(`Logo: ${(e as Error).message}`); }
  }
  const p = fromForm(fd);
  if (!p.success) back(p.error.issues[0].message);
  const i = p.data!;
  if (i.photo && !(await db.photo.findFirst({ where: { businessId: b.id, file: i.photo } }))) back("Pick one of your own photos.");
  if (blocked(i)) back("Remove claims like “guaranteed”, “cheapest” or “VIP darshan”, or offensive words, and try again.");
  await db.campaign.update({ where: { id: c.id }, data: { inputs: JSON.stringify(i) } });
  if (fd.get("intent") !== "generate") go(b.id, `?c=${c.id}#preview`);
  const quota = CREATIVE_QUOTA[b.plan] ?? 0;
  if (!user.isAdmin && (await quotaUsed(b.id)) >= quota) back(`You have used all ${quota} creatives for this month on the ${b.plan} plan.`);
  await db.campaign.update({ where: { id: c.id }, data: { status: "active", name: i.headline, createdAt: new Date() } });
  go(b.id, `?c=${c.id}`);
}

// SOC-02: create creative → pick a connected account → publish. Meta fetches the JPEG from a signed one-hour link.
async function post(fd: FormData) {
  "use server";
  const b = await manageable(Number(fd.get("bid"))), cid = Number(fd.get("cid"));
  if (!b) return;
  const user = await requireUser("/dashboard"), done = (m: string) => go(b.id, `?c=${cid}&ok=${encodeURIComponent(m)}`);
  const c = await db.campaign.findFirst({ where: { id: cid, businessId: b.id, status: "active", templateId: { not: null } } });
  const a = c && (await db.socialAccount.findFirst({ where: { id: Number(fd.get("aid")), businessId: b.id, status: "ok" }, omit: { accessToken: false } }));
  if (!c || !a || !canPublish(a.platform as Platform)) return go(b.id, `?c=${cid}&err=${encodeURIComponent("That account can't be posted to right now.")}`);
  const full = await db.business.findUniqueOrThrow({ where: { id: b.id }, include: { destination: true, category: true } });
  const exp = Math.floor(Date.now() / 1000) + 3600, image = `${SITE}/dashboard/${b.id}/creative/${c.id}?size=feed&fmt=jpg&exp=${exp}&sig=${imageSig(c.id, exp)}`;
  let msg: string;
  try {
    await publish(a, image, caption(full, parseInputs(c.inputs), `${SITE}/go/${c.code}`));
    await audit(user.id, "social.publish", `campaign:${c.id}`, `${a.platform} · ${a.name}`);
    msg = `Posted to ${a.name}.`;
  } catch (e) {
    if (e instanceof SocialError && e.dead) await expire(a.id);
    return go(b.id, `?c=${cid}&err=${encodeURIComponent(`${PLATFORMS[a.platform as Platform].label}: ${(e as Error).message}${e instanceof SocialError && e.dead ? " Reconnect it from your dashboard." : ""}`)}`);
  }
  done(msg);
}

export default async function Promote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ c?: string; err?: string; ok?: string }> }) {
  const id = Number((await params).id), user = await requireUser(`/dashboard/${id}/promote`);
  const b = await db.business.findUnique({ where: { id }, include: { destination: true, category: true, photos: { orderBy: { position: "asc" } } } });
  if (!b || !(await permsFor(user, b)).has("staff")) notFound();
  const { c: cid, err, ok } = await searchParams;
  const head = (title: string, sub: string) => (
    <div className="space-y-3">
      <Link href={`/dashboard/${b.id}#campaigns`} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-ink"><ArrowLeft size={14} />{b.name}</Link>
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">{title}</h1><p className="text-sm text-gray-600">{sub}</p>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {ok && <p className="notice">{ok}</p>}
    </div>
  );
  if (!canPromote(b.plan, user.isAdmin)) return (
    <main className="shell max-w-3xl space-y-6 py-10">{head("Promote my business", "Ready-to-post creatives with your logo, offer and WhatsApp button.")}
      <p className="flex items-center gap-2 rounded-[1.25rem] border border-dashed border-gray-300 p-5 text-sm text-gray-600"><LockSimple size={18} />Available on the Business and Premium plans. <Link href={`/dashboard/${b.id}/billing`} className="font-medium text-pine-700 underline">Upgrade</Link></p>
    </main>
  );
  const quota = CREATIVE_QUOTA[b.plan] ?? 0, used = await quotaUsed(b.id);
  const usage = user.isAdmin ? "Admin: no monthly limit" : `${used} of ${quota} creatives used this month`;
  const c = cid ? await db.campaign.findFirst({ where: { id: Number(cid), businessId: b.id, templateId: { not: null } }, include: { template: true } }) : null;

  // Step 1: template library + history (PROMO-02, PROMO-10)
  if (!c) {
    const [templates, history] = await Promise.all([
      availableTemplates(b.plan, b.category.slug, user.isAdmin),
      db.campaign.findMany({ where: { businessId: b.id, templateId: { not: null } }, orderBy: { createdAt: "desc" }, take: 24 }),
    ]);
    return (
      <main className="shell max-w-5xl space-y-10 py-10">
        {head("Promote my business", `Pick a template, add your offer and download a post for Instagram, Facebook or WhatsApp. ${usage}.`)}
        <section className="space-y-4"><h2 className="text-xl font-semibold tracking-tight">1. Choose a template</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((t) => (
              <form key={t.id} action={start}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="tid" value={t.id} />
                <button className="lift group flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-[1.25rem] border border-gray-200/80 bg-white p-5 text-left">
                  <span className="rounded-md px-2 py-1 font-mono text-[11px] font-semibold tracking-wider text-white" style={{ background: t.accent }}>{t.eyebrow}</span>
                  <b className="font-semibold">{t.name}</b><span className="text-sm text-gray-600">“{t.headline}”</span>
                </button>
              </form>
            ))}
          </div>
          {!templates.length && <p className="text-sm text-gray-500">No templates are available right now.</p>}
        </section>
        {history.length > 0 && (
          <section className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">Your creatives</h2>
            <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <Link href={`?c=${h.id}`} className="font-medium hover:underline">{h.name}</Link>
                  <span className="flex items-center gap-3 text-xs text-gray-500"><span className="capitalize">{h.status}</span>{h.createdAt.toLocaleDateString("en-IN")}
                    {h.status !== "draft" && <form action={start}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="from" value={h.id} />
                      <button className="btn-ghost h-8 px-3 text-xs"><ArrowsClockwise size={14} />Duplicate</button></form>}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <PromoRequests b={b} creatives={history} />
      </main>
    );
  }

  const i = parseInputs(c.inputs), img = (size: Size, q = "") => `/dashboard/${b.id}/creative/${c.id}?size=${size}${q}`;
  const v = `&v=${createHash("sha1").update(`${c.inputs}${b.logo}`).digest("hex").slice(0, 10)}`; // new URL whenever the inputs change

  // Step 2-4: photo, offer, CTA with a live preview (PROMO-04, PROMO-07)
  if (c.status === "draft") return (
    <main className="shell max-w-6xl space-y-8 py-10">
      {head(c.template!.name, `Fill in your offer, check the preview, then generate. ${usage}.`)}
      <div className="grid gap-8 lg:grid-cols-[1fr_440px]">
        <form action={save} className="space-y-6">
          <input type="hidden" name="bid" value={b.id} /><input type="hidden" name="cid" value={c.id} />
          <fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold">Photo</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-xl border border-gray-200 bg-white text-xs text-gray-500 has-checked:ring-2 has-checked:ring-pine-600">
                <input type="radio" name="photo" value="" defaultChecked={!i.photo} className="sr-only" />Template colour</label>
              {b.photos.map((p) => (
                <label key={p.id} className="cursor-pointer overflow-hidden rounded-xl has-checked:ring-2 has-checked:ring-pine-600">
                  <input type="radio" name="photo" value={p.file} defaultChecked={i.photo === p.file} className="sr-only" />
                  <img src={photoUrl(p.file, true)} alt={p.alt} className="aspect-[4/3] w-full object-cover" /></label>
              ))}
            </div>
            <p className="hint">New photos go in through <Link href={`/dashboard/${b.id}#photos`} className="underline">Photos</Link> on your dashboard.</p>
          </fieldset>
          <div className="field"><label htmlFor="logo" className="label">Logo {b.logo && <span className="text-gray-400">(uploaded, choose a file to replace it)</span>}</label>
            <input id="logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" className="input" />
            <p className="hint">Square works best, at least 200 px. Without a logo we show your initials.</p></div>
          <div className="field"><label htmlFor="headline" className="label">Offer headline</label>
            <input id="headline" name="headline" required minLength={3} maxLength={60} defaultValue={i.headline} className="input" /><p className="hint">Up to 60 characters.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field"><label htmlFor="price" className="label">Starting price (₹) <span className="text-gray-400">optional</span></label>
              <input id="price" name="price" type="number" min={1} inputMode="numeric" defaultValue={i.price ?? ""} className="input font-mono" /></div>
            <div className="field"><label htmlFor="validTill" className="label">Valid till <span className="text-gray-400">optional</span></label>
              <input id="validTill" name="validTill" type="date" defaultValue={i.validTill ?? ""} className="input" /></div>
          </div>
          <fieldset className="space-y-2"><legend className="label mb-1">Highlights <span className="text-gray-400">up to three</span></legend>
            <div className="grid gap-2 sm:grid-cols-3">{[0, 1, 2].map((k) => (
              <input key={k} name={`h${k + 1}`} maxLength={30} defaultValue={i.highlights[k] ?? ""} placeholder={["Comfortable rooms", "Parking", "Meals"][k]} aria-label={`Highlight ${k + 1}`} className="input" />))}</div>
          </fieldset>
          <fieldset><legend className="label mb-2">Button</legend>
            <div className="flex flex-wrap gap-2">{Object.entries(CTAS).map(([k, l]) => (
              <label key={k} className="chip cursor-pointer has-checked:bg-ink has-checked:text-white"><input type="radio" name="cta" value={k} defaultChecked={i.cta === k} className="sr-only" />{l}</label>))}</div>
          </fieldset>
          <div className="flex flex-wrap gap-2 border-t border-gray-200 pt-5">
            <button name="intent" value="preview" className="btn-ghost h-11">Save and preview</button>
            <button name="intent" value="generate" className="btn-primary h-11"><Sparkle size={16} />Generate creative</button>
          </div>
        </form>
        <aside id="preview" className="scroll-mt-24 space-y-2 lg:sticky lg:top-24 lg:self-start">
          <p className="eyebrow">Preview, saved {new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</p>
          <img src={img("feed", v)} alt="Preview of your feed post" width={1080} height={1080} className="w-full rounded-[1.25rem] border border-gray-200" />
          <p className="hint">Change anything and press “Save and preview” to see it here. Your progress is kept.</p>
        </aside>
      </div>
    </main>
  );

  // Step 5: downloads, caption and tracking link (PROMO-06, PROMO-08, PROMO-09)
  const url = `${SITE}/go/${c.code}`, cap = caption(b, i, url);
  const accounts = c.status === "active" ? await db.socialAccount.findMany({ where: { businessId: b.id, platform: { not: "youtube" } } }) : [];
  return (
    <main className="shell max-w-6xl space-y-8 py-10">
      {head(c.name, c.status === "removed" ? "This creative was taken down by YatraKhoj and can't be downloaded." : "Download a size, copy the caption, and post it. Every tap on the link shows up under Campaign links on your dashboard.")}
      {c.status !== "removed" && <>
        <div className="grid gap-5 md:grid-cols-[1fr_0.56fr_1fr] md:items-start">
          {(Object.keys(SIZES) as Size[]).map((s) => (
            <figure key={s} className="space-y-2">
              <img src={img(s, v)} alt={SIZE_LABEL[s]} width={SIZES[s][0]} height={SIZES[s][1]} className="w-full rounded-[1rem] border border-gray-200" />
              <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">{SIZE_LABEL[s]}
                <span className="flex gap-1">{(["png", "jpg"] as const).map((f) => <a key={f} href={img(s, `&fmt=${f}&dl=1`)} className="btn-ghost h-8 px-3 text-xs uppercase"><DownloadSimple size={14} />{f}</a>)}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-2"><label htmlFor="caption" className="label">Caption</label>
            <textarea id="caption" readOnly rows={9} value={cap} className="input h-auto w-full py-3 font-mono text-xs" /><CopyButton text={cap} label="Copy caption" /></div>
          <div className="space-y-2"><label htmlFor="link" className="label">Tracking link</label>
            <input id="link" readOnly value={url} className="input w-full font-mono text-xs" />
            <div className="flex flex-wrap gap-2"><CopyButton text={url} label="Copy link" />
              <a href={`/go/${c.code}/qr`} download={`yatrakhoj-${c.code}.svg`} className="btn-ghost h-9 px-4"><QrCode size={16} />QR code</a></div></div>
        </div>
      </>}
      {c.status === "active" && (
        <section className="space-y-2"><h2 className="text-sm font-semibold">Post it</h2>
          {accounts.length ? <div className="flex flex-wrap gap-2">{accounts.map((a) => {
            const why = a.status !== "ok" ? "stopped working, reconnect it on your dashboard" : !canPublish(a.platform as Platform) ? "direct posting opens once Meta approves it" : null;
            return (
              <form key={a.id} action={post}><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="cid" value={c.id} /><input type="hidden" name="aid" value={a.id} />
                <button disabled={!!why} title={why ?? undefined} className="btn-primary h-10 disabled:opacity-50"><ShareNetwork size={16} />Post feed image to {a.name}</button></form>);
          })}</div> : <p className="text-sm text-gray-600">Connect Facebook or Instagram under <Link href={`/dashboard/${b.id}#social`} className="underline">Social accounts</Link> to post from here.</p>}
          {accounts.some((a) => a.status !== "ok" || !canPublish(a.platform as Platform)) && <p className="hint">Until then, download a size above and post it yourself with the caption.</p>}
        </section>
      )}
      <form action={start} className="border-t border-gray-200 pt-5"><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="from" value={c.id} />
        <button className="btn-ghost h-10"><ArrowsClockwise size={16} />Make another like this</button></form>
    </main>
  );
}
