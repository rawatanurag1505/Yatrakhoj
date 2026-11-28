import PageHead from "@/components/PageHead";

export const metadata = { title: "How we pick Recommended listings", description: "Recommended is an editorial pick by the YatraKhoj team. It is never sold." };

// FEAT-03: Recommended is editorial, never sold, and its criteria are published here
export default function Recommended() {
  return (
    <main className="shell max-w-3xl">
      <PageHead crumbs={[["Home", "/"], ["Recommended", "/recommended"]]} eyebrow="Editorial policy" title="How we pick Recommended listings" />
      <div className="space-y-6 text-gray-700">
        <p className="text-lg">The <b>Recommended</b> badge is chosen by the YatraKhoj team. It can&apos;t be bought, and it is never part of a plan or an advertising package.</p>
        <section className="space-y-2"><h2 className="text-xl font-semibold text-ink">What we look for</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Consistently good reviews from travellers who actually enquired, with replies from the owner.</li>
            <li>Quick, reliable answers to enquiries on WhatsApp and phone.</li>
            <li>An accurate, complete profile: real photos, prices, location and contact details.</li>
            <li>No unresolved complaints or reports about safety, pricing or conduct.</li>
            <li>A local business that serves the yatra circuit year after year.</li>
          </ul></section>
        <section className="space-y-2"><h2 className="text-xl font-semibold text-ink">How it differs from other labels</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b>Sponsored</b>: the business paid to appear in that position. Paid placements are always labelled.</li>
            <li><b>Premium</b>: the business is on a Business or Premium plan.</li>
            <li><b>Recommended</b>: our editorial pick, reviewed regularly and removed if a listing stops meeting the criteria above.</li>
          </ul></section>
      </div>
    </main>
  );
}
