import { redirect } from "next/navigation";
import { audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { currentUser, ownBusinesses, PERMS } from "@/lib/session";

const LABEL = { enquiries: "Leads", photos: "Photos", reviews: "Review replies" };
const back = (id: number, msg: string): never => redirect(`/dashboard/${id}?msg=${encodeURIComponent(msg)}#staff`);

// owner-only: ownBusinesses(user) with no permission excludes staff, so staff can't add or remove staff
async function ownerBusiness(id: number) {
  const user = await currentUser();
  const b = user && (await db.business.findFirst({ where: { id, ...ownBusinesses(user) } }));
  return b ? { user: user!, b } : null;
}

async function addStaff(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), o = await ownerBusiness(id);
  if (!o) return;
  const mobile = String(fd.get("mobile") ?? "").trim(), perms = PERMS.filter((p) => fd.get(p) === "on");
  if (!/^\d{10}$/.test(mobile)) back(id, "Enter a 10-digit mobile number.");
  if (!perms.length) back(id, "Give at least one permission.");
  // the account is created now if needed; the person signs in later with an OTP to this number
  const u = await db.user.upsert({ where: { mobile }, update: {}, create: { mobile } });
  if (u.id === o.b.ownerId) back(id, "That's the owner's own number.");
  await db.businessStaff.upsert({ where: { businessId_userId: { businessId: id, userId: u.id } }, create: { businessId: id, userId: u.id, perms: perms.join(",") }, update: { perms: perms.join(",") } });
  await audit(o.user.id, "staff.set", `business:${id}`, `user:${u.id} ${perms.join(",")}`); // RBAC-07
  back(id, `Staff ${mobile} can now manage: ${perms.map((p) => LABEL[p]).join(", ")}.`);
}

async function removeStaff(fd: FormData) {
  "use server";
  const id = Number(fd.get("bid")), o = await ownerBusiness(id);
  if (!o) return;
  const userId = Number(fd.get("uid"));
  await db.businessStaff.deleteMany({ where: { businessId: id, userId } });
  await audit(o.user.id, "staff.remove", `business:${id}`, `user:${userId}`);
  back(id, "Staff member removed.");
}

export default async function Staff({ id }: { id: number }) {
  const staff = await db.businessStaff.findMany({ where: { businessId: id }, include: { user: { select: { mobile: true, name: true } } } });
  return (
    <section id="staff" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Staff</h2>
      {staff.map((s) => (
        <div key={s.id} className="flex items-center justify-between rounded-2xl border border-gray-200/80 bg-white p-3 text-sm">
          <span>{s.user.mobile}{s.user.name && ` (${s.user.name})`} · {s.perms.split(",").map((p) => LABEL[p as keyof typeof LABEL]).join(", ")}</span>
          <form action={removeStaff}><input type="hidden" name="bid" value={id} /><input type="hidden" name="uid" value={s.userId} /><button className="text-red-600 underline">Remove</button></form>
        </div>
      ))}
      <form action={addStaff} className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200/80 bg-white p-4 text-sm">
        <input type="hidden" name="bid" value={id} />
        <input name="mobile" required pattern="[0-9]{10}" inputMode="numeric" placeholder="Staff mobile (10 digits)" className="input w-56" />
        {PERMS.map((p) => <label key={p}><input type="checkbox" name={p} defaultChecked={p === "enquiries"} /> {LABEL[p]}</label>)}
        <button className="btn-primary">Add or update</button>
      </form>
      <p className="text-xs text-gray-500">Staff never see billing or this staff list. Adding an existing staff number updates their permissions.</p>
    </section>
  );
}
