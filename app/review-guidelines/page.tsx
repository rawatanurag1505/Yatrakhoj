import PolicyPage from "@/components/PolicyPage";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { publicRichPage } from "@/lib/pages";
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const lang = await getLang(), p = await publicRichPage("review-guidelines", lang);
  return {
    title: p.seoTitle || p.content.title, description: p.metaDescription, alternates: alternates(lang, "/review-guidelines"),
    ...(lang === "hi" && { openGraph: { locale: "hi_IN" } }),
  };
}

// REV-11: the rules lib/reviews.ts and our moderators apply
export default async function Page() {
  const lang = await getLang(), p = await publicRichPage("review-guidelines", lang);
  return <PolicyPage {...p.content} />;
}
