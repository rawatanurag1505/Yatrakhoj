import { project, type Rings } from "@/lib/boundary";

// MAP-09: the destination's boundary outline with its pin, on the same grid paper as the home map
export default function BoundaryMap({ name, lat, lng, boundary, source }: { name: string; lat: number; lng: number; boundary: string; source: string | null }) {
  const W = 640, H = 400, { d, pt } = project(JSON.parse(boundary) as Rings, W, H, 36), [x, y] = pt(lng, lat);
  return (
    <figure className="relative size-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="size-full" role="img" aria-label={`Map of the ${name} area boundary`}>
        <defs><pattern id="bgrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="oklch(88% 0.01 70)" strokeWidth="0.6" /></pattern></defs>
        <rect width={W} height={H} fill="url(#bgrid)" opacity="0.7" />
        <path d={d} fillRule="evenodd" fill="var(--color-pine-600)" fillOpacity="0.12" stroke="var(--color-pine-700)" strokeWidth="2" strokeLinejoin="round" strokeDasharray="6 4" />
        <circle cx={x} cy={y} r="6" fill="white" stroke="var(--color-pine-800)" strokeWidth="2.5" />
        <text x={x > W - 180 ? x - 12 : x + 12} y={y + 5} textAnchor={x > W - 180 ? "end" : "start"} className="fill-ink text-[15px] font-semibold tracking-tight">{name}</text>
      </svg>
      {source && <figcaption className="absolute right-3 bottom-2 rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-gray-500 backdrop-blur">{source}</figcaption>}
    </figure>
  );
}
