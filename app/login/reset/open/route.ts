import { NextResponse } from "next/server";
import { RESET_COOKIE } from "@/lib/email";

// The emailed link lands here. The token moves into a cookie, so it never sits in the page address (history, analytics).
// Nothing is used up by opening it: mail scanners open links.
export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  const res = NextResponse.redirect(new URL("/login/reset", process.env.SITE_URL ?? req.url), 303);
  res.cookies.set(RESET_COOKIE, t.slice(0, 200), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/login/reset", maxAge: 3600 });
  return res;
}
