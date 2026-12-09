import Link from "@/components/L";
import { ArrowUpRight, Briefcase, Buildings, ChatCircleText, Clock, Envelope, MapPin, Suitcase } from "@phosphor-icons/react/dist/ssr";
import Ridges from "@/components/Ridges";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { sendMessage } from "./actions";
import { REASONS } from "./reasons";

export async function generateMetadata() {
  return { title: "Contact us", description: "Questions about YatraKhoj, a listing or a partnership: send us a message.", alternates: alternates(await getLang(), "/contact") };
}

// Addresses come from the environment; a channel with no address set is simply not shown (the form always works).
const HELLO = process.env.CONTACT_EMAIL, PARTNERS = process.env.PARTNER_EMAIL;
const HOURS = "Monday–Saturday · 9:30 AM–6:30 PM IST";
const ERRORS: Record<string, string> = { invalid: "Please check the fields and try again.", limit: "You have sent several messages today. Please wait for our reply." };

const FAQ = [
  ["How can I list my travel business?", "Choose a listing or partnership topic in the form and tell us about your service and destination, or list it yourself from the “List your business” button."],
  ["Can YatraKhoj help with a booking?", "YatraKhoj helps travellers discover local providers. Confirm availability, pricing, payment and booking terms directly with the provider."],
  ["What should I include in my message?", "Your destination or business, the kind of help you need and any useful reference details."],
];

export default async function Contact({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  const ask = "text-xs font-extrabold tracking-wider text-gray-600 uppercase";
  return (
    <main className="shell space-y-16 py-10 md:py-14">
      <section className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5">
          <p className="eyebrow">We’re here to help</p>
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl">Let’s make your next journey easier.</h1>
          <p className="max-w-[52ch] text-gray-600">Have a question about YatraKhoj, need help with a listing, or want to bring your business on board? Send us a message and tell us how we can help.</p>
          <div className="flex flex-wrap gap-3"><a href="#contact" className="btn-primary">Contact our team <ArrowUpRight size={16} /></a><Link href="/register" className="btn-ghost">List your business</Link></div>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl"><Ridges seed="contact" className="size-full" /><span className="absolute top-[18%] left-[16%] grid size-14 place-items-center rounded-full bg-orange-500 text-pine-900 shadow-lg"><MapPin size={28} weight="fill" /></span></div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[[Envelope, "Email enquiries", "General questions and traveller support", HELLO], [Briefcase, "Business partnerships", "Listings, collaborations and operators", PARTNERS], [Clock, "Response hours", HOURS, ""]].map(([I, h, p, mail]) => {
          const Icon = I as typeof Envelope;
          return (
            <article key={h as string} className="panel flex gap-4 p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><Icon size={22} /></span>
              <div className="space-y-1"><h2 className="font-bold text-pine-800">{h as string}</h2><p className="text-sm text-gray-600">{p as string}</p>
                {mail ? <a href={`mailto:${mail}`} className="text-sm font-bold text-green-600 hover:underline">{mail as string}</a> : null}</div>
            </article>
          );
        })}
      </section>

      <section id="contact" className="scroll-mt-32 space-y-6">
        <div className="space-y-2"><p className="eyebrow">Send us a message</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">How can we help you?</h2>
          <p className="max-w-[60ch] text-gray-600">Choose the reason for your enquiry and share a few details so we can direct it to the right team.</p></div>
        <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        {sent ? <div role="status" className="rounded-2xl border border-green-200 bg-green-50 px-5 py-4 text-green-800"><b>Thank you, your message is with us.</b> We reply during business hours.</div>
          : <form action={sendMessage} className="panel grid gap-5 p-6 md:grid-cols-2 md:p-8">
            {error && <p role="alert" className="notice md:col-span-2">{ERRORS[error] ?? ERRORS.invalid}</p>}
            <div className="field"><label htmlFor="name" className={ask}>Full name *</label><input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" placeholder="Your name" className="input" /></div>
            <div className="field"><label htmlFor="email" className={ask}>Email address *</label><input id="email" name="email" type="email" required maxLength={120} autoComplete="email" placeholder="you@example.com" className="input" /></div>
            <div className="field"><label htmlFor="phone" className={ask}>Phone number</label><input id="phone" name="phone" type="tel" maxLength={20} autoComplete="tel" placeholder="+91 98765 43210" className="input" /></div>
            <div className="field"><label htmlFor="reason" className={ask}>Enquiry type *</label>
              <select id="reason" name="reason" required defaultValue="" className="input"><option value="" disabled>Choose a topic</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div className="field md:col-span-2"><label htmlFor="subject" className={ask}>Subject *</label><input id="subject" name="subject" required minLength={3} maxLength={120} placeholder="What is your message about?" className="input" /></div>
            <div className="field md:col-span-2"><label htmlFor="message" className={ask}>Your message *</label><textarea id="message" name="message" required minLength={10} maxLength={3000} rows={6} placeholder="Tell us a little about your question or request…" className="w-full px-3.5 py-3 text-[15px]" /></div>
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
            <div className="flex flex-wrap items-center gap-4 md:col-span-2"><button className="btn-primary h-12 px-6">Submit enquiry <ArrowUpRight size={16} /></button><span className="text-xs text-gray-500">We’ll use your details to respond to your enquiry.</span></div>
          </form>}
          <aside className="panel space-y-5 p-6">
            <div><h3 className="text-lg font-bold text-pine-800">Contact information</h3><p className="text-sm text-gray-500">Choose the best channel for your enquiry.</p></div>
            {[[Envelope, "General enquiries", "General questions and traveller assistance", HELLO], [Buildings, "Business & listings", "Hotels, cabs, tours and local services", PARTNERS], [MapPin, "Our roots", "Inspired by Uttarakhand, India. Connecting travellers with local services.", ""], [Clock, "Business hours", HOURS, ""]].map(([I, h, p, mail]) => {
              const Icon = I as typeof Envelope;
              return (
                <div key={h as string} className="flex gap-3.5"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600"><Icon size={20} /></span>
                  <div className="space-y-0.5 text-sm"><h4 className="font-bold text-pine-800">{h as string}</h4>{mail ? <a href={`mailto:${mail}`} className="block font-bold text-green-600 hover:underline">{mail as string}</a> : null}<p className="text-gray-600">{p as string}</p></div></div>
              );
            })}
            <div className="relative aspect-[16/9] overflow-hidden rounded-2xl"><Ridges seed="contact-map" className="size-full" />
              <p className="absolute inset-x-3 bottom-3 rounded-xl bg-white/95 px-4 py-2.5 text-sm"><b className="block text-pine-800">Rooted in Uttarakhand</b><span className="text-xs text-gray-500">Travel discovery, wherever you go</span></p></div>
          </aside>
        </div>
      </section>

      <section className="space-y-6">
        <div className="space-y-2"><p className="eyebrow">A helpful connection</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">Contact the right team</h2></div>
        <div className="grid gap-4 md:grid-cols-3">
          {[[Suitcase, "Planning a trip?", "Ask for help finding the right type of local travel service."], [Briefcase, "Own a travel business?", "Tell us about listing your hotel, homestay, taxi, tour service or restaurant."], [ChatCircleText, "Have feedback?", "Share a suggestion, report an issue or tell us how we can improve."]].map(([I, h, p]) => {
            const Icon = I as typeof Suitcase;
            return <article key={h as string} className="rounded-[1.125rem] border border-gray-200 bg-snow p-6"><Icon size={26} className="text-orange-600" /><h3 className="mt-3 font-bold text-pine-800">{h as string}</h3><p className="mt-1 text-sm text-gray-600">{p as string}</p></article>;
          })}
        </div>
      </section>

      <section className="space-y-6">
        <div className="space-y-2"><p className="eyebrow">Good to know</p><h2 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">Frequently asked questions</h2></div>
        <div className="grid gap-4 md:grid-cols-3">{FAQ.map(([q, a]) => <article key={q} className="panel p-5"><h3 className="font-bold text-pine-800">{q}</h3><p className="mt-2 text-sm leading-relaxed text-gray-600">{a}</p></article>)}</div>
      </section>
    </main>
  );
}
