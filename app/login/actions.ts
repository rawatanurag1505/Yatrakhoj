"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { emailLogin, isAdminAccount, isStaff, loginProblem, registerWithPassword, requestReset, resetPassword, setEmailLogin } from "@/lib/account";
import { mailOn, RESET_COOKIE } from "@/lib/email";
import { sendConfirm } from "@/lib/preferences";
import { db } from "@/lib/db";
import { checkOtp, checkPassword, digest, otpOn, requestOtp, verifyOtp } from "@/lib/auth";
import { clientIp, limit, passwordAllowed } from "@/lib/limit";
import { audit } from "@/lib/admin";
import { createSession, endSession, safeNext } from "@/lib/session";

const MOBILE = /^\d{10}$/;
const NO_CODES = "Codes are switched off. Use your email and password.";

export async function sendCode(mobile: string) {
  if (!otpOn()) return { error: NO_CODES };
  if (!MOBILE.test(mobile)) return { error: "Enter a 10-digit mobile number." };
  // AUTH-08: each code costs an SMS, so one address can't ask for codes for endless numbers
  const ip = await clientIp();
  if (ip && !(await limit(`otp:${digest(ip)}`, 20, 3600_000))) return { error: "Too many codes requested. Try again later." };
  const r = await requestOtp(mobile);
  return r.ok ? {} : { error: r.error };
}

export type Signup = { name: string; email: string; password: string };

// Team accounts get two steps: the password sends a code to their mobile, and the second call carries that code.
export async function loginWithEmail(email: string, password: string, next: string, code = ""): Promise<{ error?: string; sentTo?: string }> {
  email = String(email).trim().toLowerCase(); password = String(password);
  const ip = await clientIp();
  if (!(await passwordAllowed(ip, email)))
    return { error: "Too many attempts. Try again later." };
  const u = await emailLogin(email, password);
  if (!u) return { error: otpOn() ? "Wrong email or password, or the email isn't confirmed yet. You can log in with a mobile code instead." : "Wrong email or password." };
  if (otpOn() && isStaff(u)) {
    const r = code ? await checkOtp(u.mobile, String(code)) : await requestOtp(u.mobile);
    if (!r.ok) return { error: r.error };
    if (!code) return { sentTo: u.mobile.slice(-4) };
    // password and code together: the account holder has this number
    await db.user.updateMany({ where: { id: u.id, mobileVerifiedAt: null }, data: { mobileVerifiedAt: new Date() } });
  }
  await createSession(u.id);
  if (isAdminAccount(u)) await audit(u.id, "admin.login", `user:${u.id}`); // RBAC-07
  redirect(safeNext(next));
}

export async function verifyCode(mobile: string, code: string, password: string, next: string, signup?: Signup) {
  if (!otpOn()) return { error: NO_CODES };
  if (!MOBILE.test(mobile) || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
  // checked before the code is used up, so a typo here doesn't cost another SMS
  const name = String(signup?.name ?? "").trim().slice(0, 60), email = String(signup?.email ?? "").trim(), pw = String(signup?.password ?? "");
  const problem = email || pw ? loginProblem(email, pw) : null;
  if (problem) return { error: problem };
  const r = await verifyOtp(mobile, code);
  if (!r.ok) return { error: r.error };
  if (r.value.blocked) return { error: "This account has been blocked. Contact YatraKhoj support." };
  // AUTH-06 / ADM-12: admin accounts need a password as a second factor
  if ((r.value.isAdmin || r.value.adminRoleId) && !checkPassword(password, r.value.passwordHash))
    return { error: "Admin sign-in needs the password. Use the admin login and request a new code." };
  if (name && !r.value.name) await db.user.update({ where: { id: r.value.id }, data: { name } });
  if (email && !isStaff(r.value)) await setEmailLogin(r.value, email, pw); // team accounts set theirs under My account
  await createSession(r.value.id);
  if (r.value.isAdmin || r.value.adminRoleId) await audit(r.value.id, "admin.login", `user:${r.value.id}`); // RBAC-07
  redirect(safeNext(next));
}

export async function signUp(input: Signup & { mobile: string }, next: string) {
  const ip = await clientIp();
  if (ip && !(await limit(`signup:${digest(ip)}`, 10, 3600_000))) return { error: "Too many attempts. Try again later." };
  const r = await registerWithPassword({ name: String(input.name), mobile: String(input.mobile), email: String(input.email), password: String(input.password) });
  if (!r.ok) return { error: r.error };
  after(() => sendConfirm(r.user));
  await createSession(r.user.id);
  redirect(safeNext(next));
}

const dropResetCookie = async () => (await cookies()).set(RESET_COOKIE, "", { path: "/login/reset", maxAge: 0 });

export async function forgotPassword(fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!mailOn()) redirect("/login/reset");
  const ip = await clientIp();
  if ((ip && !(await limit(`reset-ip:${digest(ip)}`, 10, 3600_000))) || !(await limit(`reset:${digest(email)}`, 3, 3600_000))) redirect("/login/reset?err=limit");
  await dropResetCookie(); // an old, dead link must not sit over the answer
  // sent after the response, so how long it takes doesn't say whether the address has an account
  after(() => requestReset(email).catch((e) => console.error("reset email failed", e)));
  redirect("/login/reset?sent=1");
}

export async function choosePassword(fd: FormData) {
  const password = String(fd.get("password") ?? "");
  if (password !== String(fd.get("again") ?? "")) redirect("/login/reset?err=match");
  const r = await resetPassword((await cookies()).get(RESET_COOKIE)?.value ?? "", password);
  if (r === "short") redirect("/login/reset?err=short");
  if (r === "expired") redirect("/login/reset");
  await dropResetCookie();
  redirect("/login?by=email&reset=1"); // not signed in here: team-style second steps stay on the normal log in
}

export async function logout(fd: FormData) {
  await endSession(fd.get("all") === "1");
  redirect("/");
}
