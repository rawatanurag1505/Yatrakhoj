"use server";
import { cookies } from "next/headers";

// Setting a cookie in a server action re-renders the current page in the new language
export async function setLang(f: FormData) {
  (await cookies()).set("lang", f.get("lang") === "hi" ? "hi" : "en", { maxAge: 365 * 86400, path: "/", sameSite: "lax" });
}
