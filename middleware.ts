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
    if (!isLocalized(inner)) return NextResponse.redirect(new URL(inner + search, req.url), 308); // /hi/dashboard -> /dashboard
    headers.set("x-lang", "hi");
    const url = req.nextUrl.clone();
    url.pathname = inner;
    return remember(NextResponse.rewrite(url, { request: { headers } }), "hi");
  }
  if (!isLocalized(pathname)) return NextResponse.next();
  headers.set("x-lang", "en");
  return remember(NextResponse.next({ request: { headers } }), "en");
}

export const config = { matcher: ["/((?!_next/|api/|media/|icon.svg|.*\\..*).*)"] };
