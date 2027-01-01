import { Plus } from "@phosphor-icons/react/dist/ssr";
import Drawer from "@/components/Drawer";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser, PERMS } from "@/lib/session";
import { PERM_LABEL as LABEL, removeStaff as remove, setStaff } from "@/lib/staff";

const back = (id: number, msg: string): never => redirect(`/dashboard/${id}?s=profile&msg=${encodeURIComponent(msg)}#staff`);

// owner-only, and the rules live in lib/staff.ts
async function addStaff(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) back(id, (await setStaff(user, id, String(fd.get("mobile") ?? "").trim(), PERMS.filter((p) => fd.get(p) === "on"))).message);
}

async function removeStaff(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), user = await currentUser();
  if (user) back(id, (await remove(user, id, Number(fd.get("uid")))).message);
}

export default async function Staff({ id }: { id: number }) {
  const staff = await db.businessStaff.findMany({ where: { businessId: id }, include: { user: { select: { mobile: true, name: true } } } });
  return (
    <section id="staff" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Staff</h2>
        <Drawer label="Add staff" icon={<Plus size={16} />}>
          <form action={addStaff} className="space-y-4">
        <input type="hidden" name="bid" value={id} />
        <input name="mobile" aria-label="Staff mobile number" required pattern="[0-9]{10}" inputMode="numeric" placeholder="Staff mobile (10 digits)" className="input" />
        {PERMS.map((p) => <label key={p} className="flex items-center gap-2"><input type="checkbox" name={p} defaultChecked={p === "enquiries"} /> {LABEL[p]}</label>)}
        <button className="btn-primary h-11 w-full">Add or update</button>
      </form>
        </Drawer>
      </div>
      {staff.map((s) => (
        <div key={s.id} className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-3 text-sm">
          <span>{s.user.mobile}{!s.pending && s.user.name && ` (${s.user.name})`}{s.pending && " · invited, not accepted yet"} · {s.perms.split(",").map((p) => LABEL[p as keyof typeof LABEL]).join(", ")}</span>
          <form action={removeStaff}><input type="hidden" name="bid" value={id} /><input type="hidden" name="uid" value={s.userId} /><button className="text-red-600 underline">Remove</button></form>
        </div>
      ))}
      <p className="text-xs text-gray-500">Staff never see billing or this staff list. Adding an existing staff number updates their permissions.</p>
    </section>
  );
}
