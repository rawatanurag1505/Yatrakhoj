// ANL-07: one-page PDF of the Performance section, from the same summary() the dashboard and CSV use.
import { PERIODS, range, summary, type Period, customRange } from "./analytics";
import { benchmarks, fmtRate, gapText } from "./benchmarks";
import { A4, pdf, type Op } from "./pdf";

const M = 50, pct = (n: number, before: number) => (before ? `${n >= before ? "+" : "-"}${Math.abs(Math.round(((n - before) / before) * 100))}%` : n ? "new" : "-");

export async function analyticsPdf(b: { id: number; categoryId: number; destinationId: number; name: string; plan: string; planExpiresAt: Date | null; destination: { name: string } }, period: Period, custom?: ReturnType<typeof customRange>) {
  const len = custom?.days ?? PERIODS[period];
  const [s, bench] = await Promise.all([summary(b.id, period, true, custom), benchmarks(b, custom ? { from: custom.from, to: custom.to } : range(len), custom?.prev ?? range(len, len))]), ops: Op[] = [];
  const text = (x: number, y: number, t: string, size = 10, bold = false, gray = 0) => ops.push({ t: "text", x, y, s: t, size, bold, gray });
  const line = (y: number) => ops.push({ t: "rect", x: M, y, w: A4.w - 2 * M, h: 0.5, gray: 0.75 });
  let y = A4.h - 60;
  text(M, y, "YatraKhoj performance report", 18, true); y -= 24;
  text(M, y, `${b.name}, ${b.destination.name}`, 12, true); y -= 16;
  text(M, y, `${s.cur.from} to ${s.cur.to} (${len} day${len === 1 ? "" : "s"}), compared with the ${len} before it`, 9, false, 0.35); y -= 13;
  text(M, y, `Plan: ${b.plan}${b.planExpiresAt ? `, until ${b.planExpiresAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}. Counts are unique per visitor per day; your own team's visits are not counted.`, 9, false, 0.35); y -= 30;

  text(M, y, "Metric", 9, true, 0.35); text(330, y, "This period", 9, true, 0.35); text(420, y, "Previous", 9, true, 0.35); text(490, y, "Change", 9, true, 0.35); y -= 6; line(y); y -= 15;
  for (const [label, n, before] of s.cards) { text(M, y, label, 10); text(330, y, String(n), 10, true); text(420, y, String(before), 10); text(490, y, pct(n, before), 10); y -= 18; }

  y -= 14; text(M, y, "Where enquiries came from", 11, true); y -= 16;
  if (s.sources.length) for (const [src, n] of s.sources.slice(0, 8)) { text(M, y, `${src}`, 10); text(330, y, `${n}`, 10, true); y -= 15; } else { text(M, y, "No enquiries in this period.", 10, false, 0.35); y -= 15; }

  // ANL-06: against the median of similar listings; only rows with enough peers are shown, so nothing is traceable to one business
  y -= 14; text(M, y, "How you compare with similar listings", 11, true); y -= 16;
  const shown = bench.filter((r) => r.verdict);
  if (shown.length) for (const r of shown) { text(M, y, r.label, 10); text(228, y, `(${r.where})`, 8, false, 0.4); text(310, y, fmtRate(r.you!), 10, true); text(365, y, `median ${fmtRate(r.median!)}`, 10); text(440, y, `${r.verdict}, ahead of ${r.ahead}%`, 10); y -= 11; text(M, y, `Based on ${r.peers} similar listings. ${gapText(r)}`, 8, false, 0.4); y -= 15; }
  else { text(M, y, "Not enough similar listings with traffic yet.", 10, false, 0.35); y -= 15; }

  // profile views per day: one bar a day, scaled to the busiest day
  const from = range(Math.max(s.days, 7)).from, days: string[] = [], m = new Map(s.trend);
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= s.cur.to; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  const max = Math.max(1, ...days.map((d) => m.get(d) ?? 0)), W = A4.w - 2 * M, H = 90, bw = W / days.length;
  y -= 18; text(M, y, "Profile views per day", 11, true); text(A4.w - M - 70, y, `busiest day: ${max}`, 9, false, 0.35); y -= H + 8;
  days.forEach((d, i) => { const v = m.get(d) ?? 0; if (v) ops.push({ t: "rect", x: M + i * bw + 0.5, y, w: Math.max(0.8, bw - 1), h: Math.max(2, (v / max) * H), gray: 0.25 }); });
  line(y - 1); text(M, y - 12, days[0], 8, false, 0.35); text(A4.w - M - 45, y - 12, days[days.length - 1], 8, false, 0.35);
  text(M, 36, `Generated ${new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })} from yatrakhoj listing analytics.`, 8, false, 0.5);
  return pdf(ops);
}
