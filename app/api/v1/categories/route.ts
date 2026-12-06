import { categoryDto, json } from "@/lib/api";
import { db } from "@/lib/db";

export async function GET() {
  return json({ data: (await db.category.findMany({ orderBy: { id: "asc" } })).map(categoryDto) });
}
