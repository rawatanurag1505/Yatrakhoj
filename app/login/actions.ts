"use server";
import { redirect } from "next/navigation";
import { checkPassword, digest, requestOtp, verifyOtp } from "@/lib/auth";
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

export async function verifyCode(mobile: string, code: string, password: string, next: string) {
  if (!MOBILE.test(mobile) || !/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code." };
  const r = await verifyOtp(mobile, code);
  if (!r.ok) return { error: r.error };
  if (r.value.blocked) return { error: "This account has been blocked. Contact YatraKhoj support." };
  // AUTH-06 / ADM-12: admin accounts need a password as a second factor
  if ((r.value.isAdmin || r.value.adminRoleId) && !checkPassword(password, r.value.passwordHash))
    return { error: "Admin sign-in needs the password. Use the admin login and request a new code." };
  await createSession(r.value.id);
  if (r.value.isAdmin || r.value.adminRoleId) await audit(r.value.id, "admin.login", `user:${r.value.id}`); // RBAC-07
  redirect(safeNext(next));
}

export async function logout(fd: FormData) {
  await endSession(fd.get("all") === "1");
  redirect("/");
}
