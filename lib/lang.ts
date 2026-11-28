import { cookies } from "next/headers";
import type { Lang } from "./i18n";

// Language is a cookie, not a URL prefix (ponytail: no hreflang alternates until Hindi gets its own URLs, SEO-13)
export const getLang = async (): Promise<Lang> => ((await cookies()).get("lang")?.value === "hi" ? "hi" : "en");
