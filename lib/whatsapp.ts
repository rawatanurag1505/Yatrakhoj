// NOT-03: WhatsApp through Meta's Cloud API, template messages only (same call SamparkApp uses).
// Without WA_ACCESS_TOKEN, dev logs instead; production refuses to send, like lib/notify.ts.
const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";

// Submit each text below to Meta as a template with the same name, language en, and {{1}}, {{2}} for the variables.
// New enquiry and renewal are UTILITY; "update" is MARKETING (only for people who opted in to offers).
export const WA_TEMPLATES = {
  yk_new_enquiry: { category: "UTILITY", text: (v: string[]) => `YatraKhoj: new enquiry from ${v[0]} for ${v[1]}. Open: ${SITE()}/enquiries` },
  yk_renewal: { category: "UTILITY", text: (v: string[]) => `YatraKhoj: your ${v[0]} plan for ${v[1]} ends in ${v[2]} day(s). Renew: ${SITE()}/dashboard/${v[3]}/billing` },
  yk_referral: { category: "UTILITY", text: (v: string[]) => `YatraKhoj: ${v[0]} paid for a plan using your referral code, so you now have a renewal credit. See it: ${SITE()}/dashboard/${v[1]}/billing` },
  yk_update: { category: "MARKETING", text: (v: string[]) => `YatraKhoj update: ${v[0]}` },
} as const;
export type WaTemplate = keyof typeof WA_TEMPLATES;

// Meta rejects template variables with newlines, tabs or runs of spaces, and long ones
const clean = (x: string | number) => String(x).replace(/\s+/g, " ").trim().slice(0, 300);

// mobile: 10 digits. Returns Meta's message id, or "dev" when only logged. Throws on a refusal so the caller can log it.
export async function sendWhatsApp(mobile: string, template: WaTemplate, ...vars: (string | number)[]): Promise<string> {
  const v = vars.map(clean), key = process.env.WA_ACCESS_TOKEN, phoneId = process.env.WA_PHONE_NUMBER_ID;
  if (!key || !phoneId) {
    if (process.env.NODE_ENV === "production") throw new Error("WA_ACCESS_TOKEN or WA_PHONE_NUMBER_ID is not set");
    console.log(`[dev WhatsApp] ${mobile}: ${WA_TEMPLATES[template].text(v)}`);
    return "dev";
  }
  const r = await fetch(`https://graph.facebook.com/${process.env.WA_API_VERSION ?? "v23.0"}/${phoneId}/messages`, {
    method: "POST", signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", recipient_type: "individual", to: `91${mobile}`, type: "template",
      template: { name: template, language: { code: "en" }, components: v.length ? [{ type: "body", parameters: v.map((text) => ({ type: "text", text })) }] : [] },
    }),
  });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
  const id = j.messages?.[0]?.id;
  if (!r.ok || !id) throw new Error(`Meta ${j.error?.code ?? r.status}: ${j.error?.message ?? "no message id"}`);
  return id; // accepted, not delivered: delivery arrives by webhook (ponytail: status webhook not built, rows stay "sent")
}
