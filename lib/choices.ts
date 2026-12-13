import { FIELDS, type Choices } from "./attributes";
import { db } from "./db";

const PREFIX = "options.";
export const choices = async (): Promise<Choices> =>
  Object.fromEntries((await db.setting.findMany({ where: { key: { startsWith: PREFIX } } })).map((s) => [s.key.slice(PREFIX.length), s.value.split("\n")]));

// One per line; an empty box goes back to the built-in list. Returns false for a list that doesn't exist.
export async function saveChoices(id: string, raw: string) {
  const [group, key] = id.split("."), f = FIELDS[group]?.find((x) => x.key === key);
  if (!f || (f.kind !== "multi" && f.kind !== "one")) return false;
  const list = [...new Set(raw.split("\n").map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
  if (list.length && list.join("\n") !== f.options.join("\n")) await db.setting.upsert({ where: { key: PREFIX + id }, create: { key: PREFIX + id, value: list.join("\n") }, update: { value: list.join("\n") } });
  else await db.setting.deleteMany({ where: { key: PREFIX + id } });
  return true;
}
