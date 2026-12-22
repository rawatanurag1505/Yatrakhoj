import { record } from "./analytics";
import { analyticsOn } from "./consent";
import { currentVisitor } from "./session";

// Server-side events for actions that happen inside a server action (saving or removing a listing), following
// the same consent and exclusion rules as the browser beacon.
export async function trackServer(type: "save" | "unsave", businessId: number) {
  if (!(await analyticsOn())) return;
  const who = await currentVisitor();
  await record([{ type, businessId }], who);
}
