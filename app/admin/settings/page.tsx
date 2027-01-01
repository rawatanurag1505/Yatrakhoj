import Link from "next/link";
import { redirect } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import Section from "@/components/Section";
import { audit, requireAdmin } from "@/lib/admin";
import { NETWORKS } from "@/lib/authors";
import { mailOn } from "@/lib/email";
import { otpOn } from "@/lib/auth";
import { publicPage, txt } from "@/lib/pages";
import { ALERTS, DEFAULT_DESCRIPTION, DEFAULT_TITLE, saveSettings, siteSettings } from "@/lib/settings";
export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const FIELDS = { contact: ["phone", "whatsapp", "address"], seo: ["title", "description", "google", "ga", "clarity"], notify: ["alertEmail"] };

async function save(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), part = String(fd.get("part")) as keyof typeof FIELDS;
  if (!FIELDS[part]) redirect("/admin/settings");
  const input: Record<string, string> = Object.fromEntries(FIELDS[part].map((k) => [k, String(fd.get(k) ?? "")]));
  // the raw values, so saveSettings can refuse a bad address instead of dropping it
  if (part === "contact") input.links = JSON.stringify(Object.fromEntries(NETWORKS.map(([n]) => [n, String(fd.get(`link_${n}`) ?? "")])));
  if (part === "notify") for (const [k] of ALERTS) input[`alert.${k}`] = fd.get(`alert.${k}`) ? "" : "off";
  const error = await saveSettings(input);
  if (!error) await audit(admin.id, "settings.update", `setting:${part}`);
  redirect(`/admin/settings?msg=${encodeURIComponent(error ?? "Saved.")}`);
}

// Status only: the keys live in the server's environment and are never read into the page.
const SERVICES: [string, string, string[]][] = [
  ["Email", "Confirmations, password resets, invoices and alerts", ["RESEND_API_KEY", "EMAIL_FROM"]],
  ["Spam protection", "reCAPTCHA v3 on blog comments, reviews and the contact form", ["RECAPTCHA_SITE_KEY", "RECAPTCHA_SECRET_KEY"]],
  ["Text messages", otpOn() ? "Login codes and renewal reminders" : "Renewal reminders. Login codes are switched off (OTP_ENABLED=0)", ["MSG91_AUTH_KEY", "MSG91_TEMPLATE_OTP", "MSG91_TEMPLATE_RENEWAL"]],
  ["Online payments", "Razorpay checkout", ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]],
  ["WhatsApp messages", "Sent from the business number", ["WA_PHONE_NUMBER_ID", "WA_ACCESS_TOKEN"]],
  ["Browser notifications", "Needs a redeploy after adding, not just a restart", ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]],
  ["Facebook and Instagram", "Connecting owners' pages", ["META_APP_ID", "META_APP_SECRET"]],
  ["YouTube", "Connecting owners' channels", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]],
];

export default async function Settings({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin("super");
  const [{ msg }, s, contact] = await Promise.all([searchParams, siteSettings(), publicPage("contact", "en")]);
  const emails = [txt(contact.content, "generalEmail"), txt(contact.content, "partnerEmail")].filter(Boolean).join(", ");
  const link = "font-semibold text-pine-700 underline", form = "grid gap-4 py-4 sm:grid-cols-2";
  const submit = <div className="sm:col-span-2"><button className="btn-primary h-11 px-6">Save</button></div>;
  return (
    <main className="max-w-3xl space-y-8">
      <PageHeader title="Settings" sub="Changes show on the site straight away." />
      {msg && <p role="status" className="notice">{msg}</p>}

      <Section title="Contact details" sub="Shown in the footer and on the Contact page. Empty fields are hidden.">
        <form action={save} className={form}><input type="hidden" name="part" value="contact" />
          <label className="label">Phone<input name="phone" type="tel" defaultValue={s.phone} maxLength={20} className="input" /></label>
          <label className="label">WhatsApp number<input name="whatsapp" type="tel" defaultValue={s.whatsapp} maxLength={16} className="input" /></label>
          <label className="label sm:col-span-2">Address<textarea name="address" defaultValue={s.address} maxLength={200} rows={2} className="input" /></label>
          {NETWORKS.map(([k, label]) => <label key={k} className="label">{label}<input name={`link_${k}`} type="url" defaultValue={s.links[k] ?? ""} maxLength={200} placeholder="https://" className="input" /></label>)}
          {submit}
        </form>
        <p className="py-3 text-gray-600">Email addresses ({emails || "none yet"}) are edited on the <Link href="/admin/pages" className={link}>Contact page</Link>. Company name and GSTIN for invoices are under <Link href="/admin/payments" className={link}>Payments</Link>.</p>
      </Section>

      <Section title="Search engines and analytics" sub={<>The title and description are used by pages that don&apos;t set their own. The home page&apos;s are edited under <Link href="/admin/pages" className={link}>Pages</Link>.</>}>
        <form action={save} className={form}><input type="hidden" name="part" value="seo" />
          <label className="label sm:col-span-2">Default title<input name="title" defaultValue={s.title} maxLength={70} placeholder={DEFAULT_TITLE} className="input" /></label>
          <label className="label sm:col-span-2">Default description<textarea name="description" defaultValue={s.description} maxLength={200} rows={2} placeholder={DEFAULT_DESCRIPTION} className="input" /></label>
          <label className="label">Search Console verification code<input name="google" defaultValue={s.google} maxLength={100} className="input font-mono" /></label>
          <label className="label">Google Analytics or Tag Manager ID<input name="ga" defaultValue={s.ga} maxLength={20} placeholder="GTM-XXXXXXX or G-XXXXXXXXXX" className="input font-mono" /></label>
          <label className="label">Microsoft Clarity project ID<input name="clarity" defaultValue={s.clarity} maxLength={20} placeholder="abc123defg" className="input font-mono" /></label>
          {submit}
        </form>
      </Section>

      <Section title="Admin alerts" sub="Sent to every admin's notification inbox.">
        <form action={save} className={form}><input type="hidden" name="part" value="notify" />
          <fieldset className="space-y-2 sm:col-span-2"><legend className="sr-only">Alert me about</legend>
            {ALERTS.map(([k, label]) => <label key={k} className="flex items-center gap-2.5"><input type="checkbox" name={`alert.${k}`} defaultChecked={!s.off.includes(k)} className="size-4" />{label}</label>)}
          </fieldset>
          <label className="label sm:col-span-2">Also email the alerts to (optional, at most 20 an hour)<input name="alertEmail" type="email" defaultValue={s.alertEmail} maxLength={120} className="input" /></label>
          {!mailOn() && <p className="text-gray-600 sm:col-span-2">Email isn&apos;t switched on yet, so nothing is emailed for now.</p>}
          {submit}
        </form>
      </Section>

      <Section title="Integrations" sub="Keys are added on the server, never here, so they can't be read or changed from the website.">
        {SERVICES.map(([name, use, env]) => {
          const missing = env.filter((k) => !process.env[k]);
          return (
            <div key={name} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3">
              <div><p className="font-semibold text-pine-900">{name}</p><p className="text-gray-600">{use}</p>{missing.length > 0 && <p className="font-mono text-xs break-all text-gray-500">Missing: {missing.join(", ")}</p>}</div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${missing.length ? "bg-gray-100 text-gray-700" : "bg-green-100 text-green-800"}`}>{missing.length ? "Not set up" : "On"}</span>
            </div>
          );
        })}
      </Section>
    </main>
  );
}
