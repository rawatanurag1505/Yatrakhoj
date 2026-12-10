"use server";
import { redirect } from "next/navigation";
import { checkPassword, requestOtp, verifyOtp } from "@/lib/auth";
import { audit } from "@/lib/admin";
import { createSession, endSession, safeNext } from "@/lib/session";

const MOBILE = /^\d{10}$/;

export async function sendCode(mobile: string) {
  if (!MOBILE.test(mobile)) return { error: "Enter a 10-digit mobile number." };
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
