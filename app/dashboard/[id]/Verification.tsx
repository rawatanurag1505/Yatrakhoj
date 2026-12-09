import { redirect } from "next/navigation";
import { SealCheck } from "@phosphor-icons/react/dist/ssr";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { docsReady, isVerified, MAX_BYTES, PREMISES, removeDoc, requiredDocs, sniff, storeDoc } from "@/lib/verification";
import { owned } from "./Social";

const back = (bid: number, msg: string): never => redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(msg)}#verification`);
const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

// VER-05/06: the owner uploads each required document (and optionally a geo-tagged premises photo).
// A new upload of a kind that is still pending replaces it. The owner sees status only, never the file again.
async function upload(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), u = await owned(bid), file = fd.get("file"), kind = String(fd.get("kind"));
  const b = u && (await db.business.findUnique({ where: { id: bid }, include: { category: true } }));
  if (!b) return;
  if (![...requiredDocs(b.category), PREMISES].includes(kind)) back(bid, "Choose one of the listed documents.");
  if (!(file instanceof File) || !file.size) back(bid, "Choose a file to upload.");
  const f = file as File;
  if (f.size > MAX_BYTES) back(bid, "Files can be up to 10 MB.");
  const data = Buffer.from(await f.arrayBuffer()), mime = sniff(data);
  if (!mime) back(bid, "Upload a PDF, JPG, PNG or WebP file.");
  let name: string;
  try { name = await storeDoc(data); } catch (e) { back(bid, (e as Error).message); }
  for (const old of await db.verificationDoc.findMany({ where: { businessId: bid, kind, status: "pending" } })) {
    if (old.file) await removeDoc(old.file);
    await db.verificationDoc.delete({ where: { id: old.id } });
  }
  await db.verificationDoc.create({ data: { businessId: bid, kind, file: name!, mime: mime! } });
  await audit(u!.id, "verify.upload", `business:${bid}`, kind);
  back(bid, `${kind} uploaded. Our team will check it.`);
}

export default async function Verification({ b }: { b: { id: number; verifiedAt: Date | null; verifiedUntil: Date | null; category: { docs: string; groupName: string } } }) {
  const docs = await db.verificationDoc.findMany({ where: { businessId: b.id }, orderBy: { createdAt: "desc" } });
  const latest = (k: string) => docs.find((d) => d.kind === k), kinds = [...requiredDocs(b.category), PREMISES];
  const label = { pending: "Waiting for review", accepted: "Accepted", rejected: "Not accepted" } as Record<string, string>;
  return (
    <section id="verification" className="scroll-mt-24 space-y-4">
      <div><h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><SealCheck size={22} />Verification</h2>
        <p className="text-sm text-gray-600">
          {isVerified(b) ? <>YatraKhoj Verified since {day(b.verifiedAt!)}, valid until {day(b.verifiedUntil!)}. </> : "Not verified yet. "}
          Upload the documents below and our team checks them and your location. Verification is free and can&apos;t be bought with a plan. Files are encrypted and only our verification team can open them.
        </p></div>
      {!docsReady() ? <p className="text-sm text-gray-500">Document upload isn&apos;t available yet.</p> : <>
        <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
          {kinds.map((k) => {
            const d = latest(k);
            return (
              <li key={k} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div><p className="font-medium">{k}{k === PREMISES && <span className="font-normal text-gray-500"> (optional, taken on your phone with location on)</span>}</p>
                  <p className={`text-xs ${d?.status === "rejected" ? "text-red-700" : d?.status === "accepted" ? "text-pine-700" : "text-gray-500"}`}>
                    {d ? `${label[d.status]} · uploaded ${day(d.createdAt)}${d.note ? `: ${d.note}` : ""}${d.expiresAt ? ` · valid until ${day(d.expiresAt)}` : ""}` : "Not uploaded"}</p></div>
                {(d?.status !== "accepted" || (d.expiresAt && d.expiresAt <= new Date())) && (
                  <form action={upload} className="flex items-center gap-2"><input type="hidden" name="bid" value={b.id} /><input type="hidden" name="kind" value={k} />
                    <input name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" aria-label={`File for ${k}`} className="max-w-56 text-xs" />
                    <button className="btn-ghost h-9 px-4">{d ? "Replace" : "Upload"}</button></form>
                )}
              </li>
            );
          })}
        </ul>
        <p className="hint">PDF, JPG, PNG or WebP, up to 10 MB each.</p>
      </>}
    </section>
  );
}
