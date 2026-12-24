// What the person is told after a write, sent to the browser in a short-lived cookie that components/SaveStatus.tsx reads.
export const SAVED_COOKIE = "yk_saved";

// bookkeeping that happens beside the real change (or with no change at all): never a reason to say "Saved"
const QUIET = new Set(["Session", "Hit", "Otp", "Event", "AuditLog", "ConsentCount", "InboxItem", "Notification", "PostRevision"]);
const VERB: Record<string, "Saved" | "Updated" | "Deleted"> = {
  create: "Saved", createMany: "Saved", createManyAndReturn: "Saved", upsert: "Saved",
  update: "Updated", updateMany: "Updated", delete: "Deleted", deleteMany: "Deleted",
};
const RANK = { Saved: 3, Deleted: 2, Updated: 1 };

// the verb after one more write: something new beats a removal, which beats a change
export function verbFor(before: string | undefined, model: string, operation: string, result: unknown): string | undefined {
  const verb = VERB[operation];
  if (!verb || QUIET.has(model) || (result as { count?: number } | null)?.count === 0) return before;
  return (RANK[before as keyof typeof RANK] ?? 0) > RANK[verb] ? before : verb;
}

export async function noteWrite(model: string, operation: string, result: unknown) {
  if (!VERB[operation]) return;
  try {
    const jar = await (await import("next/headers")).cookies();
    const before = jar.get(SAVED_COOKIE)?.value, verb = verbFor(before, model, operation, result);
    if (verb && verb !== before) jar.set(SAVED_COOKIE, verb, { path: "/", maxAge: 20, sameSite: "lax" });
  } catch { /* no request (worker, scripts) or a page render, where cookies can't be set */ }
}
