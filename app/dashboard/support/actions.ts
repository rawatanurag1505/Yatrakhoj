"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { openRequest, ownerReply } from "@/lib/support";

export async function send(f: FormData) {
  const user = await requireUser("/dashboard/support");
  const r = await openRequest(user, Object.fromEntries(f));
  redirect("error" in r ? `/dashboard/support?err=${encodeURIComponent(r.error)}` : `/dashboard/support?sent=1&open=${r.id}#r${r.id}`);
}

export async function reply(f: FormData) {
  const user = await requireUser("/dashboard/support"), id = Number(f.get("id")) || 0;
  const err = await ownerReply(user.id, id, f.get("body"));
  redirect(`/dashboard/support?${err ? `err=${encodeURIComponent(err)}&` : ""}open=${id}#r${id}`);
}
