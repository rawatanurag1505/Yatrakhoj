import PolicyPage from "@/components/PolicyPage";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { publicRichPage } from "@/lib/pages";
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const lang = await getLang(), p = await publicRichPage("sponsored-content-policy", lang);
  return {
    title: p.seoTitle || p.content.title, description: p.metaDescription, alternates: alternates(lang, "/sponsored-content-policy"),
    ...(lang === "hi" && { openGraph: { locale: "hi_IN" } }),
  };
}

export default async function Page() {
  const lang = await getLang(), p = await publicRichPage("sponsored-content-policy", lang);
  return <PolicyPage {...p.content} />;
}
