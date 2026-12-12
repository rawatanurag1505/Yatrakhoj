export const metadata = { title: "Review guidelines" };

// REV-11: the rules lib/reviews.ts and our moderators apply
export default function ReviewGuidelines() {
  return (
    <main className="shell max-w-3xl space-y-6 py-10">
      <h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">Review guidelines</h1>
      {[
        ["Write about your own visit", "Review a place or service you actually used. One review per traveller per business; you can edit yours any time."],
        ["Be fair and specific", "Say what was good and what wasn't, with enough detail to help the next traveller (20 to 1,500 characters)."],
        ["Keep it safe", "No phone numbers, links, personal details, abuse, hate or threats. Photos must be your own and show your visit."],
        ["No paid or fake reviews", "Don't review your own business or a competitor, and don't offer or accept anything in return for a review."],
        ["What we check", "Some reviews, including all reviews with photos, are looked at before they appear. Anyone can report a review, and we remove ones that break these rules. A business can reply but can't remove your review."],
      ].map(([h, t]) => <section key={h} className="space-y-1"><h2 className="text-lg font-semibold">{h}</h2><p className="text-gray-600">{t}</p></section>)}
    </main>
  );
}
