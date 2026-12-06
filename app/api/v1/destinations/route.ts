import { destinationDto, json } from "@/lib/api";
import { db } from "@/lib/db";

export async function GET() {
  return json({ data: (await db.destination.findMany({ include: { region: true }, orderBy: { name: "asc" } })).map(destinationDto) });
}
