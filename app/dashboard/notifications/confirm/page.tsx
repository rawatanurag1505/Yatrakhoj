import Link from "next/link";
import { redirect } from "next/navigation";
import { confirmOk } from "@/lib/email";
import { confirmEmail } from "@/lib/preferences";
import { requireUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm email", robots: { index: false } };

async function confirm(fd: FormData) {
  "use server";
  const u = await requireUser("/account");
  const ok = (await confirmEmail(u, Number(fd.get("u")), String(fd.get("t") ?? ""))) === "ok";
  redirect(`/account?msg=${encodeURIComponent(ok ? "Email confirmed." : "That confirmation link isn't valid any more. Send a new one from this page.")}`);
}

// ANL-07: the link in the confirmation email. It only counts for the account it was sent for, signed in: a mistyped
// address belongs to someone who must not be able to confirm it (and then reset the password). Opening the link changes
// nothing; the button does, so mail scanners can't either.
export default async function Confirm({ searchParams }: { searchParams: Promise<{ u?: string; t?: string }> }) {
  const sp = await searchParams, id = String(sp.u ?? ""), t = String(sp.t ?? "");
  const u = await requireUser(`/dashboard/notifications/confirm?${new URLSearchParams({ u: id, t })}`);
  const mine = u.id === Number(id), valid = mine && !!u.email && confirmOk(u.id, u.email, t);
  return (
    <main className="shell grid place-items-center py-10">
      <div className="panel w-full max-w-md space-y-5 p-7 md:p-10">
        <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">Confirm your email</h1>
        {valid ? (
          <form action={confirm} className="space-y-5"><input type="hidden" name="u" value={id} /><input type="hidden" name="t" value={t} />
            <p className="text-sm break-words text-gray-600">Confirm <b>{u.email}</b> for the account with mobile ending {u.mobile.slice(-4)}.</p>
            <button className="btn-primary h-12 w-full">Confirm my email</button>
          </form>
        ) : (
          <p role="alert" className="notice">{mine ? "That confirmation link isn't valid any more. Send a new one from My account." : "That link is for another account. Log out, then log in to the account it was sent for."}</p>
        )}
        <p className="text-sm"><Link href="/account" className="font-semibold text-pine-700 underline">My account</Link></p>
      </div>
    </main>
  );
}
