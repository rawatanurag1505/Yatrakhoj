import { readFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/photos";

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  // strict name check: no path traversal, only files processPhoto wrote
  if (!/^[0-9a-f-]{36}(-thumb)?\.webp$/.test(file)) return new Response("Not found", { status: 404 });
  const buf = await readFile(path.join(UPLOAD_DIR, file)).catch(() => null);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(buf, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}
