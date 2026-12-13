import Link from "next/link";
import { isAdminAccount, isStaff, myReviews } from "@/lib/account";
import { photoUrl } from "@/lib/photos";
import { requireUser } from "@/lib/session";
import ChangeMobile from "./ChangeMobile";
import { emailAndPassword, profile, removeAccount, removeReview } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false } };

export default async function Account({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const u = await requireUser("/account"), { msg } = await searchParams, reviews = await myReviews(u);
  return (
    <main className="shell max-w-3xl space-y-10 py-10">
      <div className="space-y-2"><p className="eyebrow">Your account</p><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">My account</h1>
        <p className="text-sm text-gray-600">Signed in as +91 {u.mobile}. <Link href="/trips" className="underline">My trips</Link> · <Link href="/dashboard/notifications" className="underline">Alert preferences</Link> · <Link href="/enquiries" className="underline">My enquiries</Link></p></div>
      {msg && <p role="status" className="notice">{msg}</p>}

      <section className="panel space-y-4 p-5"><h2 className="text-lg font-semibold">Profile</h2>
        <form action={profile} className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end">
          {u.photo ? <img src={photoUrl(u.photo, true)} alt="" className="size-20 rounded-full object-cover" width={80} height={80} /> : <span className="grid size-20 place-items-center rounded-full bg-pine-100 text-2xl font-semibold text-pine-800">{(u.name ?? "T").slice(0, 1).toUpperCase()}</span>}
          <div className="space-y-3">
            <div className="field"><label htmlFor="name" className="label">Name (shown on your reviews)</label><input id="name" name="name" required maxLength={60} defaultValue={u.name ?? ""} className="input h-10" /></div>
            <div className="field"><label htmlFor="photo" className="label">Photo (JPG, PNG or WebP, at least 200 px)</label><input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" /></div>
            <button className="btn-primary h-10 px-5">Save profile</button>
          </div>
        </form>
      </section>

      <section className="panel space-y-3 p-5"><h2 className="text-lg font-semibold">Email and password</h2>
        <p className="text-sm text-gray-600">{u.emailVerifiedAt && u.passwordHash ? "You can log in with this email." : u.email && u.passwordHash ? "Open the link we emailed you, then you can log in with this email." : "Set these to log in with email."}{isAdminAccount(u) ? " Enter your current admin password; it doesn't change. A code to your mobile is still needed." : isStaff(u) ? " A code to your mobile is still needed." : ""}</p>
        <form action={emailAndPassword} className="flex flex-wrap items-end gap-3">
          <div className="field"><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" required maxLength={120} autoComplete="username" defaultValue={u.email ?? ""} className="input h-10" /></div>
          <div className="field"><label htmlFor="password" className="label">{isAdminAccount(u) ? "Admin password" : "New password (8 or more characters)"}</label><input id="password" name="password" type="password" required minLength={isAdminAccount(u) ? undefined : 8} maxLength={200} autoComplete={isAdminAccount(u) ? "current-password" : "new-password"} className="input h-10" /></div>
          <button className="btn-primary h-10 px-5">Save</button></form>
      </section>

      <section className="panel space-y-3 p-5"><h2 className="text-lg font-semibold">Change mobile number</h2>
        <p className="text-sm text-gray-600">We text a code to the new number. Your enquiries move with you; WhatsApp and push alert consents don&apos;t, so set them again in <Link href="/dashboard/notifications" className="underline">notifications</Link>.</p>
        <ChangeMobile /></section>

      <section className="space-y-3"><h2 className="text-lg font-semibold">My reviews</h2>
        {reviews.length ? <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">{reviews.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0 flex-1"><Link href={`/business/${r.business.slug}#reviews`} className="font-medium hover:underline">{r.business.name}</Link>
              <p className="text-xs text-gray-500">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} · {r.status}{r.status === "rejected" && " by moderators"} · {r.createdAt.toLocaleDateString("en-IN")}</p>
              <p className="mt-1 text-gray-700">{r.text}</p></div>
            <form action={removeReview}><input type="hidden" name="id" value={r.id} /><button className="btn h-9 bg-red-700 px-3 text-white">Delete</button></form>
          </li>))}</ul>
          : <p className="text-sm text-gray-600">You haven&apos;t written a review yet. After an enquiry, we&apos;ll ask how it went.</p>}
      </section>

      <section className="space-y-3 rounded-[1.25rem] border border-red-200 p-5"><h2 className="text-lg font-semibold text-red-700">Delete my account</h2>
        <p className="text-sm text-gray-600">Removes your reviews, trips, sign-ins and alert consents and clears your name and photo. Enquiries you sent stay with the businesses that received them. This can&apos;t be undone.</p>
        <form action={removeAccount} className="flex flex-wrap items-end gap-2">
          <div className="field"><label htmlFor="confirm" className="label">Type DELETE to confirm</label><input id="confirm" name="confirm" required autoComplete="off" className="input h-10 w-40" /></div>
          <button className="btn h-10 bg-red-700 px-4 text-white">Delete account</button></form>
      </section>
    </main>
  );
}
