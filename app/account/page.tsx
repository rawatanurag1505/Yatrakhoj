import Link from "next/link";
import { isAdminAccount, isStaff, myReviews } from "@/lib/account";
import { otpOn } from "@/lib/auth";
import { mailOn } from "@/lib/email";
import { photoUrl } from "@/lib/photos";
import { requireUser } from "@/lib/session";
import AccountShell from "@/components/AccountShell";
import ChangeMobile from "./ChangeMobile";
import { emailAndPassword, profile, removeAccount, removeReview, resendConfirmation } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };

export default async function Account({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const codes = otpOn(), u = await requireUser("/account"), { msg } = await searchParams, reviews = await myReviews(u);
  return (
    <AccountShell title="My account" intro={<>Signed in as <span className="font-mono">+91 {u.mobile}</span>.</>}>
      {msg && <p role="status" className="notice">{msg}</p>}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <section className="rise space-y-4 rounded-2xl border border-gray-200 bg-white p-5 md:p-6"><h2 className="text-lg font-semibold">Profile</h2>
          <form action={profile} className="flex flex-wrap items-start gap-5">
            {u.photo ? <img src={photoUrl(u.photo, true)} alt="" className="size-20 rounded-full object-cover" width={80} height={80} /> : <span className="grid size-20 place-items-center rounded-full bg-pine-100 text-2xl font-semibold text-pine-800">{(u.name ?? "T").slice(0, 1).toUpperCase()}</span>}
            <div className="min-w-0 flex-1 basis-64 space-y-4">
              <div className="field"><label htmlFor="name" className="label">Name (shown on your reviews)</label><input id="name" name="name" required maxLength={60} defaultValue={u.name ?? ""} className="input h-10" /></div>
              <div className="field"><label htmlFor="photo" className="label">Photo (JPG, PNG or WebP, at least 200 px)</label><input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="w-full min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-pine-800" /></div>
              <button className="btn-primary h-10 px-5">Save profile</button>
            </div>
          </form>
        </section>

        <section className="rise space-y-4 rounded-2xl border border-gray-200 bg-white p-5 md:p-6" style={{ "--i": 1 } as React.CSSProperties}><h2 className="text-lg font-semibold">Email and password</h2>
          <p className="text-sm text-gray-600">{u.email && u.passwordHash && (u.emailVerifiedAt || !codes) ? "You can log in with this email." : u.email && u.passwordHash ? "Confirm this email, then you can log in with it." : "Set these to log in with email."}{isAdminAccount(u) ? " Enter your current admin password; it doesn't change." + (codes ? " A code to your mobile is still needed." : "") : isStaff(u) ? (codes ? " A code to your mobile is still needed." : "") : ""}</p>
          {mailOn() && u.email && !u.emailVerifiedAt && <div className="notice flex flex-wrap items-center justify-between gap-3">
            <p>This email isn&apos;t confirmed yet.{!isStaff(u) && " Until it is, you can't reset a forgotten password with it."}</p>
            <form action={resendConfirmation}><button className="btn-ghost h-9 px-3.5 text-sm">Send confirmation link</button></form>
          </div>}
          <form action={emailAndPassword} className="grid gap-4 sm:grid-cols-2">
            <div className="field"><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" required maxLength={120} autoComplete="username" defaultValue={u.email ?? ""} className="input h-10" /></div>
            <div className="field"><label htmlFor="password" className="label">{isAdminAccount(u) ? "Admin password" : "New password (8 or more characters)"}</label><input id="password" name="password" type="password" required minLength={isAdminAccount(u) ? undefined : 8} maxLength={200} autoComplete={isAdminAccount(u) ? "current-password" : "new-password"} className="input h-10" /></div>
            <button className="btn-primary h-10 justify-self-start px-5">Save</button></form>
        </section>

        {codes && <section className="rise space-y-4 rounded-2xl border border-gray-200 bg-white p-5 md:p-6" style={{ "--i": 2 } as React.CSSProperties}><h2 className="text-lg font-semibold">Change mobile number</h2>
          <p className="text-sm text-gray-600">We text a code to the new number. Your enquiries move with you; WhatsApp and push alert consents don&apos;t, so set them again in <Link href="/dashboard/notifications" className="underline">notifications</Link>.</p>
          <ChangeMobile /></section>}

        <section className="rise space-y-4 rounded-2xl border border-gray-200 bg-white p-5 md:p-6" style={{ "--i": 3 } as React.CSSProperties}><h2 className="text-lg font-semibold">My reviews</h2>
        {reviews.length ? <ul className="divide-y divide-gray-200 border-t border-gray-200 text-sm">{reviews.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
            <div className="min-w-0 flex-1"><Link href={`/business/${r.business.slug}#reviews`} className="font-medium hover:underline">{r.business.name}</Link>
              <p className="text-xs text-gray-500">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} · {r.status}{r.status === "rejected" && " by moderators"} · {r.createdAt.toLocaleDateString("en-IN")}</p>
              <p className="mt-1 text-gray-700">{r.text}</p></div>
            {r.status !== "rejected" && <form action={removeReview}><input type="hidden" name="id" value={r.id} /><button className="btn h-9 bg-red-700 px-3 text-white">Delete</button></form>}
          </li>))}</ul>
          : <p className="text-sm text-gray-600">You haven&apos;t written a review yet. After an enquiry, we&apos;ll ask how it went.</p>}
        </section>
      </div>

      <section className="flex flex-wrap items-end justify-between gap-5 rounded-2xl border border-red-200 bg-red-50/50 p-5 md:p-6">
        <div className="min-w-0 flex-1 basis-80 space-y-2"><h2 className="text-lg font-semibold text-red-700">Delete my account</h2>
          <p className="max-w-[70ch] text-sm text-gray-600">Removes your reviews, trips, sign-ins and alert consents and clears your name and photo. Enquiries you sent stay with the businesses that received them. This can&apos;t be undone.</p></div>
        <form action={removeAccount} className="flex flex-wrap items-end gap-2">
          <div className="field"><label htmlFor="confirm" className="label">Type DELETE to confirm</label><input id="confirm" name="confirm" required autoComplete="off" className="input h-10 w-40" /></div>
          <button className="btn h-10 bg-red-700 px-4 text-white">Delete account</button></form>
      </section>
    </AccountShell>
  );
}
