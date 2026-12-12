// BIZ-02 / DASH-04: how complete a listing is, with the missing items in the order they help most.
type L = { id: number; description: string; priceFrom: number | null; lat: number | null; hours: string; attrs: string; faqs: string; website: string | null; photos: number };

export function completeness(b: L) {
  const at = (s: string, hash: string) => `/dashboard/${b.id}?s=${s}#${hash}`;
  const items: [string, boolean, number, string][] = [
    ["Add at least 3 photos", b.photos >= 3, 25, at("media", "photos")],
    ["Set your price", b.priceFrom != null, 15, at("profile", "details")],
    ["Describe your business (100 characters or more)", b.description.trim().length >= 100, 15, at("profile", "details")],
    ["Set your opening hours", !!b.hours && b.hours !== "{}", 15, at("profile", "details")],
    ["Pin your exact location", b.lat != null, 10, at("profile", "details")],
    ["Tick your amenities and details", !!b.attrs && b.attrs !== "{}", 10, at("profile", "details")],
    ["Answer a common question", !!b.faqs, 5, at("profile", "details")],
    ["Add your website", !!b.website, 5, at("profile", "social")],
  ];
  return { percent: items.reduce((n, [, done, w]) => n + (done ? w : 0), 0), todo: items.filter(([, done]) => !done).map(([label, , , href]) => ({ label, href })) };
}
