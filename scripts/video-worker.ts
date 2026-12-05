// MEDIA-05: converts uploaded videos, one at a time, outside the web server. Run: npx tsx --env-file=.env scripts/video-worker.ts
// Keep it running (systemd, pm2, a container) next to the web server; it shares the database and uploads/ folder.
// Stopping or crashing mid-job is safe: the job is taken again after STALE_MS, up to MAX_ATTEMPTS times.
import { db } from "../lib/db";
import { claimNext, runJob } from "../lib/videos";

const IDLE_MS = 5000; // ponytail: polls the table; fine for SQLite and one worker, use a real queue if uploads get busy
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { stopping = true; console.log("video-worker: stopping after the current job"); });

async function main() {
  console.log("video-worker: started");
  while (!stopping) {
    const v = await claimNext().catch((e) => (console.error("video-worker: claim failed", e), null));
    if (!v) { await new Promise((r) => setTimeout(r, IDLE_MS)); continue; }
    const t = Date.now();
    console.log(`video-worker: video ${v.id} attempt ${v.attempts}: ${await runJob(v)} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  }
  await db.$disconnect();
}
main();
