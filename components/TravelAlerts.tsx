import { Warning } from "@phosphor-icons/react/dist/ssr";
import { KINDS, KINDS_HI, liveAlerts } from "@/lib/alerts";
import type { Lang } from "@/lib/i18n";

// DEST-10: live travel alerts for a destination (and site-wide ones). Renders nothing when there are none.
export default async function TravelAlerts({ destinationId = null, lang, className = "" }: { destinationId?: number | null; lang: Lang; className?: string }) {
  const list = await liveAlerts(destinationId);
  if (!list.length) return null;
  const until = (d: Date) => d.toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section aria-label={lang === "hi" ? "यात्रा अलर्ट" : "Travel alerts"} className={`space-y-2 ${className}`}>
      {list.map((a) => (
        <p key={a.id} role="status" className="notice flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <Warning size={16} weight="bold" className="shrink-0 self-center" />
          <b className="font-semibold">{lang === "hi" ? KINDS_HI[a.kind] : KINDS[a.kind as keyof typeof KINDS]}:</b>
          <span>{(lang === "hi" && a.titleHi) || a.title}</span>
          <span className="text-xs text-amber-800">{lang === "hi" ? `${until(a.endsAt)} तक` : `until ${until(a.endsAt)}`} · <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">{lang === "hi" ? "स्रोत" : "Source"}</a></span>
        </p>
      ))}
    </section>
  );
}
