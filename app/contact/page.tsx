import Captcha from "@/components/Captcha";
import Link from "@/components/L";
import { ArrowUpRight, Briefcase, Buildings, ChatCircleText, Clock, Envelope, MapPin, Suitcase } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import { captchaKey } from "@/lib/captcha";
import SiteContact from "@/components/SiteContact";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { faqList, pairList, publicPage, txt } from "@/lib/pages";
import { sendMessage } from "./actions";
import { REASONS } from "./reasons";

export async function generateMetadata() {
  const lang = await getLang(), page = await publicPage("contact", lang);
  return { title: page.seoTitle || "Contact us", description: page.metaDescription, alternates: alternates(lang, "/contact") };
}
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = { invalid: "Please check the fields and try again.", limit: "You have sent several messages today. Please wait for our reply.", captcha: "The spam check didn’t finish. Reload or turn off your ad blocker, then send again, or email us." };
const HELP_ICONS = [Suitcase, Briefcase, ChatCircleText] as const;

export default async function Contact({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const lang = await getLang();
  const [page, { sent, error }] = await Promise.all([publicPage("contact", lang), searchParams]);
  const c = page.content, ask = "text-xs font-extrabold tracking-wider text-gray-600 uppercase";
  const generalEmail = txt(c, "generalEmail"), partnerEmail = txt(c, "partnerEmail");
  const cards = [
    { Icon: Envelope, h: txt(c, "generalTitle"), p: txt(c, "generalText"), mail: generalEmail },
    { Icon: Briefcase, h: txt(c, "partnerTitle"), p: txt(c, "partnerText"), mail: partnerEmail },
    { Icon: Clock, h: txt(c, "hoursTitle"), p: txt(c, "hoursText"), mail: "" },
  ].filter((x) => x.h || x.p || x.mail);
  const channels = [
    { Icon: Envelope, h: txt(c, "generalChannelTitle"), p: txt(c, "generalChannelText"), mail: generalEmail },
    { Icon: Buildings, h: txt(c, "partnerChannelTitle"), p: txt(c, "partnerChannelText"), mail: partnerEmail },
    { Icon: MapPin, h: txt(c, "rootsTitle"), p: txt(c, "rootsText"), mail: "" },
    { Icon: Clock, h: txt(c, "asideHoursTitle"), p: txt(c, "hoursText"), mail: "" },
  ].filter((x) => x.h || x.p || x.mail);
  const help = pairList(c, "helpItems"), faqs = faqList(c, "faqs");
  const primaryLabel = txt(c, "primaryLabel"), primaryHref = txt(c, "primaryHref");
  const secondaryLabel = txt(c, "secondaryLabel"), secondaryHref = txt(c, "secondaryHref");

  return (
    <main className="shell space-y-16 py-10 md:py-14">
      <section className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5">
          {txt(c, "heroEyebrow") && <p className="eyebrow">{txt(c, "heroEyebrow")}</p>}
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl">{txt(c, "heroTitle")}</h1>
          {txt(c, "heroLede") && <p className="max-w-[52ch] text-gray-600">{txt(c, "heroLede")}</p>}
          <div className="flex flex-wrap gap-3">
            {primaryLabel && primaryHref && <Link href={primaryHref} className="btn-primary">{primaryLabel} <ArrowUpRight size={16} /></Link>}
            {secondaryLabel && secondaryHref && <Link href={secondaryHref} className="btn-ghost">{secondaryLabel}</Link>}
          </div>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl"><Ridges seed="contact" className="size-full" /><span className="absolute top-[18%] left-[16%] grid size-14 place-items-center rounded-full bg-orange-500 text-white shadow-lg"><MapPin size={28} weight="fill" /></span></div>
      </section>

      {!!cards.length && (
        <section className="grid gap-4 md:grid-cols-3">
          {cards.map(({ Icon, h, p, mail }) => (
            <article key={h} className="panel flex gap-4 p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><Icon size={22} /></span>
              <div className="space-y-1"><h2 className="font-bold text-pine-800">{h}</h2><p className="text-sm text-gray-600">{p}</p>
                {mail ? <a href={`mailto:${mail}`} className="text-sm font-bold text-green-600 hover:underline">{mail}</a> : null}</div>
            </article>
          ))}
        </section>
      )}

      <section id="contact" className="scroll-mt-32 space-y-6">
        <div className="space-y-2">
          {txt(c, "formEyebrow") && <p className="eyebrow">{txt(c, "formEyebrow")}</p>}
          <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{txt(c, "formHeading")}</h2>
          {txt(c, "formLede") && <p className="max-w-[60ch] text-gray-600">{txt(c, "formLede")}</p>}
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        {sent ? <div role="status" className="rounded-2xl border border-green-200 bg-green-50 px-5 py-4 text-green-800"><b>Thank you, your message is with us.</b> We reply during business hours.</div>
          : <form action={sendMessage} className="panel grid gap-5 p-6 md:grid-cols-2 md:p-8">
            <input type="hidden" name="lang" value={lang} />
            {error && <p role="alert" className="notice md:col-span-2">{ERRORS[error] ?? ERRORS.invalid}</p>}
            <div className="field"><label htmlFor="name" className={ask}>Full name *</label><input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" placeholder="Your name" className="input" /></div>
            <div className="field"><label htmlFor="email" className={ask}>Email address *</label><input id="email" name="email" type="email" required maxLength={120} autoComplete="email" placeholder="you@example.com" className="input" /></div>
            <div className="field"><label htmlFor="phone" className={ask}>Phone number</label><input id="phone" name="phone" type="tel" maxLength={20} autoComplete="tel" placeholder="+91 98765 43210" className="input" /></div>
            <div className="field"><label htmlFor="reason" className={ask}>Enquiry type *</label>
              <select id="reason" name="reason" required defaultValue="" className="input"><option value="" disabled>Choose a topic</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div className="field md:col-span-2"><label htmlFor="subject" className={ask}>Subject *</label><input id="subject" name="subject" required minLength={3} maxLength={120} placeholder="What is your message about?" className="input" /></div>
            <div className="field md:col-span-2"><label htmlFor="message" className={ask}>Your message *</label><textarea id="message" name="message" required minLength={10} maxLength={3000} rows={6} placeholder="Tell us a little about your question or request…" className="w-full px-3.5 py-3 text-[15px]" /></div>
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
            {captchaKey() && <div className="md:col-span-2"><Captcha siteKey={captchaKey()} action="contact" lang={lang} /></div>}
            <div className="flex flex-wrap items-center gap-4 md:col-span-2"><button className="btn-primary h-12 px-6">Submit enquiry <ArrowUpRight size={16} /></button><span className="text-xs text-gray-500">We’ll use your details to respond to your enquiry.</span></div>
          </form>}
          <aside className="panel space-y-5 p-6">
            <div><h3 className="text-lg font-bold text-pine-800">{txt(c, "asideTitle")}</h3><p className="text-sm text-gray-500">{txt(c, "asideText")}</p></div>
            {channels.map(({ Icon, h, p, mail }) => (
              <div key={h} className="flex gap-3.5"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><Icon size={20} /></span>
                <div className="space-y-0.5 text-sm"><h4 className="font-bold text-pine-800">{h}</h4>{mail ? <a href={`mailto:${mail}`} className="block font-bold text-green-600 hover:underline">{mail}</a> : null}<p className="whitespace-pre-line text-gray-600">{p}</p></div></div>
            ))}
            <SiteContact className="text-gray-700" />
            <div className="relative aspect-[16/9] overflow-hidden rounded-2xl"><Ridges seed="contact-map" className="size-full" />
              {(txt(c, "mapTitle") || txt(c, "mapText")) && <p className="absolute inset-x-3 bottom-3 rounded-xl bg-white/95 px-4 py-2.5 text-sm">{txt(c, "mapTitle") && <b className="block text-pine-800">{txt(c, "mapTitle")}</b>}{txt(c, "mapText") && <span className="text-xs text-gray-500">{txt(c, "mapText")}</span>}</p>}</div>
          </aside>
        </div>
      </section>

      {!!help.length && (
        <section className="space-y-6">
          <div className="space-y-2">
            {txt(c, "helpEyebrow") && <p className="eyebrow">{txt(c, "helpEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{txt(c, "helpHeading")}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {help.map((item, i) => {
              const Icon = HELP_ICONS[i % HELP_ICONS.length];
              return <article key={i} className="rounded-[1.125rem] border border-gray-200 bg-snow p-6"><Icon size={26} className="text-orange-600" /><h3 className="mt-3 font-bold text-pine-800">{item.a}</h3><p className="mt-1 text-sm text-gray-600">{item.b}</p></article>;
            })}
          </div>
        </section>
      )}

      {!!faqs.length && (
        <section className="space-y-6">
          <div className="space-y-2">
            {txt(c, "faqEyebrow") && <p className="eyebrow">{txt(c, "faqEyebrow")}</p>}
            <h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{txt(c, "faqHeading")}</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">{faqs.map((f, i) => <article key={i} className="panel p-5"><h3 className="font-bold text-pine-800">{f.q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{f.a}</p></article>)}</div>
        </section>
      )}
    </main>
  );
}
