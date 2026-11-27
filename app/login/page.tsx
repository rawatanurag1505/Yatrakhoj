import { redirect } from "next/navigation";
import Ridges from "@/components/Ridges";
import { currentUser, safeNext } from "@/lib/session";
import LoginForm from "./LoginForm";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; admin?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await currentUser()) redirect(next);
  return (
    <main className="shell grid min-h-[calc(100dvh-4rem)] items-center gap-12 py-12 md:grid-cols-2">
      <div className="relative hidden aspect-[4/5] overflow-hidden rounded-[2rem] border border-gray-200/80 md:block">
        <Ridges seed="login-panel" animate className="size-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-pine-950/75 via-transparent to-transparent" />
        <div className="absolute inset-x-0 bottom-0 space-y-2 p-10 text-white">
          <p className="font-mono text-[11px] tracking-[0.18em] text-white/70 uppercase">For travellers and owners</p>
          <p className="max-w-sm text-2xl leading-snug font-semibold tracking-tight">One number, no password. We text you a code each time.</p>
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm space-y-8">
        <div className="space-y-2">
          <p className="eyebrow">{sp.admin ? "Admin" : "Welcome back"}</p>
          <h1 className="text-3xl font-semibold tracking-tighter md:text-4xl">{sp.admin ? "Admin sign in" : "Sign in with your mobile"}</h1>
          <p className="text-gray-600">New here? Signing in creates your account.</p>
        </div>
        <LoginForm next={next} admin={!!sp.admin} />
      </div>
    </main>
  );
}
