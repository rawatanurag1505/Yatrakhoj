import Link from "@/components/L";
import Ridges from "./Ridges";

type D = { slug: string; name: string; lat: number; lng: number; count: number };
const fmt = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;

// The real destinations plotted from their coordinates, joined by a trail line that draws itself on load
export default function DestinationMap({ dests }: { dests: D[] }) {
  if (!dests.length) return null;
  const W = 520, H = 420, pad = 70;
  const lats = dests.map((d) => d.lat), lngs = dests.map((d) => d.lng);
  const [x0, x1, y0, y1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
  const px = (d: D) => pad + ((d.lng - x0) / (x1 - x0 || 1)) * (W - pad * 2);
  const py = (d: D) => pad + ((y1 - d.lat) / (y1 - y0 || 1)) * (H - pad * 3.5);
  const route = [...dests].sort((a, b) => b.lat - a.lat);
  // labels: flip left near the right edge; push down when they would collide with the label of a point above
  const pts = route.map((d) => ({ d, x: px(d), y: py(d) }));
  const lab = pts.map((p, i) => ({ left: p.x > W - 180, dy: pts.slice(0, i).some((q) => Math.abs(q.y - p.y) < 34 && Math.abs(q.x - p.x) < 150) ? 30 : 0 }));
  return (
    <div className="panel relative overflow-hidden">
      <Ridges seed="yatra-hero" animate bare className="absolute inset-x-0 bottom-0 h-[30%] w-full opacity-60" />
      <svg viewBox={`0 0 ${W} ${H}`} className="relative w-full" role="img" aria-label="Map of destinations on YatraKhoj">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="oklch(88% 0.01 70)" strokeWidth="0.6" /></pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" opacity="0.7" />
        <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--color-pine-700)" strokeWidth="1.6" strokeDasharray="1200" strokeLinecap="round" className="draw" />
        {pts.map(({ d, x, y }, i) => (
          <Link key={d.slug} href={`/${d.slug}`} className="group">
            <circle cx={x} cy={y} r="6" fill="var(--color-pine-600)" className="pulse-ring" style={{ "--i": i } as React.CSSProperties} />
            <circle cx={x} cy={y} r="5.5" fill="white" stroke="var(--color-pine-800)" strokeWidth="2.5" />
            <text x={lab[i].left ? x - 12 : x + 12} y={y - 4 + lab[i].dy} textAnchor={lab[i].left ? "end" : "start"} className="fill-ink text-[15px] font-semibold tracking-tight group-hover:fill-pine-700">{d.name}</text>
            <text x={lab[i].left ? x - 12 : x + 12} y={y + 12 + lab[i].dy} textAnchor={lab[i].left ? "end" : "start"} className="fill-gray-500 font-mono text-[10px]">{fmt(d.lat, "N", "S")} · {d.count} listed</text>
          </Link>
        ))}
      </svg>
      <div className="absolute top-5 left-6 flex items-center gap-2 rounded-full border border-white/60 bg-white/70 px-3 py-1 font-mono text-[10px] tracking-widest text-gray-600 uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur">
        <span className="breathe size-1.5 rounded-full bg-pine-600" />Garhwal circuit · {fmt(y1, "N", "S")} – {fmt(y0, "N", "S")}
      </div>
    </div>
  );
}

export const coords = (lat: number, lng: number) => `${fmt(lat, "N", "S")}, ${fmt(lng, "E", "W")}`;
