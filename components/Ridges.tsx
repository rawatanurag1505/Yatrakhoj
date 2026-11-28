// A mountain silhouette generated from a seed string: every listing and destination without a photo gets its own
// recognisable skyline instead of a grey box. Pure SVG, server-rendered.
export const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
export const rng = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32;

export function ridge(r: () => number, base: number, amp: number, w: number, h: number) {
  let d = `M0 ${h} L0 ${base}`;
  for (let x = 0, y = base; x <= w; x += 22 + r() * 30) {
    y = Math.min(h - 6, Math.max(base - amp, y + (r() - 0.52) * amp * 0.9));
    d += ` L${x.toFixed(0)} ${y.toFixed(0)}`;
  }
  return `${d} L${w} ${base} L${w} ${h} Z`;
}

const TONES = [
  ["oklch(93% 0.02 165)", "oklch(82% 0.045 165)", "oklch(64% 0.06 165)", "oklch(41% 0.065 165)"],
  ["oklch(95% 0.02 75)", "oklch(85% 0.035 70)", "oklch(66% 0.05 165)", "oklch(34% 0.054 165)"],
  ["oklch(94% 0.015 230)", "oklch(84% 0.03 210)", "oklch(62% 0.05 175)", "oklch(37% 0.05 170)"],
];

export default function Ridges({ seed, className = "", animate = false, bare = false }: { seed: string; className?: string; animate?: boolean; bare?: boolean }) {
  const h0 = hash(seed), r = rng(h0), t = TONES[h0 % TONES.length], W = 400, H = 300;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={bare ? "none" : "xMidYMid slice"} className={className} aria-hidden>
      {!bare && <rect width={W} height={H} fill={t[0]} />}
      <circle cx={80 + r() * 240} cy={70 + r() * 30} r={18 + r() * 10} fill="oklch(97% 0.03 85)" opacity={bare ? 0 : 0.9} />
      {[0, 1, 2].map((i) => (
        <path key={i} d={ridge(r, 120 + i * 55, 90 - i * 18, W * 1.1, H)} fill={t[i + 1]} className={animate && i < 2 ? "drift" : undefined}
          style={animate ? { animationDuration: `${22 - i * 6}s` } : undefined} />
      ))}
    </svg>
  );
}
