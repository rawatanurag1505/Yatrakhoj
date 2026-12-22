import { Phone, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { NETWORKS } from "@/lib/authors";
import { siteSettings } from "@/lib/settings";

// The site's own contact details from /admin/settings; renders nothing until something is filled in.
export default async function SiteContact({ className = "" }: { className?: string }) {
  const s = await siteSettings(), links = NETWORKS.filter(([k]) => s.links[k]);
  if (!s.phone && !s.whatsapp && !s.address && !links.length) return null;
  const a = "hover:underline";
  return (
    <div className={`space-y-1.5 text-sm ${className}`}>
      {s.phone && <p><a href={`tel:${s.phone.replace(/[^+0-9]/g, "")}`} className={`inline-flex items-center gap-2 ${a}`}><Phone size={16} aria-hidden />{s.phone}</a></p>}
      {s.whatsapp && <p><a href={`https://wa.me/${s.whatsapp}`} className={`inline-flex items-center gap-2 ${a}`} rel="noopener" target="_blank"><WhatsappLogo size={16} aria-hidden />WhatsApp +{s.whatsapp.slice(0, 2)} {s.whatsapp.slice(2)}</a></p>}
      {s.address && <p className="max-w-xs whitespace-pre-line">{s.address}</p>}
      {links.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-1">{links.map(([k, label]) => <a key={k} href={s.links[k]} className={a} rel="noopener" target="_blank">{label}</a>)}</p>}
    </div>
  );
}
