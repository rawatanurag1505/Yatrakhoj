// ANL-07: weekly performance email, every Monday (IST), for each Premium listing whose owner opted in and confirmed an email.
// Run from dailyJob, so it needs no scheduler of its own; the dedupe key (listing + date) makes a re-run the same day harmless.
// ponytail: if the daily job doesn't run on a Monday, that week's summary is skipped rather than sent late.
import { istDay, range, summary } from "./analytics";
import { benchmarks, fmtRate, gapText } from "./benchmarks";
import { db } from "./db";
import { notify } from "./notifications";

const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";
const IST = 5.5 * 3600_000;
const change = (n: number, before: number) => (before ? `${n >= before ? "up" : "down"} ${Math.abs(Math.round(((n - before) / before) * 100))}%` : n ? "new" : "no change");

export const isMonday = (now: Date) => new Date(now.getTime() + IST).getUTCDay() === 1;

export async function summaryText(b: { id: number; categoryId: number; destinationId: number; name: string }) {
  const [s, bench] = await Promise.all([summary(b.id, "7d", true), benchmarks(b, range(7), range(7, 7))]);
  const lines = s.cards.map(([label, n, before]) => `${label}: ${n} (${change(n, before)} on the week before)`);
  const src = s.sources.length ? `\nEnquiries came from: ${s.sources.map(([k, n]) => `${k} ${n}`).join(", ")}.` : "";
  const vs = bench.filter((r) => r.verdict).map((r) => `${r.label}: ${fmtRate(r.you!)} against ${fmtRate(r.median!)} for similar listings in ${r.where} (${r.verdict}; based on ${r.peers} listings; ${gapText(r)})`);
  const cmp = vs.length ? `\nHow you compare with similar listings:\n${vs.join("\n")}\n` : "";
  return {
    subject: `YatraKhoj weekly summary: ${b.name}`,
    text: `${b.name}, ${s.cur.from} to ${s.cur.to}\n\n${lines.join("\n")}${src}\n${cmp}\nFull dashboard: ${SITE()}/dashboard/${b.id}#analytics\nTurn this email off: ${SITE()}/dashboard/notifications\n`,
  };
}

export async function weeklySummary(now = new Date()) {
  if (!isMonday(now)) return [];
  const log: string[] = [], day = istDay(now);
  const list = await db.business.findMany({ where: { plan: "premium", owner: { is: { email: { not: null }, emailVerifiedAt: { not: null } } } }, include: { owner: true } });
  for (const b of list) {
    if (!(await db.optIn.findUnique({ where: { mobile_channel_purpose: { mobile: b.owner!.mobile, channel: "email", purpose: "summary" } } }))) continue;
    const email = await summaryText(b);
    const r = await notify({ mobile: b.owner!.mobile, channel: "email", purpose: "summary", event: "weekly_summary", dedupe: `summary:${b.id}:${day}`, email }, now);
    if (r !== "skipped") log.push(`summary ${r} business:${b.id}`);
  }
  return log;
}
