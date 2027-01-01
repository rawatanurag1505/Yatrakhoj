import { redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { checkOtp, otpOn, requestOtp } from "@/lib/auth";
import { db } from "@/lib/db";
import { limit } from "@/lib/limit";
import { numberProven } from "@/lib/proven";
import { owned } from "./Social";

const back = (bid: number, msg: string): never => redirect(`/dashboard/${bid}?s=profile&msg=${encodeURIComponent(msg)}#number`);

// VER-04: a code sent to the business number shows the person listing it controls it
async function send(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), u = await owned(bid), b = u && (await db.business.findUnique({ where: { id: bid } }));
  if (!b) return;
  if (!(await limit(`otp-user:${u!.id}`, 10, 3600_000))) return back(bid, "Too many codes requested. Try again later.");
  const r = await requestOtp(b.whatsapp.slice(2));
  back(bid, r.ok ? "Code sent to your WhatsApp number by SMS." : r.error);
}

async function confirm(fd: FormData) {
  "use server";
  const bid = Number(fd.get("bid")), u = await owned(bid), b = u && (await db.business.findUnique({ where: { id: bid } }));
  if (!b) return;
  const r = await checkOtp(b.whatsapp.slice(2), String(fd.get("code") ?? "").trim());
  if (!r.ok) return back(bid, r.error);
  await db.business.update({ where: { id: bid }, data: { verifiedMobile: b.whatsapp } });
  await audit(u!.id, "business.number_verified", `business:${bid}`);
  back(bid, "Number confirmed.");
}

export default async function ConfirmNumber({ b }: { b: { id: number; whatsapp: string; verifiedMobile: string | null; ownerId: number | null } }) {
  const owner = b.ownerId ? await db.user.findUnique({ where: { id: b.ownerId }, select: { mobile: true, mobileVerifiedAt: true } }) : null;
  if (!otpOn() || numberProven(b, owner)) return null;
  return (
    <section id="number" className="scroll-mt-24 space-y-2 rounded-xl border border-orange-500/40 bg-orange-50 p-4 text-sm">
      <p><b>Confirm your WhatsApp number {b.whatsapp.slice(2)}.</b> Our team checks this before approving a listing.</p>
      <div className="flex flex-wrap items-center gap-2">
        <form action={send}><input type="hidden" name="bid" value={b.id} /><button className="btn-ghost h-9 px-4">Send code</button></form>
        <form action={confirm} className="flex gap-2"><input type="hidden" name="bid" value={b.id} />
          <input name="code" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" aria-label="Code" className="input h-9 w-32 font-mono" />
          <button className="btn-primary h-9 px-4">Confirm</button></form>
      </div>
    </section>
  );
}
