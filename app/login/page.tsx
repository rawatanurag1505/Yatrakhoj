import Link from "next/link";
import { redirect } from "next/navigation";
import Ridges from "@/components/Ridges";
import { currentUser, safeNext } from "@/lib/session";
import { otpOn } from "@/lib/auth";
import { mailOn } from "@/lib/email";
import LoginForm, { EmailForm, SignupForm } from "./LoginForm";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; admin?: string; mode?: string; by?: string; reset?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await currentUser()) redirect(next);
  const codes = otpOn(), signup = !sp.admin && sp.mode === "signup", byEmail = !signup && (!codes || sp.by === "email");
  const to = (q: Record<string, string>) => `/login?${new URLSearchParams({ ...q, ...(sp.admin && { admin: "1" }), ...(next !== "/" && { next }) })}`;
  const tab = (on: boolean) => `flex-1 rounded-full px-3 py-2 text-center text-sm font-bold ${on ? "bg-pine-800 text-white" : "text-gray-600 hover:text-ink"}`;
  return (
    <main className="shell grid items-stretch gap-6 py-8 md:py-12 lg:grid-cols-[1.1fr_1fr]">
      {/* The ridges are the design's sunrise photo: a navy panel with the pitch and three reasons to sign in */}
      <section className="relative isolate hidden min-h-[560px] overflow-hidden rounded-3xl bg-pine-900 text-white lg:block" aria-label="Discover your next journey">
        <Ridges seed="login-panel" bare className="absolute inset-0 -z-10 size-full opacity-30" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-pine-950/90 via-pine-900/40 to-pine-900/70" />
        <div className="flex h-full flex-col justify-end space-y-6 p-10 xl:p-12">
          <p className="w-fit rounded-full border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-bold tracking-[0.08em] uppercase"><span className="mr-2 inline-block size-2 rounded-full bg-orange-500" />Travel more meaningfully</p>
          <h2 className="max-w-md text-4xl leading-[1.1] font-extrabold tracking-[-0.04em] xl:text-5xl">Your next journey starts here.</h2>
          <p className="max-w-md text-pine-100">Discover beautiful stays, unforgettable local experiences and trusted travel partners across the Garhwal Himalayas.</p>
          <ul className="grid gap-2.5 text-sm font-semibold">
            {["Verified local partners", "Stays & tours for every trip", "Plan with confidence"].map((t) => <li key={t} className="flex items-center gap-2.5"><span className="grid size-6 place-items-center rounded-full bg-white/15 text-xs text-orange-300">✓</span>{t}</li>)}
          </ul>
        </div>
      </section>
      <section className="grid place-items-center" aria-label="Account">
        <div className="panel w-full max-w-md space-y-8 p-7 md:p-10">
          {!sp.admin && <nav aria-label="Log in or sign up" className="flex gap-1 rounded-full border border-gray-200 bg-white p-1">
            <Link href={to({})} aria-current={!signup ? "page" : undefined} className={tab(!signup)}>Log in</Link>
            <Link href={to({ mode: "signup" })} aria-current={signup ? "page" : undefined} className={tab(signup)}>Sign up</Link>
          </nav>}
          <div className="space-y-2">
            <p className="eyebrow">{sp.admin ? "Admin" : "Welcome to YatraKhoj"}</p>
            <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{sp.admin ? "Admin sign in" : signup ? "Create your account" : "Log in"}</h1>
            <p className="text-gray-600">{sp.admin ? "Staff access only." : next.startsWith("/dashboard/notifications/confirm") ? "Log in to confirm your email." : next === "/register" ? (signup ? "You need an account to list your business. Already have one? Choose Log in." : "Log in to list your business.") : signup ? (codes ? "Free for travellers. We check your mobile with a code." : "Free for travellers.") : "Welcome back."}</p>
          </div>
          {codes && !signup && <nav aria-label="Log in with" className="flex gap-4 text-sm font-semibold">
            <Link href={to({})} aria-current={!byEmail ? "true" : undefined} className={!byEmail ? "text-pine-800 underline underline-offset-8" : "text-gray-500"}>Mobile code</Link>
            <Link href={to({ by: "email" })} aria-current={byEmail ? "true" : undefined} className={byEmail ? "text-pine-800 underline underline-offset-8" : "text-gray-500"}>Email and password</Link>
          </nav>}
          {sp.reset && <p role="status" className="notice border-pine-200 bg-pine-50 text-pine-900">Password changed. Log in with your new one.</p>}
          {byEmail ? <EmailForm next={next} codes={codes} reset={!sp.admin && mailOn()} /> : signup && !codes ? <SignupForm next={next} /> : <LoginForm key={signup ? "up" : "in"} next={next} admin={!!sp.admin} signup={signup} />}
          <p className="border-t border-gray-200 pt-5 text-center text-xs text-gray-500">🔒 {codes ? "Your mobile number is your account." : "Your password is stored encrypted."} <b className="text-gray-700">Travel with peace of mind.</b></p>
        </div>
      </section>
    </main>
  );
}
