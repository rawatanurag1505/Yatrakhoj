import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { fileReport, REASONS } from "@/lib/reports";

// PROF-08 / MEDIA-08: anyone can report the listing or one of its photos (limits live in lib/reports.ts)
async function report(fd: FormData) {
  "use server";
  // ponytail: trusts x-real-ip / the last x-forwarded-for hop, like reviews: one reverse proxy in front
  const h = await headers(), ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const slug = String(fd.get("slug"));
  const msg = await fileReport({ slug, photoId: Number(fd.get("photo")) || null, reason: String(fd.get("reason")), note: String(fd.get("note") ?? ""), ip });
  redirect(`/business/${encodeURIComponent(slug)}?msg=${encodeURIComponent(msg)}#reviews`);
}

export default function ReportListing({ slug, photos }: { slug: string; photos: { id: number; alt: string }[] }) {
  return (
    <details className="rounded-[1.125rem] border border-gray-200 p-4 text-sm">
      <summary className="cursor-pointer font-bold text-gray-600">Report this listing</summary>
      <form action={report} className="mt-3 grid max-w-md gap-3">
        <input type="hidden" name="slug" value={slug} />
        {photos.length > 0 && <div className="field"><label htmlFor="rp-photo" className="label">What is it about?</label>
          <select id="rp-photo" name="photo" className="input h-10"><option value="">The listing</option>{photos.map((p, i) => <option key={p.id} value={p.id}>Photo {i + 1}: {p.alt.slice(0, 60)}</option>)}</select></div>}
        <div className="field"><label htmlFor="rp-reason" className="label">Reason</label>
          <select id="rp-reason" name="reason" required defaultValue="" className="input h-10"><option value="" disabled>Choose one</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div className="field"><label htmlFor="rp-note" className="label">Details (optional)</label><textarea id="rp-note" name="note" rows={2} maxLength={300} className="w-full px-3 py-2" /></div>
        <button className="btn-ghost h-10 w-fit px-4">Send report</button>
      </form>
    </details>
  );
}
