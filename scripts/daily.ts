// Run once a day (cron / Task Scheduler): npx tsx --env-file=.env scripts/daily.ts
import { db } from "../lib/db";
import { dailyJob } from "../lib/payments";

dailyJob().then((log) => console.log(log.length ? log.join("\n") : "nothing to do")).finally(() => db.$disconnect());
