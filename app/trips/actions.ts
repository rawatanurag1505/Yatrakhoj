"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser, safeNext } from "@/lib/session";
import { trackServer } from "@/lib/track-server";
import { remove, removeItem, rename, save } from "@/lib/trips";

const back = (m: string, to = "/trips") => redirect(`${to}${to.includes("?") ? "&" : "?"}msg=${encodeURIComponent(m)}`);
const num = (f: FormData, k: string) => Number(f.get(k)) || undefined;

export async function saveToTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const r = await save(u.id, { tripId: num(f, "tripId"), name: String(f.get("name") ?? ""), kind: String(f.get("kind")), refId: Number(f.get("refId")) });
  if (r.error) back(r.error, safeNext(f.get("back")));
  else {
    if (String(f.get("kind")) === "business" && r.added) await trackServer("save", Number(f.get("refId")));
    back(`Saved to ${r.trip?.name}.`);
  }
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
  const id = Number(f.get("id"));
  const items = await db.tripItem.findMany({ where: { tripId: id, trip: { userId: u.id }, kind: "business" }, select: { refId: true } });
  const removed = await remove(u.id, id);
  if (removed.count && items.length) {
    const refs = [...new Set(items.map((i) => i.refId))];
    const still = await db.tripItem.findMany({ where: { kind: "business", refId: { in: refs }, trip: { userId: u.id } }, select: { refId: true }, distinct: ["refId"] });
    const kept = new Set(still.map((i) => i.refId));
    for (const refId of refs) if (!kept.has(refId)) await trackServer("unsave", refId);
  }
  back("Trip deleted.");
}

export async function removeFromTrip(f: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const id = Number(f.get("id")), tripId = Number(f.get("tripId"));
  const item = await db.tripItem.findFirst({ where: { id, tripId, trip: { userId: u.id } }, select: { kind: true, refId: true } });
  const removed = await removeItem(u.id, tripId, id);
  if (removed.count && item?.kind === "business") {
    const left = await db.tripItem.count({ where: { kind: "business", refId: item.refId, trip: { userId: u.id } } });
    if (!left) await trackServer("unsave", item.refId);
  }
  redirect("/trips");
}
