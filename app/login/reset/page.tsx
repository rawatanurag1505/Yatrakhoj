import Link from "next/link";
import { cookies } from "next/headers";
import { accountForReset } from "@/lib/account";
import { mailOn, RESET_COOKIE } from "@/lib/email";
import { choosePassword, forgotPassword } from "../actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Reset password", robots: { index: false }, referrer: "no-referrer" as const };

const ERRORS: Record<string, string> = { limit: "Too many attempts. Try again later.", match: "The two passwords don't match.", short: "Use a password of at least 8 characters." };

export default async function Reset({ searchParams }: { searchParams: Promise<{ sent?: string; err?: string }> }) {
  const sp = await searchParams, token = (await cookies()).get(RESET_COOKIE)?.value;
  const account = token ? await accountForReset(token) : null;
  return (
    <main className="shell grid place-items-center py-10">
      <div className="panel w-full max-w-md space-y-5 p-7 md:p-10">
        <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800">{account ? "Choose a new password" : "Reset password"}</h1>
        {sp.err && ERRORS[sp.err] && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{ERRORS[sp.err]}</p>}
        {account ? (
          <form action={choosePassword} className="space-y-5">
            <p className="text-sm text-gray-600">For the account with mobile ending {account.mobile.slice(-4)}. You will be logged out on every device.</p>
            <input type="email" name="email" value={account.email!} autoComplete="username" readOnly hidden />
            <div className="field"><label htmlFor="password" className="label">New password</label><input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" /><p className="hint">At least 8 characters.</p></div>
            <div className="field"><label htmlFor="again" className="label">New password again</label><input id="again" name="again" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" /></div>
            <button className="btn-primary h-12 w-full">Change password</button>
          </form>
        ) : sp.sent ? (
          <p role="status" className="notice border-pine-200 bg-pine-50 text-pine-900">If an account has confirmed that email, we have sent it a link. It works for one hour. Check your spam folder too.</p>
        ) : !mailOn() ? (
          <p className="text-sm text-gray-600">Password reset by email isn&apos;t available yet. <Link href="/contact" className="font-semibold text-pine-700 underline">Contact YatraKhoj support</Link>.</p>
        ) : (
          <form action={forgotPassword} className="space-y-5">
            {token && <p role="alert" className="notice">That link has expired or was already used. Ask for a new one.</p>}
            <div className="field"><label htmlFor="email" className="label">Your account email</label><input id="email" name="email" type="email" required maxLength={120} autoComplete="username" className="input" /></div>
            <button className="btn-primary h-12 w-full">Send reset link</button>
            <p className="hint">Only a confirmed email gets a link. Admin and team accounts can&apos;t reset by email. Ask the site owner.</p>
          </form>
        )}
        <p className="text-sm"><Link href="/login?by=email" className="font-semibold text-pine-700 underline">Back to log in</Link></p>
      </div>
    </main>
  );
}
