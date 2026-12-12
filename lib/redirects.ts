// ADM-08: admin-defined redirects, consulted only when a destination, category or listing address would otherwise 404
import { permanentRedirect } from "next/navigation";
import { db } from "./db";

// same-site paths only, so a redirect can't send visitors to another website
export const isPath = (p: string) => /^\/(?![\/\\])[^\s\\]*$/.test(p) && p.length <= 200;
export async function follow(from: string) {
  const r = await db.redirect.findUnique({ where: { from } });
  if (r) permanentRedirect(r.to);
}
