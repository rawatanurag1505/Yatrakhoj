import PolicyPage from "@/components/PolicyPage";
import { alternates } from "@/lib/langurl";
import { getLang } from "@/lib/lang";
import { publicRichPage } from "@/lib/pages";
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const lang = await getLang(), p = await publicRichPage("refund-policy", lang);
  return {
    title: p.seoTitle || p.content.title, description: p.metaDescription, alternates: alternates(lang, "/refund-policy"),
    ...(lang === "hi" && { openGraph: { locale: "hi_IN" } }),
  };
}

// PAY-11: refund policy
export default async function Page() {
  const lang = await getLang(), p = await publicRichPage("refund-policy", lang);
  return <PolicyPage {...p.content} />;
}
