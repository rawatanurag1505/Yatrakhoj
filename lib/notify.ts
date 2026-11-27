// SMS via MSG91 Flow (NOT-02). Indian SMS needs DLT-registered templates: register each text below on DLT and in
// MSG91 with {#var#} in place of each ${v[n]}, then put the MSG91 template ids in env. Without MSG91_AUTH_KEY, dev logs instead.
const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";
const TEMPLATES = {
  otp: { env: "MSG91_TEMPLATE_OTP", text: (v: string[]) => `${v[0]} is your YatraKhoj login code. It expires in 5 minutes.` },
  renewal: { env: "MSG91_TEMPLATE_RENEWAL", text: (v: string[]) => `YatraKhoj: your ${v[0]} plan for ${v[1]} ends in ${v[2]} day(s). Renew: ${SITE()}/dashboard/${v[3]}/billing` },
};

// mobile: 10 digits. DLT variables are capped at 30 characters each, so longer values are cut.
export async function sendSms(mobile: string, kind: keyof typeof TEMPLATES, ...vars: (string | number)[]) {
  const t = TEMPLATES[kind], v = vars.map((x) => String(x).slice(0, 30)), key = process.env.MSG91_AUTH_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("MSG91_AUTH_KEY is not set");
    return console.log(`[dev SMS] ${mobile}: ${t.text(v)}`);
  }
  const templateId = process.env[t.env];
  if (!templateId) throw new Error(`${t.env} is not set`);
  const r = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST", signal: AbortSignal.timeout(10_000),
    headers: { authkey: key, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [{ mobiles: `91${mobile}`, ...Object.fromEntries(v.map((x, i) => [`VAR${i + 1}`, x])) }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.type !== "success") throw new Error(`MSG91: ${j.message ?? r.status}`);
}
