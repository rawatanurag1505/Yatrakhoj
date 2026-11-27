import { notFound, redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser, requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "Claim your business", robots: { index: false, follow: false } };

// The link alone isn't enough: you must be signed in (by OTP) with the WhatsApp/phone number on the listing
const isListedNumber = (b: { whatsapp: string; phone: string }, mobile: string) => b.whatsapp === "91" + mobile || b.phone === "+91" + mobile;

async function claim(fd: FormData) {
  "use server";
  const token = String(fd.get("token")), user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/claim/${token}`)}`);
  const b = await db.business.findUnique({ where: { claimToken: token } });
  if (!b || !isListedNumber(b, user.mobile)) return;
  // conditional update: if two people race, only one claim succeeds
  const r = await db.business.updateMany({ where: { id: b.id, claimToken: token, ownerId: null }, data: { ownerId: user.id, claimToken: null } });
  if (r.count) await audit(user.id, "business.claim", `business:${b.id}`);
  redirect(`/dashboard/${b.id}`);
}

export default async function Claim({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await requireUser(`/claim/${token}`);
  const b = await db.business.findUnique({ where: { claimToken: token }, include: { destination: true } });
  if (!b) notFound();
  const ok = isListedNumber(b, user.mobile);
  return (
    <main className="mx-auto w-full max-w-md space-y-8 px-4 py-10 md:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Claim {b.name}</h1>
      <p className="text-gray-600">{b.destination.name} · {b.address}</p>
      {ok ? (
        <form action={claim}><input type="hidden" name="token" value={token} />
          <button className="w-full btn-primary h-12">Yes, this is my business</button></form>
      ) : (
        <p className="notice">
          You&apos;re signed in as {user.mobile}, but this listing belongs to the number ending {b.whatsapp.slice(-4)}.
          Log out and sign in with that number to claim it.
        </p>
      )}
    </main>
  );
}
