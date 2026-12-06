import { cookies, headers } from "next/headers";
import type { Lang } from "./i18n";

// Public pages take their language from the URL (/hi/... or not), which the middleware passes along as x-lang (see lib/langurl.ts).
// Every other page, such as the dashboard, follows the cookie the language button sets.
export const getLang = async (): Promise<Lang> => {
  const fromUrl = (await headers()).get("x-lang");
  if (fromUrl === "hi" || fromUrl === "en") return fromUrl;
  return (await cookies()).get("lang")?.value === "hi" ? "hi" : "en";
};
