// Google reCAPTCHA v3 on the public forms: nothing to tick, Google scores each send from 0 (a bot) to 1 (a person).
// Off until both keys are in the server's environment.
export const captchaKey = () => (process.env.RECAPTCHA_SECRET_KEY && process.env.RECAPTCHA_SITE_KEY) || "";

export type CaptchaAction = "comment" | "review" | "contact";
// "low" = probably a person we can't be sure of: hold it for a look, never turn it away. "fail" = no proper answer: refuse.
export type Verdict = "ok" | "low" | "fail";

export async function checkCaptcha(fd: FormData, action: CaptchaAction): Promise<Verdict> {
  if (!captchaKey()) return "ok";
  const response = String(fd.get("g-recaptcha-response") ?? "");
  if (!response) return "fail";
  try {
    const r = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST", body: new URLSearchParams({ secret: process.env.RECAPTCHA_SECRET_KEY!, response }), signal: AbortSignal.timeout(8000) });
    const a = (await r.json()) as { success?: boolean; score?: number; action?: string; "error-codes"?: string[] };
    // no score means the keys are not v3 keys
    if (!a.success || a.action !== action || typeof a.score !== "number") { console.warn("captcha refused", action, a["error-codes"] ?? a.action ?? "no score"); return "fail"; }
    return a.score >= 0.5 ? "ok" : "low";
  } catch (e) { console.error("captcha not checked", e); return "fail"; }
}
