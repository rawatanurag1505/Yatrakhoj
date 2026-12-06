import { body, mine, own, ownError } from "@/lib/api";
import { db } from "@/lib/db";
import { getPrefs, OPT_KEYS, saveEmailPref, savePrefs, type OptKey } from "@/lib/preferences";

export const GET = () => mine(async (u) => own({ data: await getPrefs(u) }));

// Send only what changes. preferences: {"whatsapp:alerts": true, "push:marketing": false, ...} (alerts are about your own business; marketing is offers and updates).
// email: the address for the weekly summary ("" removes it; a new address gets a confirmation link first). weeklySummary: true or false.
export const PATCH = (req: Request) => mine(async (u) => {
  const b = await body(req);
  if (!b) return ownError("Send a JSON body.", 400);
  const p = (b.preferences ?? {}) as Record<string, unknown>;
  const choice: Partial<Record<OptKey, boolean>> = {};
  for (const [k, v] of Object.entries(p)) {
    if (!(OPT_KEYS as readonly string[]).includes(k) || typeof v !== "boolean") return ownError(`preferences takes true or false for: ${OPT_KEYS.join(", ")}.`, 400);
    choice[k as OptKey] = v;
  }
  if ("weeklySummary" in b && typeof b.weeklySummary !== "boolean") return ownError("weeklySummary must be true or false.", 400);
  if ("email" in b && typeof b.email !== "string") return ownError("email must be a string.", 400);
  let message = "Saved.";
  if ("email" in b || "weeklySummary" in b) {
    const cur = await getPrefs(u);
    const r = await saveEmailPref(u, "email" in b ? (b.email as string) : u.email ?? "", "weeklySummary" in b ? (b.weeklySummary as boolean) : cur.email.weeklySummary);
    if (!r.ok) return ownError(r.message, 400);
    message = r.message;
  }
  await savePrefs(u, choice);
  return own({ ok: true, message, data: await getPrefs(await db.user.findUniqueOrThrow({ where: { id: u.id } })) }); // reloaded: the email step may have changed the user
});
