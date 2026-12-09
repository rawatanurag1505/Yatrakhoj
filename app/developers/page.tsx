export const metadata = { title: "Public API", description: "Read-only JSON API for YatraKhoj destinations, categories and approved listings, plus app sign-in." };

const SITE = process.env.SITE_URL ?? "http://localhost:3000";
const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-xl bg-gray-900 p-4 font-mono text-xs leading-relaxed text-gray-100">{children}</pre>;
const rows: [string, string, string][] = [
  ["GET", "/api/v1/destinations", "Every destination with overview, coordinates and region."],
  ["GET", "/api/v1/categories", "Every category with its group (Stay, Transport, Travel, Food)."],
  ["GET", "/api/v1/businesses", "Approved listings, best rated first. Filters: destination, category (slugs), q (name, English or Hindi). Paging: page, limit (at most 50)."],
  ["GET", "/api/v1/businesses/{slug}", "One approved listing."],
  ["POST", "/api/v1/auth/code", "Send a one-time code to a mobile number. Body: {\"mobile\":\"9876543210\"}."],
  ["POST", "/api/v1/auth/verify", "Trade the code for a token. Body: {\"mobile\":\"...\",\"code\":\"123456\"}."],
  ["GET", "/api/v1/me", "The signed-in user. Needs the token."],
  ["GET", "/api/v1/businesses/{slug}/reviews", "Published reviews, newest first. Reviewer names are first names only."],
  ["POST", "/api/v1/businesses/{slug}/reviews", "Write or edit your review (editable for 30 days). Multipart form: rating (1-5), text (20-1,500 characters), optional aspect_Service, aspect_Value and so on, and up to 5 image files named photos. Reviews with photos or links wait for a moderator; the answer says published or pending. Needs the token."],
  ["POST", "/api/enquiries", "Send an enquiry to a business. Body: businessId, name, mobile, details, source. Answers with a reference and a WhatsApp link."],
  ["GET", "/api/v1/me/enquiries", "Enquiries sent from your mobile number. Needs the token."],
  ["PATCH", "/api/v1/me/enquiries/{id}", "Say whether the trip was booked. Body: {\"outcome\":\"booked\"} or \"not_booked\". Needs the token."],
  ["GET", "/api/v1/me/trips", "Your saved trips with their places. Needs the token."],
  ["POST", "/api/v1/me/trips", "Save a place. Body: {\"kind\":\"business\",\"refId\":12,\"name\":\"Chopta Dec\"} to start a trip, or {\"tripId\":3} instead of name to add to one. kind is business or destination. Needs the token."],
  ["PATCH", "/api/v1/me/trips/{id}", "Rename a trip. Body: {\"name\":\"...\"}. Needs the token."],
  ["DELETE", "/api/v1/me/trips/{id}", "Delete a trip. Needs the token."],
  ["DELETE", "/api/v1/me/trips/{id}/items/{itemId}", "Remove one place from a trip. Needs the token."],
  ["GET", "/api/v1/me/businesses", "Businesses you own or work for, with your role and permissions and the number of new enquiries. Needs the token."],
  ["PATCH", "/api/v1/me/businesses/{id}", "Owner only. Send just what changes: priceFrom, priceTo (whole rupees), pin (\"30.4833, 79.0833\", within 60 km of the destination), nameHi, descriptionHi, and attrs, an object of the category's detail fields. null or an empty value clears a field. Needs the token."],
  ["GET", "/api/v1/me/businesses/{id}/enquiries", "Leads for a business, newest first, for owners and staff allowed to see enquiries. Needs the token."],
  ["PATCH", "/api/v1/me/businesses/{id}/enquiries/{enquiryId}", "Update a lead. Any of status (new, contacted, interested, follow-up, booked, lost, closed), note (private) and followUpAt (ISO time, or null to clear). Needs the token."],
  ["PUT", "/api/v1/me/reviews/{id}/reply", "Reply to a review of your business. Body: {\"reply\":\"...\"}; an empty reply removes it. Review ids come from the reviews list. Needs the token."],
  ["GET", "/api/v1/me/businesses/{id}/media", "Photos (the first is the cover) and videos, with the limits of the business's plan. Uploaded videos show queued, ready or failed. Needs the token."],
  ["POST", "/api/v1/me/businesses/{id}/photos", "Upload photos. Multipart form: one or more image files named photos, and an optional alt. JPG, PNG or WebP, up to 10 MB each and at least 800 px on the long side. Needs the token."],
  ["POST", "/api/v1/me/businesses/{id}/photos/{photoId}/cover", "Make a photo the cover. Needs the token."],
  ["DELETE", "/api/v1/me/businesses/{id}/photos/{photoId}", "Delete a photo. Needs the token."],
  ["POST", "/api/v1/me/businesses/{id}/videos", "Add a video: JSON {\"url\":\"<YouTube or Instagram link>\",\"title\":\"...\"}, or a multipart MP4 or iPhone video named video (up to 100 MB) with an optional title. Uploads are converted in the background. Needs the token."],
  ["DELETE", "/api/v1/me/businesses/{id}/videos/{videoId}", "Delete a video. Needs the token."],
  ["GET", "/api/v1/me/businesses/{id}/units", "Rooms or vehicles the business rents out, with price (whole rupees per night or per day) and the dates closed from today on. Owner only; food businesses have none. Needs the token."],
  ["POST", "/api/v1/me/businesses/{id}/units", "Add one. Body: {\"name\":\"Deluxe double\",\"capacity\":2,\"quantity\":4,\"price\":1800}. Up to 30 per business. Needs the token."],
  ["DELETE", "/api/v1/me/businesses/{id}/units/{unitId}", "Remove it, along with its closed dates. Needs the token."],
  ["PUT", "/api/v1/me/businesses/{id}/units/{unitId}/dates", "Close or reopen nights. Body: {\"from\":\"2027-01-10\",\"to\":\"2027-01-12\",\"closed\":true}. to is optional and inclusive; dates run from today up to a year ahead. Needs the token."],
  ["GET", "/api/v1/me/businesses/{id}/staff", "People who can work on the business and what they may do. Owner only. Needs the token."],
  ["POST", "/api/v1/me/businesses/{id}/staff", "Add staff, or change their permissions. Body: {\"mobile\":\"9876543210\",\"permissions\":[\"enquiries\",\"photos\",\"reviews\"]}. They sign in with a code sent to that number. Needs the token."],
  ["DELETE", "/api/v1/me/businesses/{id}/staff/{userId}", "Remove a staff member. Needs the token."],
  ["GET", "/api/v1/me/notifications", "Your notification choices: WhatsApp and push alerts and offers, the weekly summary email and whether it is confirmed, and how many push devices are registered. Needs the token."],
  ["PATCH", "/api/v1/me/notifications", "Change any of them. Body: {\"preferences\":{\"whatsapp:alerts\":true,\"push:marketing\":false},\"email\":\"me@example.com\",\"weeklySummary\":true}. A new email gets a confirmation link first. Needs the token."],
  ["POST", "/api/v1/me/push", "Register this device for push. A phone app sends {\"platform\":\"android\" or \"ios\",\"token\":\"...\"}; a browser sends its web-push subscription. Needs the token."],
  ["DELETE", "/api/v1/me/push", "Stop push to a device, for example when the user signs out. Body: {\"token\":\"...\"}. Needs the token."],
  ["DELETE", "/api/v1/auth/session", "Sign out this device, or every device with ?all=1. Needs the token."],
];

export default function Developers() {
  return (
    <main className="shell max-w-3xl space-y-10 py-10">
      <div className="space-y-2"><p className="eyebrow">For developers</p><h1 className="text-pine-800 text-3xl font-extrabold tracking-[-0.035em] md:text-4xl">Public API</h1>
        <p className="text-gray-600">Read-only JSON for destinations, categories and approved listings, and a sign-in for apps. Base URL: <code className="font-mono text-sm">{SITE}</code></p></div>

      <section className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">Endpoints</h2>
        <ul className="divide-y divide-gray-200 rounded-[1.25rem] border border-gray-200/80 bg-white text-sm">
          {rows.map(([m, p, d]) => <li key={p + m} className="space-y-1 p-4"><p className="font-mono"><b className="mr-2 text-pine-700">{m}</b>{p}</p><p className="text-gray-600">{d}</p></li>)}
        </ul>
        <p className="hint">Anyone can call the public GET endpoints, including from a browser, and answers may be cached for a minute. Endpoints marked &ldquo;Needs the token&rdquo; are never cached and are meant for apps. Errors are {`{ "error": "message" }`} with a 4xx status.</p></section>

      <section className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">What a listing contains</h2>
        <Code>{`{
  "data": [{
    "slug": "himalayan-view-homestay-chopta",
    "name": "Himalayan View Homestay", "nameHi": "हिमालयन व्यू होमस्टे",
    "description": "…", "descriptionHi": null,
    "category": { "slug": "homestays", "name": "Homestays", "nameHi": "होमस्टे", "group": "Stay" },
    "destination": { "slug": "chopta", "name": "Chopta", "nameHi": "चोपता" },
    "locality": null,
    "address": "Chopta",
    "location": { "lat": 30.4901, "lng": 79.0911 },
    "price": { "from": 1200, "to": 2500, "currency": "INR", "unit": "per night" },
    "details": { "amenities": ["Wi-Fi"], "checkIn": "12:00" },
    "rating": { "average": 4.6, "count": 12 },
    "verified": true, "recommended": false,
    "photos": [{ "url": "…", "thumbnail": "…", "alt": "…" }],
    "videos": [{ "title": "…", "kind": "youtube", "url": "…" }],
    "url": "${SITE}/business/himalayan-view-homestay-chopta"
  }],
  "page": 1, "limit": 20, "total": 1
}`}</Code>
        <p className="text-sm text-gray-600">Phone numbers and owner names are not included. Travellers contact a business through its enquiry form. Fields can be null when the owner has not filled them in.</p></section>

      <section className="space-y-3"><h2 className="text-xl font-semibold tracking-tight">Signing in from an app</h2>
        <p className="text-sm text-gray-600">Same one-time code as the website, with the same limits. The token lasts 30 days. Send it on every request that needs sign-in.</p>
        <Code>{`curl -X POST ${SITE}/api/v1/auth/code -H "Content-Type: application/json" -d '{"mobile":"9876543210"}'
curl -X POST ${SITE}/api/v1/auth/verify -H "Content-Type: application/json" -d '{"mobile":"9876543210","code":"123456"}'
# → { "token": "…", "expiresAt": "…", "user": { … } }
curl ${SITE}/api/v1/me -H "Authorization: Bearer <token>"`}</Code>
        <p className="text-sm text-gray-600">Admin accounts sign in on the website only.</p></section>
    </main>
  );
}
