import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { otpOn } from "@/lib/auth";
import { db } from "@/lib/db";
import { isListedNumber, requestClaim } from "@/lib/claim";
import { currentUser, requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "Claim this business", robots: { index: false, follow: false } };

// BIZ-11: signing in sent an OTP to the listed number; an admin approves before the dashboard opens up
async function claim(fd: FormData) {
  "use server";
  const slug = String(fd.get("slug")), user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/business/${slug}/claim`)}`);
  const b = await db.business.findUnique({ where: { slug }, select: { id: true } });
  if (b && (await requestClaim(user, b.id))) await audit(user.id, "business.claim_request", `business:${b.id}`);
  redirect(`/business/${slug}/claim`);
}

export default async function ClaimListing({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser(`/business/${slug}/claim`);
  const b = await db.business.findFirst({ where: { slug, status: "approved" }, include: { destination: true } });
  if (!b) notFound();
  const mine = b.ownerId === user.id, waiting = b.claimById === user.id;
  return (
    <main className="mx-auto w-full max-w-md space-y-6 px-4 py-10 md:px-8">
      <div className="space-y-2"><p className="eyebrow">Claim this business</p>
        <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.03em]">{b.name}</h1>
        <p className="text-gray-600">{b.destination.name} · {b.address}</p></div>
      {mine ? <p className="notice">This listing is yours. <Link href={`/dashboard/${b.id}`} className="font-medium underline">Open the dashboard</Link></p>
        : b.ownerId ? <p className="notice">This listing already has an owner.</p>
        : waiting ? <p className="notice border-pine-200 bg-pine-50 text-pine-900">Request sent. Our team will check it, and once approved the listing shows under “My businesses”.</p>
        : b.claimById ? <p className="notice">Someone has already asked to claim this listing. Our team is checking it.</p>
        : isListedNumber(b, user.mobile) ? (
          <form action={claim} className="space-y-3"><input type="hidden" name="slug" value={slug} />
            <p className="text-sm text-gray-600">{otpOn() ? "You signed in with" : "Your account uses"} {user.mobile}, the number on this listing. Our team approves each claim before you can manage the listing.</p>
            <button className="btn-primary h-12 w-full">Yes, this is my business</button></form>
        ) : (
          <p className="notice">You&apos;re signed in as {user.mobile}, but this listing&apos;s number ends in {b.whatsapp.slice(-4)}. Log out and sign in with that number to claim it.</p>
        )}
    </main>
  );
}
