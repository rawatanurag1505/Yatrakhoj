import JsonLd from "@/components/JsonLd";
import { type Lang } from "@/lib/i18n";

// SEO-12: short questions and answers built only from what is listed, so they can't go stale or invent facts
export default function CategoryFaqs({ lang, place, kind, list }: { lang: Lang; place: string; kind: string; list: { name: string; priceFrom: number | null; rating: number; reviewCount: number; verifiedUntil: Date | null }[] }) {
  if (!list.length) return null;
  const hi = lang === "hi", prices = list.flatMap((b) => (b.priceFrom ? [b.priceFrom] : [])), best = [...list].filter((b) => b.reviewCount).sort((a, b) => b.rating - a.rating)[0];
  const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  const qa: [string, string][] = [
    [hi ? `${place} में ${kind} के कितने विकल्प हैं?` : `How many ${kind} options are there in ${place}?`, hi ? `YatraKhoj पर ${list.length} लिस्टिंग हैं।` : `${list.length} ${list.length === 1 ? "is" : "are"} listed on YatraKhoj.`],
    ...(prices.length ? [[hi ? `${place} में ${kind} का दाम कितना है?` : `What do ${kind} cost in ${place}?`, hi ? `दाम ${rs(Math.min(...prices))} से शुरू होते हैं। सही दाम के लिए पूछें।` : `Listed prices start from ${rs(Math.min(...prices))}. Ask the business for your dates.`] as [string, string]] : []),
    ...(best ? [[hi ? `${place} में सबसे अच्छी रेटिंग किसकी है?` : `Which of the ${kind} in ${place} is rated highest?`, hi ? `${best.name}, ${best.rating.toFixed(1)}/5 (${best.reviewCount} रिव्यू)।` : `${best.name}, rated ${best.rating.toFixed(1)} out of 5 from ${best.reviewCount} review${best.reviewCount === 1 ? "" : "s"}.`] as [string, string]] : []),
    [hi ? "बुकिंग कैसे करें?" : "How do I book?", hi ? "किसी लिस्टिंग से व्हाट्सऐप पर पूछें। भुगतान सीधे व्यवसाय को होता है।" : "Send an enquiry on WhatsApp from a listing. You pay the business directly."],
  ];
  return (
    <section className="mt-14 space-y-3">
      <JsonLd data={{ "@type": "FAQPage", mainEntity: qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
      <h2 className="text-xl font-extrabold tracking-[-0.02em] text-pine-800">{hi ? "अक्सर पूछे जाने वाले प्रश्न" : "Common questions"}</h2>
      <dl className="max-w-[65ch] divide-y divide-gray-200 rounded-[1.125rem] border border-gray-200">{qa.map(([q, a]) => <div key={q} className="p-4"><dt className="font-bold text-pine-800">{q}</dt><dd className="mt-1 text-sm text-gray-600">{a}</dd></div>)}</dl>
    </section>
  );
}
