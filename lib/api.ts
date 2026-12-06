import { parseAttrs, PRICE_UNIT } from "./attributes";
import { embedUrl, videoUrl } from "./videos";
import { photoUrl } from "./photos";
import { isVerified } from "./verification";
import type { User } from "@prisma/client";
import { currentUser } from "./session";

// Public read-only API (Phase 3 groundwork). Every shape is an explicit allow-list: a new column on Business is private until it is added here.
// Owner name, phone and WhatsApp number are left out on purpose; travellers reach a business through the enquiry flow.
// ponytail: no rate limiting or API keys; put a limit in the reverse proxy before it is advertised widely.
export const SITE = () => process.env.SITE_URL ?? "http://localhost:3000";
export const abs = (path: string) => new URL(path, SITE()).href;

// Read endpoints are public data, so any site or app may call them from a browser too
export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=60" } });
export const apiError = (message: string, status: number) => json({ error: message }, status);

type Named = { slug: string; name: string; nameHi?: string | null };
const named = (x: Named) => ({ slug: x.slug, name: x.name, nameHi: x.nameHi ?? null });

export const categoryDto = (c: Named & { groupName: string }) => ({ ...named(c), group: c.groupName });

export const destinationDto = (d: Named & { overview: string; overviewHi?: string | null; lat: number; lng: number; region?: Named | null }) => ({
  ...named(d), overview: d.overview, overviewHi: d.overviewHi ?? null, lat: d.lat, lng: d.lng, region: d.region ? named(d.region) : null, url: abs(`/${d.slug}`),
});

export type ApiBusiness = Named & {
  description: string; descriptionHi: string | null; address: string; lat: number | null; lng: number | null; priceFrom: number | null; priceTo: number | null; attrs: string;
  rating: number; reviewCount: number; recommended: boolean; verifiedUntil: Date | null;
  category: Named & { groupName: string }; destination: Named; locality: Named | null;
  photos: { file: string; alt: string }[]; videos: { kind: string; ref: string; title: string }[];
};
export const businessInclude = {
  category: true, destination: true, locality: true,
  photos: { orderBy: { position: "asc" } }, videos: { where: { status: "ready" }, orderBy: { createdAt: "asc" } },
} as const;

export const businessDto = (b: ApiBusiness) => ({
  ...named(b), description: b.description, descriptionHi: b.descriptionHi,
  category: categoryDto(b.category), destination: named(b.destination), locality: b.locality ? named(b.locality) : null,
  address: b.address, location: b.lat != null && b.lng != null ? { lat: b.lat, lng: b.lng } : null,
  price: b.priceFrom ? { from: b.priceFrom, to: b.priceTo, currency: "INR", unit: PRICE_UNIT[b.category.groupName] ?? null } : null,
  details: parseAttrs(b.attrs),
  rating: b.reviewCount ? { average: Math.round(b.rating * 10) / 10, count: b.reviewCount } : null,
  verified: isVerified(b), recommended: b.recommended,
  photos: b.photos.map((p) => ({ url: abs(photoUrl(p.file)), thumbnail: abs(photoUrl(p.file, true)), alt: p.alt })),
  videos: b.videos.map((v) => ({ title: v.title, kind: v.kind, url: v.kind === "upload" ? abs(videoUrl(v.ref)) : embedUrl(v.kind, v.ref) })),
  url: abs(`/business/${b.slug}`),
});

// ?page=1&limit=20, limit at most 50
export function pageOf(sp: URLSearchParams) {
  const page = Math.max(1, Math.floor(Number(sp.get("page"))) || 1), limit = Math.min(50, Math.max(1, Math.floor(Number(sp.get("limit"))) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

// Signed-in endpoints: one traveller's own data, never cached or shared, and no CORS header (native apps don't need one, and a browser page on another site shouldn't read it).
// The user comes from the bearer token or the cookie (currentUser); every query behind these routes is already scoped to that user's id.
const NO_STORE = { "Cache-Control": "no-store" };
export const mine = async (run: (u: User) => Promise<Response>) => {
  const u = await currentUser();
  return u ? run(u) : Response.json({ error: "Not signed in." }, { status: 401, headers: NO_STORE });
};
export const own = (data: unknown, status = 200) => Response.json(data, { status, headers: NO_STORE });
export const ownError = (message: string, status: number) => own({ error: message }, status);
export const body = async (req: Request) => (await req.json().catch(() => null)) as Record<string, unknown> | null;
