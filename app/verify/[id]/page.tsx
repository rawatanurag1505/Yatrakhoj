import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import { audit, reason, requireAdmin, requireVerifier } from "@/lib/admin";
import { db } from "@/lib/db";
import { endVerification, grant, isVerified, LOCATION, missingDocs, PREMISES } from "@/lib/verification";
import Act from "../../admin/Act";
export const dynamic = "force-dynamic";

const back = (bid: number, msg: string): never => redirect(`/verify/${bid}?msg=${encodeURIComponent(msg)}`);
const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const ist = (v: FormDataEntryValue | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T23:59:59.999+05:30`) : null);

// VER-07: verifiers (and admins) accept or reject each document; an expiry date from the document makes the badge lapse with it
async function review(fd: FormData) {
  "use server";
  const u = await requireVerifier(), id = Number(fd.get("id")), ok = fd.get("ok") === "1", why = reason(fd);
  const d = await db.verificationDoc.findUnique({ where: { id } });
  if (!d || d.status !== "pending" || !d.file) return;
  if (!ok && !why) back(d.businessId, "Give the owner a reason when rejecting.");
  const expiresAt = ok ? ist(fd.get("expiresAt")) : null;
  if (expiresAt && expiresAt <= new Date()) back(d.businessId, "That document has already expired. Reject it instead.");
  await db.verificationDoc.update({ where: { id }, data: { status: ok ? "accepted" : "rejected", note: ok ? null : why, expiresAt, reviewedById: u.id, reviewedAt: new Date() } });
  await audit(u.id, ok ? "verify.doc.accept" : "verify.doc.reject", `business:${d.businessId}`, `${d.kind}${why ? ` · ${why}` : ""}`);
  back(d.businessId, `${d.kind} ${ok ? "accepted" : "rejected"}.`);
}

// VER-08: only an admin grants the badge, and only once the checklist is complete (re-checked in grant())
async function grantBadge(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), bid = Number(fd.get("bid")), notes = String(fd.get("notes") ?? "").trim().slice(0, 1000);
  if (!notes) back(bid, "Add your review notes.");
  const err = await grant(bid, admin.id, String(fd.get("location")), notes);
  if (err) back(bid, err);
  await audit(admin.id, "verify.grant", `business:${bid}`, `${fd.get("location")} · ${notes}`);
  back(bid, "Verified. The badge is live for one year.");
}

async function revoke(fd: FormData) {
  "use server";
  const admin = await requireAdmin("super"), bid = Number(fd.get("bid")), why = reason(fd);
  if (!why) return;
  await endVerification(bid, `Revoked: ${why}`);
  await audit(admin.id, "verify.revoke", `business:${bid}`, why);
  back(bid, "Verification ended.");
}

export default async function Review({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const u = await requireVerifier(), id = Number((await params).id), { msg } = await searchParams;
  const b = await db.business.findUnique({ where: { id }, include: { destination: true, category: true, owner: { select: { mobile: true } },
    verifyDocs: { orderBy: { createdAt: "desc" } }, verifications: { orderBy: { grantedAt: "desc" } } } });
  if (!b) notFound();
  const missing = await missingDocs(b.id, b.category), verified = isVerified(b);
  const reviewers = new Map((await db.user.findMany({ where: { id: { in: [...b.verifications.map((v) => v.reviewerId), ...b.verifyDocs.map((d) => d.reviewedById ?? 0)] } }, select: { id: true, name: true, mobile: true } })).map((x) => [x.id, x.name ?? x.mobile]));
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name} ${b.address} ${b.destination.name}`)}`;
  const box = "space-y-3 rounded-[1.25rem] border border-gray-200/80 bg-white p-5", phone = b.phone.replace(/\D/g, "").slice(-10);
  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <Link href="/verify" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-ink"><ArrowLeft size={14} />Queue</Link>
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em]">{b.name}</h1>
        <p className="text-sm text-gray-600">{b.category.name} · {b.destination.name} · <span className="capitalize">{b.status}</span> · {verified ? <b className="text-pine-700">Verified until {day(b.verifiedUntil!)}</b> : "Not verified"}</p>
        <p className="text-sm text-gray-600">{b.address} · <a href={maps} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-pine-700 underline">Check on Google Maps<ArrowSquareOut size={12} /></a></p>
        {/* VER-04: the owner signed in by OTP; matching numbers means the listed phone is under their control */}
        <p className="text-sm text-gray-600">Phone {b.phone} · owner signs in with {b.owner?.mobile ?? "no owner yet"} {b.owner?.mobile === phone ? <span className="text-pine-700">(same number, OTP-checked)</span> : <span className="text-amber-700">(different: call the listed number)</span>}</p>
      </div>
      {msg && <p className="notice">{msg}</p>}

      <section className={box}><h2 className="font-semibold">Documents</h2>
        <ul className="divide-y divide-gray-100 text-sm">
          {b.verifyDocs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-medium">{d.kind}</p>
                <p className="text-xs text-gray-500">Uploaded {day(d.createdAt)} · <span className="capitalize">{d.status}</span>{d.reviewedById && ` by ${reviewers.get(d.reviewedById)}`}{d.expiresAt && ` · valid until ${day(d.expiresAt)}`}{d.note && ` · ${d.note}`}{!d.file && " · file deleted (retention)"}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                {d.file && <a href={`/verify/doc/${d.id}`} target="_blank" rel="noopener" className="btn-ghost h-9 px-3">Open{d.kind === PREMISES && " (check its location tag)"}</a>}
                {d.status === "pending" && d.file && <>
                  <form action={review} className="flex items-center gap-1"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="ok" value="1" />
                    <input name="expiresAt" type="date" aria-label="Valid until (if the document has an expiry)" title="Valid until, if the document has an expiry" className="h-9 px-2 text-xs" />
                    <button className="btn h-9 bg-pine-700 px-4 text-white">Accept</button></form>
                  <Act action={review} fields={{ id: d.id, ok: 0 }} ask="Reason (owner sees it)" className="bg-red-600">Reject</Act></>}
              </div>
            </li>
          ))}
          {!b.verifyDocs.length && <li className="py-3 text-gray-500">Nothing uploaded yet.</li>}
        </ul>
        <p className="text-sm">{missing.length ? <span className="text-amber-700">Still needed: {missing.join(", ")}</span> : <span className="text-pine-700">Every required document is accepted.</span>}</p>
      </section>

      {u.isAdmin && (
        <section className={box}><h2 className="font-semibold">Checklist and badge</h2>
          <form action={grantBadge} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="bid" value={b.id} />
            <label className="label">How the location was checked<select name="location" required defaultValue="" className="input"><option value="" disabled>Choose</option>{Object.entries(LOCATION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="label">Notes (what you checked, who you spoke to)<textarea name="notes" required rows={2} maxLength={1000} className="input h-auto py-2" /></label>
            <button disabled={!!missing.length || b.status !== "approved"} className="btn-primary h-10 disabled:opacity-50 sm:col-span-2">{verified ? "Re-verify for another year" : "Grant YatraKhoj Verified"}</button>
          </form>
          {verified && <Act action={revoke} fields={{ bid: b.id }} ask="Reason to end verification" className="bg-red-600">End verification</Act>}
        </section>
      )}

      <section className={box}><h2 className="font-semibold">History</h2>
        <ul className="space-y-2 text-sm">{b.verifications.map((v) => (
          <li key={v.id} className="border-l-2 border-gray-200 pl-3"><p>Verified {day(v.grantedAt)} by {reviewers.get(v.reviewerId)} · {LOCATION[v.location as keyof typeof LOCATION]} · until {day(v.expiresAt)}{v.endedAt && <span className="text-gray-500"> · ended {day(v.endedAt)}: {v.endReason}</span>}</p>
            <p className="text-xs text-gray-500">Documents: {v.docs}. {v.notes}</p></li>))}
          {!b.verifications.length && <li className="text-gray-500">Never verified.</li>}</ul>
      </section>
    </main>
  );
}
