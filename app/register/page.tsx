import FormDraft from "@/components/FormDraft";
import { redirect } from "next/navigation";
import { ChatCircleText, CheckCircle, Storefront } from "@phosphor-icons/react/dist/ssr";
import BusinessForm from "@/components/BusinessForm";
import { businessFromForm } from "@/lib/business";
import { db } from "@/lib/db";
import { planLimits } from "@/lib/limits";
import { limit } from "@/lib/limit";
import { addPhotos } from "@/lib/media";
import { currentUser } from "@/lib/session";
import { tellAdmins } from "@/lib/settings";
export const dynamic = "force-dynamic";
async function create(fd: FormData) {
  "use server";
  const user = await currentUser();
  if (!user) redirect("/login?mode=signup&next=/register");
  const data = await businessFromForm(fd);
  if (typeof data === "string") redirect(`/register?msg=${encodeURIComponent(data)}`);
  if (!(await limit(`listing:${user.id}`, 5, 86400_000))) redirect(`/register?msg=${encodeURIComponent("That is a lot of listings for one day. Try again tomorrow.")}`);
  const { id } = await db.business.create({ data: { ...data, ownerId: user.id } });
  // the listing is kept even if a photo is refused; the owner adds it again from the dashboard
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  const added = files.length ? await addPhotos(user, id, files) : null;
  await tellAdmins("listing", `New listing waiting for approval: ${data.name}`, "/admin/approvals");
  redirect(`/dashboard?submitted=1${added && !added.ok ? `&msg=${encodeURIComponent(added.message)}` : ""}`);
}
export default async function Register({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await currentUser(), { msg } = await searchParams;
  if (!user) redirect("/login?mode=signup&next=/register");
  const steps = [[Storefront, "Fill in the basics", "Takes about two minutes. Add a few photos too."], [CheckCircle, "We check it", "Usually within a day, so travellers can trust every listing."], [ChatCircleText, "Enquiries arrive on WhatsApp", "Straight to your number, with no commission."]] as const;
  return (
    <main className="shell grid gap-12 py-10 md:py-14 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-8 lg:sticky lg:top-24 lg:self-start">
        <div className="space-y-3">
          <p className="eyebrow">Free listing</p>
          <h1 className="text-4xl font-extrabold tracking-[-0.04em] text-pine-800 md:text-5xl">List your business</h1>
          <p className="max-w-[45ch] text-gray-600">Homestays, hotels, camps, taxis, trek operators, guides and dhabas on the Garhwal circuit.</p>
        </div>
        <ol className="space-y-5 border-l border-gray-200 pl-6">
          {steps.map(([I, t, d], i) => (
            <li key={t} className="relative space-y-1">
              <span className="absolute top-0.5 -left-[37px] grid size-6 place-items-center rounded-full border border-gray-200 bg-paper font-mono text-[11px] text-gray-500">{i + 1}</span>
              <p className="flex items-center gap-2 font-medium"><I size={18} className="text-green-600" />{t}</p>
              <p className="text-sm text-gray-500">{d}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="panel p-6 md:p-10">
        {msg && <p role="alert" className="notice mb-4 border-red-200 bg-red-50 text-red-800">{msg}</p>}
        <FormDraft key={msg ? Date.now() : "new"} name="yk_register_draft"><BusinessForm action={create} owner={user.name ?? ""} whatsapp={user.mobile} submit="Submit for approval" photos={(await planLimits("free")).photos} /></FormDraft>
      </div>
    </main>
  );
}
