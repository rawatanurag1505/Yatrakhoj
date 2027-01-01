import { NextResponse, type NextRequest } from "next/server";
import { isHiPath, isLocalized, stripHi } from "@/lib/langurl";

// /hi/... renders the normal page in Hindi; other public URLs render in English whatever the cookie says, so a URL always means one language.
// The language of the last public page also goes into the cookie, so the signed-in screens you click through to (which follow the cookie)
// match the page you came from. Needed because Next reuses the header from the previous page on soft navigation.
const remember = (res: NextResponse, lang: "hi" | "en") => (res.cookies.set("lang", lang, { path: "/", maxAge: 365 * 86400 }), res);

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.delete("x-lang"); // only we set it
  if (isHiPath(pathname)) {
    const inner = stripHi(pathname);
    // Next wants an absolute URL here, and behind a TLS proxy req.url is https://localhost:3300, so use the public address
    if (!isLocalized(inner)) return NextResponse.redirect(new URL(inner + search, process.env.SITE_URL ?? req.url), 308); // /hi/dashboard -> /dashboard
    headers.set("x-lang", "hi");
    // the /hi/x -> /x rewrite itself is in next.config.ts: a rewrite built here breaks behind a TLS proxy (Next tries to proxy it over https to our http port)
    return remember(NextResponse.next({ request: { headers } }), "hi");
  }
  if (!isLocalized(pathname)) return NextResponse.next();
  headers.set("x-lang", "en");
  return remember(NextResponse.next({ request: { headers } }), "en");
}

// The video upload is left out: it is up to 100 MB, and middleware would hold and cut the body.
export const config = { matcher: ["/((?!_next/|api/|media/|icon.svg|dashboard/[^/]+/video$|.*\\..*).*)"] };
