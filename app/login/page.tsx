import { redirect } from "next/navigation";
import Ridges from "@/components/Ridges";
import { currentUser, safeNext } from "@/lib/session";
import LoginForm from "./LoginForm";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; admin?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await currentUser()) redirect(next);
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
          <div className="space-y-2">
            <p className="eyebrow">{sp.admin ? "Admin" : "Welcome to YatraKhoj"}</p>
            <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-pine-800 md:text-4xl">{sp.admin ? "Admin sign in" : "Sign in with your mobile"}</h1>
            <p className="text-gray-600">{sp.admin ? "Staff access only." : "New here? Signing in creates your free traveller account."}</p>
          </div>
          <LoginForm next={next} admin={!!sp.admin} />
          <p className="border-t border-gray-200 pt-5 text-center text-xs text-gray-500">🔒 One number, no password. We text you a code each time. <b className="text-gray-700">Travel with peace of mind.</b></p>
        </div>
      </section>
    </main>
  );
}
