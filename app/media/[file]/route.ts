import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { UPLOAD_DIR } from "@/lib/photos";
import { parseRange } from "@/lib/videos";

const CACHE = "public, max-age=31536000, immutable";

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  // strict name check: no path traversal, only files processPhoto/the video worker wrote (never uploads/incoming)
  const m = /^[0-9a-f-]{36}(-thumb\.webp|-poster\.webp|\.webp|\.mp4)$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  const at = path.join(UPLOAD_DIR, file);
  if (m[1] !== ".mp4") {
    const buf = await readFile(at).catch(() => null);
    return buf ? new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "Cache-Control": CACHE } }) : new Response("Not found", { status: 404 });
  }
  // MEDIA-05: byte ranges, so players can seek and iOS will play at all
  const size = (await stat(at).catch(() => null))?.size;
  if (size === undefined) return new Response("Not found", { status: 404 });
  const h = req.headers.get("range"), r = h ? parseRange(h, size) : { start: 0, end: size - 1 };
  if (!r) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const body = Readable.toWeb(createReadStream(at, r)) as ReadableStream;
  return new Response(body, { status: h ? 206 : 200, headers: {
    "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(r.end - r.start + 1), "Cache-Control": CACHE,
    ...(h && { "Content-Range": `bytes ${r.start}-${r.end}/${size}` }),
  } });
}
