"use server";
import { redirect } from "next/navigation";
import { emailLogin, isAdminAccount, isStaff, loginProblem, setEmailLogin } from "@/lib/account";
import { db } from "@/lib/db";
import { checkOtp, checkPassword, digest, requestOtp, verifyOtp } from "@/lib/auth";
import { clientIp, limit } from "@/lib/limit";
import { audit } from "@/lib/admin";
import { createSession, endSession, safeNext } from "@/lib/session";

const MOBILE = /^\d{10}$/;

export async function sendCode(mobile: string) {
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
  if ((ip && !(await limit(`pw-ip:${digest(ip)}`, 30, 3600_000))) || !(await limit(`pw:${digest(email)}`, 10, 3600_000)))
    return { error: "Too many attempts. Try again later, or log in with a mobile code." };
  const u = await emailLogin(email, password);
  if (!u) return { error: "Wrong email or password, or the email isn't confirmed yet. You can log in with a mobile code instead." };
  if (isStaff(u)) {
    const r = code ? await checkOtp(u.mobile, String(code)) : await requestOtp(u.mobile);
    if (!r.ok) return { error: r.error };
    if (!code) return { sentTo: u.mobile.slice(-4) };
  }
  await createSession(u.id);
  if (isAdminAccount(u)) await audit(u.id, "admin.login", `user:${u.id}`); // RBAC-07
  redirect(safeNext(next));
}

export async function verifyCode(mobile: string, code: string, password: string, next: string, signup?: Signup) {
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

export async function logout(fd: FormData) {
  await endSession(fd.get("all") === "1");
  redirect("/");
}
