import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { readDoc } from "@/lib/verification";

// VER-10: decrypted on request for admins and verifiers only; every opening is audited. Sandboxed and never cached.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser(), id = Number((await params).id);
  const d = u && (u.isAdmin || u.isVerifier) ? await db.verificationDoc.findUnique({ where: { id } }) : null;
  if (!d?.file) return new Response("Not found", { status: 404 });
  const data = await readDoc(d.file);
  await audit(u!.id, "verify.doc.view", `business:${d.businessId}`, `${d.kind} (doc:${d.id})`);
  return new Response(new Uint8Array(data), { headers: {
    "Content-Type": d.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    // Chrome won't open its PDF viewer in a sandboxed document; PDFs (magic-byte checked) render in the browser's own isolated viewer
    ...(d.mime !== "application/pdf" && { "Content-Security-Policy": "sandbox" }), "Content-Disposition": `inline; filename="doc-${d.id}"`,
  } });
}
