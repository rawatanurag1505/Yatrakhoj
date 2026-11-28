"use server";
import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/session";
import { remove, removeItem, rename, save } from "@/lib/trips";

const back = (m: string, to = "/trips") => redirect(`${to}${to.includes("?") ? "&" : "?"}msg=${encodeURIComponent(m)}`);
const num = (f: FormData, k: string) => Number(f.get(k)) || undefined;

export async function saveToTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const r = await save(u.id, { tripId: num(f, "tripId"), name: String(f.get("name") ?? ""), kind: String(f.get("kind")), refId: Number(f.get("refId")) });
  if (r.error) back(r.error, safeNext(f.get("back")));
  else back(`Saved to ${r.trip?.name}.`);
}

export async function renameTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const r = await rename(u.id, Number(f.get("id")), String(f.get("name") ?? ""));
  back(r.error ?? "Renamed.");
}

export async function deleteTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  await remove(u.id, Number(f.get("id")));
  back("Trip deleted.");
}

export async function removeFromTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  await removeItem(u.id, Number(f.get("tripId")), Number(f.get("id")));
  redirect("/trips");
}
