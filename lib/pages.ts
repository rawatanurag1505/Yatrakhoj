// ADM-07 / NFR-COMP-02: static pages and homepage copy. Content is stored as JSON overrides in the
// Setting table, one row per page and language (`page.<slug>.<lang>`), with the built-in copy below
// as the fallback. Layout pages (home, about, contact, for-business) use structured fields so their
// existing layouts, forms and live tables stay intact; policy pages use rich text in the blog format.
import type { Lang } from "./i18n";
import { tr } from "./i18n";
import { GUIDES } from "./help";
import { db } from "./db";
import { GRACE_DAYS, GST_RATE } from "./payments";
import { REFERRAL_PCT } from "./referrals";
import { RICH_DEFAULTS, type RichPageSlug, type RichText } from "./page-text";

export const PAGE_SLUGS = ["home", "about", "contact", "for-business", "help", "review-guidelines", "privacy", "terms", "refund-policy", "sponsored-content-policy"] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];
export type StructuredSlug = Exclude<PageSlug, RichPageSlug>;
export const RICH_SLUGS: RichPageSlug[] = ["review-guidelines", "privacy", "terms", "refund-policy", "sponsored-content-policy"];

export type FieldType = "text" | "textarea" | "link" | "email" | "lines" | "items" | "faqs";
export type Field = {
  key: string; label: string; type: FieldType; max: number; maxB?: number; required?: boolean; maxItems?: number; hint?: string; itemLabels?: [string, string];
};
export type FieldSection = { title: string; fields: Field[] };
export type Pair = { a: string; b: string };
export type Faq = { q: string; a: string };
export type PageContent = Record<string, string | string[] | Pair[] | Faq[]>;
export type ContentValue = PageContent[string];
export type AnyContent = PageContent | RichText;

export type PageDef = {
  slug: PageSlug;
  label: string;
  path: string;
  group: "Homepage" | "Informational" | "Legal";
  kind: "structured" | "rich";
  seoTitle: string;
  metaDescription: string;
  sections?: FieldSection[];
  rich?: RichText;
};

const f = (key: string, label: string, type: FieldType, max: number, extra: Partial<Field> = {}): Field => ({ key, label, type, max, ...extra });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ---- Field schemas and built-in copy ----------------------------------------------------------

const HOME_SECTIONS: FieldSection[] = [
  { title: "Hero", fields: [
    f("heroEyebrow", "Eyebrow above the title", "text", 120, { required: true }),
    f("heroTitle", "Hero title", "text", 160, { required: true }),
    f("heroLede", "Hero paragraph", "textarea", 600, { required: true }),
  ] },
  { title: "Section headings and links", fields: [
    f("catsEyebrow", "Categories eyebrow", "text", 80),
    f("catsHeading", "Categories heading", "text", 160, { required: true }),
    f("destsEyebrow", "Destinations eyebrow", "text", 80),
    f("destsHeading", "Destinations heading", "text", 160, { required: true }),
    f("destsIntro", "Destinations intro", "textarea", 400),
    f("topEyebrow", "Top-rated eyebrow", "text", 80),
    f("topHeading", "Top-rated heading", "text", 160, { required: true }),
    f("topLinkLabel", "Top-rated link label", "text", 80),
    f("topLinkHref", "Top-rated link address", "link", 300, { hint: "For example /search or https://…" }),
    f("blogEyebrow", "Blog eyebrow", "text", 80),
    f("blogHeading", "Blog heading", "text", 160),
    f("blogLinkLabel", "Blog link label", "text", 80),
    f("blogLinkHref", "Blog link address", "link", 300),
  ] },
  { title: "Trust strip", fields: [
    f("trustEyebrow", "Trust eyebrow", "text", 80),
    f("trustHeading", "Trust heading", "text", 160),
    f("trustItems", "Trust cards", "items", 120, { maxB: 400, maxItems: 8, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Business owner section", fields: [
    f("ownerKicker", "Kicker", "text", 120),
    f("ownerHeading", "Heading", "text", 200, { required: true }),
    f("ownerPrimaryLabel", "Primary button label", "text", 80),
    f("ownerPrimaryHref", "Primary button address", "link", 300),
    f("ownerSecondaryLabel", "Secondary button label", "text", 80),
    f("ownerSecondaryHref", "Secondary button address", "link", 300),
    f("ownerPromises", "Promises (one per line)", "lines", 300, { maxItems: 6 }),
  ] },
];

const HOME_DEFAULTS = (): PageContent => ({
  heroEyebrow: "Kedarnath, Tungnath, Madhmaheswar",
  heroTitle: "Your yatra, sorted with the people who live there.",
  heroLede: "Homestays, taxis, trek operators and guides across the Garhwal circuit. Compare them, read real reviews, then message the owner on WhatsApp directly.",
  catsEyebrow: "Start exploring",
  catsHeading: "What are you looking for?",
  destsEyebrow: "Destinations",
  destsHeading: "Where are you headed?",
  destsIntro: "Each guide lists what's open there, from the last motorable road to the temple.",
  topEyebrow: "Well rated",
  topHeading: "Travellers keep coming back to these",
  topLinkLabel: "See every listing",
  topLinkHref: "/search",
  blogEyebrow: "From the blog",
  blogHeading: "Himalayan travel guides",
  blogLinkLabel: "View all articles",
  blogLinkHref: "/blog",
  trustEyebrow: "Travel with confidence",
  trustHeading: "Local knowledge. Better journeys.",
  trustItems: [
    { a: "Checked listings", b: "Our team approves every business before it goes live." },
    { a: "Connect directly", b: "Message the owner on WhatsApp or call, with no booking maze." },
    { a: "Traveller reviews", b: "Real ratings from people who enquired or stayed." },
    { a: "Made for Garhwal", b: "Stays, taxis, treks and food around the yatra circuit." },
  ],
  ownerKicker: "For homestays, taxis and guides",
  ownerHeading: "Get enquiries straight to your WhatsApp.",
  ownerPrimaryLabel: "List your business",
  ownerPrimaryHref: "/register",
  ownerSecondaryLabel: "Plans & pricing",
  ownerSecondaryHref: "/for-business#pricing",
  ownerPromises: [
    "List your business free. Add photos, prices and what you offer.",
    "We check every listing before it goes live, so travellers trust it.",
    "Travellers message you directly. No commission, no middleman.",
  ],
});

const ABOUT_SECTIONS: FieldSection[] = [
  { title: "Hero", fields: [
    f("heroEyebrow", "Eyebrow", "text", 80),
    f("heroTitle", "Title (first part)", "text", 160, { required: true }),
    f("heroAccent", "Title (highlighted part)", "text", 120, { required: true }),
    f("heroLede", "Intro paragraph", "textarea", 600),
    f("primaryLabel", "Primary button label", "text", 80),
    f("primaryHref", "Primary button address", "link", 300),
    f("secondaryLabel", "Secondary button label", "text", 80),
    f("secondaryHref", "Secondary button address", "link", 300),
    f("heroChecks", "Checklist (one per line)", "lines", 120, { maxItems: 8 }),
    f("heroCardTitle", "Picture card title", "text", 120),
    f("heroCardSub", "Picture card subtitle", "text", 160),
  ] },
  { title: "Trust strip", fields: [
    f("trustItems", "Trust cards", "items", 120, { maxB: 300, maxItems: 8, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Our story", fields: [
    f("storyEyebrow", "Eyebrow", "text", 80),
    f("storyHeading", "Heading", "text", 200),
    f("storyBody", "Story paragraphs (separate with a blank line)", "textarea", 4000),
    f("storyQuote", "Quote (highlighted text)", "text", 200),
    f("storyQuoteSub", "Quote (rest of the sentence)", "text", 300),
    f("storyCaptionTitle", "Picture caption title", "text", 120),
    f("storyCaptionText", "Picture caption text", "text", 120),
  ] },
  { title: "Purpose", fields: [
    f("purposeEyebrow", "Eyebrow", "text", 80),
    f("purposeHeading", "Heading", "text", 160),
    f("purposeIntro", "Intro", "textarea", 600),
    f("missionTitle", "Mission title", "text", 80),
    f("missionText", "Mission text", "textarea", 800),
    f("visionTitle", "Vision title", "text", 80),
    f("visionText", "Vision text", "textarea", 800),
  ] },
  { title: "Values", fields: [
    f("valuesEyebrow", "Eyebrow", "text", 80),
    f("valuesHeading", "Heading", "text", 160),
    f("valuesItems", "Values", "items", 120, { maxB: 500, maxItems: 8, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Services", fields: [
    f("servicesEyebrow", "Eyebrow", "text", 80),
    f("servicesHeading", "Heading", "text", 160),
    f("servicesIntro", "Intro", "textarea", 400),
  ] },
  { title: "How it works", fields: [
    f("stepsEyebrow", "Eyebrow", "text", 80),
    f("stepsHeading", "Heading", "text", 160),
    f("stepsIntro", "Intro", "textarea", 400),
    f("stepsItems", "Steps", "items", 120, { maxB: 500, maxItems: 6, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Business call to action", fields: [
    f("ctaHeading", "Heading", "text", 160),
    f("ctaText", "Text", "textarea", 500),
    f("ctaButton", "Button label", "text", 80),
    f("ctaHref", "Button address", "link", 300),
  ] },
  { title: "Frequently asked questions", fields: [
    f("faqEyebrow", "Eyebrow", "text", 80),
    f("faqHeading", "Heading", "text", 160),
    f("faqs", "Questions and answers", "faqs", 200, { maxB: 1500, maxItems: 12 }),
  ] },
];

const ABOUT_DEFAULTS = (): PageContent => ({
  heroEyebrow: "About YatraKhoj",
  heroTitle: "Every journey deserves the",
  heroAccent: "right discovery.",
  heroLede: "YatraKhoj is a travel discovery platform built to bring travellers closer to the local people, places and services that make every journey memorable.",
  primaryLabel: "Discover what we do",
  primaryHref: "#services",
  secondaryLabel: "For travel businesses",
  secondaryHref: "/register",
  heroChecks: ["Discover local services", "Connect with providers", "Travel with clarity"],
  heroCardTitle: "हर यात्रा की सही खोज",
  heroCardSub: "Discover the Himalayas. Connect locally.",
  trustItems: [
    { a: "Explore with ease", b: "Find services for your trip" },
    { a: "Connect locally", b: "Discover local businesses" },
    { a: "Make informed choices", b: "Compare your options" },
    { a: "Travel meaningfully", b: "Discover local experiences" },
  ],
  storyEyebrow: "Our story",
  storyHeading: "Travel is better when you discover the people behind the place.",
  storyBody: "Every destination has a story. It lives in the homestay hosted by a local family, the driver who knows the mountain roads, the guide who shares a hidden trail, and the restaurant serving regional flavours.\n\nYatraKhoj is designed to help travellers discover these local services in one place. We bring together travel-related businesses and people planning their next journey, making it easier to explore options and enquire directly with the people who run them.\n\nInspired by the spirit of the Himalayas (warm hospitality, rich culture and memorable journeys), our ambition is to make local travel discovery easier across destinations.",
  storyQuote: "“हर यात्रा की सही खोज”",
  storyQuoteSub: " — helping every traveller find a better way to discover, connect and explore.",
  storyCaptionTitle: "Local at heart.",
  storyCaptionText: "Curious by nature.",
  purposeEyebrow: "Our purpose",
  purposeHeading: "What guides our journey",
  purposeIntro: "We want travel discovery to feel more connected, transparent and welcoming, for travellers and local businesses alike.",
  missionTitle: "Our mission",
  missionText: "To make it easier for travellers to discover local travel services and connect with service providers, while helping local businesses become more visible to people planning a trip.",
  visionTitle: "Our vision",
  visionText: "To build a trusted travel discovery network where local hospitality, authentic experiences and responsible tourism can thrive, one destination and one connection at a time.",
  valuesEyebrow: "What matters to us",
  valuesHeading: "Our values, at every step",
  valuesItems: [
    { a: "Local connections", b: "Help travellers discover the people and businesses that bring a destination to life." },
    { a: "Clarity & transparency", b: "Encourage clear service information, open communication and informed choices." },
    { a: "Respect for place", b: "Celebrate local culture, landscapes, communities and thoughtful travel." },
    { a: "Useful discovery", b: "Make it easier to explore relevant services, compare options and contact providers." },
  ],
  servicesEyebrow: "Explore with YatraKhoj",
  servicesHeading: "One platform. Many ways to travel.",
  servicesIntro: "Discover the services that can help bring your trip together.",
  stepsEyebrow: "How it works",
  stepsHeading: "From discovery to connection",
  stepsIntro: "A simple journey for travellers and local service providers.",
  stepsItems: [
    { a: "Explore services", b: "Browse travel categories and discover businesses, stays, rides, tours and experiences for your destination." },
    { a: "Compare & enquire", b: "Review the available information, clarify your requirements and contact providers to ask about services and pricing." },
    { a: "Plan with confidence", b: "Confirm details directly with the provider, including availability, inclusions, payment and cancellation terms." },
  ],
  ctaHeading: "Are you a local travel business?",
  ctaText: "Help more travellers discover your services. List your hotel, homestay, taxi, tour or restaurant and get enquiries straight to your phone.",
  ctaButton: "Become a partner",
  ctaHref: "/register",
  faqEyebrow: "Good to know",
  faqHeading: "Frequently asked questions",
  faqs: [
    { q: "What is YatraKhoj?", a: "A travel discovery directory that helps travellers find local travel businesses and contact them directly." },
    { q: "Which services can travellers discover?", a: "Hotels, homestays, taxis, tour operators, trekking services, guides, restaurants and other local travel experiences." },
    { q: "How can a traveller confirm a booking?", a: "Contact the provider to confirm availability, final pricing, payment methods, inclusions and cancellation terms." },
    { q: "Can a local business join YatraKhoj?", a: "Yes. Use “List your business” to create a listing, or contact the team to learn about listing options." },
  ],
});

const CONTACT_SECTIONS: FieldSection[] = [
  { title: "Hero", fields: [
    f("heroEyebrow", "Eyebrow", "text", 80),
    f("heroTitle", "Title", "text", 160, { required: true }),
    f("heroLede", "Intro paragraph", "textarea", 600),
    f("primaryLabel", "Primary button label", "text", 80),
    f("primaryHref", "Primary button address", "link", 300),
    f("secondaryLabel", "Secondary button label", "text", 80),
    f("secondaryHref", "Secondary button address", "link", 300),
  ] },
  { title: "Contact cards", fields: [
    f("generalTitle", "General card title", "text", 80),
    f("generalText", "General card text", "text", 200),
    f("generalEmail", "General email (leave empty to hide)", "email", 120),
    f("partnerTitle", "Partnership card title", "text", 80),
    f("partnerText", "Partnership card text", "text", 200),
    f("partnerEmail", "Partnership email (leave empty to hide)", "email", 120),
    f("hoursTitle", "Hours card title", "text", 80),
    f("hoursText", "Hours card text", "text", 200),
  ] },
  { title: "Message form section", fields: [
    f("formEyebrow", "Eyebrow", "text", 80),
    f("formHeading", "Heading", "text", 160),
    f("formLede", "Intro", "textarea", 400),
  ] },
  { title: "Side panel", fields: [
    f("asideTitle", "Panel title", "text", 80),
    f("asideText", "Panel text", "text", 200),
    f("generalChannelTitle", "General channel title", "text", 80),
    f("generalChannelText", "General channel text", "text", 200),
    f("partnerChannelTitle", "Partnership channel title", "text", 80),
    f("partnerChannelText", "Partnership channel text", "text", 200),
    f("rootsTitle", "Roots title", "text", 80),
    f("rootsText", "Roots text", "textarea", 300),
    f("asideHoursTitle", "Hours title in panel", "text", 80),
    f("mapTitle", "Picture card title", "text", 80),
    f("mapText", "Picture card text", "text", 120),
  ] },
  { title: "Help section", fields: [
    f("helpEyebrow", "Eyebrow", "text", 80),
    f("helpHeading", "Heading", "text", 160),
    f("helpItems", "Help cards", "items", 120, { maxB: 400, maxItems: 6, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Frequently asked questions", fields: [
    f("faqEyebrow", "Eyebrow", "text", 80),
    f("faqHeading", "Heading", "text", 160),
    f("faqs", "Questions and answers", "faqs", 200, { maxB: 1500, maxItems: 12 }),
  ] },
];

const CONTACT_DEFAULTS = (): PageContent => ({
  heroEyebrow: "We’re here to help",
  heroTitle: "Let’s make your next journey easier.",
  heroLede: "Have a question about YatraKhoj, need help with a listing, or want to bring your business on board? Send us a message and tell us how we can help.",
  primaryLabel: "Contact our team",
  primaryHref: "#contact",
  secondaryLabel: "List your business",
  secondaryHref: "/register",
  generalTitle: "Email enquiries",
  generalText: "General questions and traveller support",
  generalEmail: "",
  partnerTitle: "Business partnerships",
  partnerText: "Listings, collaborations and operators",
  partnerEmail: "",
  hoursTitle: "Response hours",
  hoursText: "Monday–Saturday · 9:30 AM–6:30 PM IST",
  formEyebrow: "Send us a message",
  formHeading: "How can we help you?",
  formLede: "Choose the reason for your enquiry and share a few details so we can direct it to the right team.",
  asideTitle: "Contact information",
  asideText: "Choose the best channel for your enquiry.",
  generalChannelTitle: "General enquiries",
  generalChannelText: "General questions and traveller assistance",
  partnerChannelTitle: "Business & listings",
  partnerChannelText: "Hotels, cabs, tours and local services",
  rootsTitle: "Our roots",
  rootsText: "Inspired by Uttarakhand, India. Connecting travellers with local services.",
  asideHoursTitle: "Business hours",
  mapTitle: "Rooted in Uttarakhand",
  mapText: "Travel discovery, wherever you go",
  helpEyebrow: "A helpful connection",
  helpHeading: "Contact the right team",
  helpItems: [
    { a: "Planning a trip?", b: "Ask for help finding the right type of local travel service." },
    { a: "Own a travel business?", b: "Tell us about listing your hotel, homestay, taxi, tour service or restaurant." },
    { a: "Have feedback?", b: "Share a suggestion, report an issue or tell us how we can improve." },
  ],
  faqEyebrow: "Good to know",
  faqHeading: "Frequently asked questions",
  faqs: [
    { q: "How can I list my travel business?", a: "Choose a listing or partnership topic in the form and tell us about your service and destination, or list it yourself from the “List your business” button." },
    { q: "Can YatraKhoj help with a booking?", a: "YatraKhoj helps travellers discover local providers. Confirm availability, pricing, payment and booking terms directly with the provider." },
    { q: "What should I include in my message?", a: "Your destination or business, the kind of help you need and any useful reference details." },
  ],
});

const FOR_BUSINESS_SECTIONS: FieldSection[] = [
  { title: "Hero", fields: [
    f("heroBadge", "Badge", "text", 120),
    f("heroTitle", "Title", "text", 200, { required: true }),
    f("heroLede", "Intro paragraph", "textarea", 600),
    f("primaryLabel", "Primary button label", "text", 80),
    f("primaryHref", "Primary button address", "link", 300),
    f("secondaryLabel", "Secondary button label", "text", 80),
    f("secondaryHref", "Secondary button address", "link", 300),
  ] },
  { title: "How it works", fields: [
    f("stepsEyebrow", "Eyebrow", "text", 80),
    f("stepsHeading", "Heading", "text", 160),
    f("stepsItems", "Steps", "items", 120, { maxB: 500, maxItems: 6, itemLabels: ["Title", "Text"] }),
  ] },
  { title: "Plans and pricing", fields: [
    f("pricingEyebrow", "Eyebrow", "text", 80),
    f("pricingHeading", "Heading", "text", 160),
    f("pricingIntro", "Intro paragraph", "textarea", 500),
    f("pricingNote", "Note under the plans", "textarea", 500),
  ] },
  { title: "Frequently asked questions", fields: [
    f("faqEyebrow", "Eyebrow", "text", 80),
    f("faqHeading", "Heading", "text", 160),
    f("faqs", "Questions and answers", "faqs", 200, { maxB: 1500, maxItems: 20 }),
  ] },
  { title: "Closing call to action", fields: [
    f("ctaHeading", "Heading", "text", 160),
    f("ctaText", "Text", "textarea", 400),
    f("ctaButton", "Button label", "text", 80),
    f("ctaHref", "Button address", "link", 300),
  ] },
];

const FOR_BUSINESS_DEFAULTS = (): PageContent => ({
  heroBadge: "For homestays, taxis, treks and guides",
  heroTitle: "Get enquiries straight to your WhatsApp.",
  heroLede: "List your business free on YatraKhoj. Travellers planning the Garhwal yatra find you, compare you and message you directly.",
  primaryLabel: "List your business free",
  primaryHref: "/register",
  secondaryLabel: "See plans",
  secondaryHref: "#pricing",
  stepsEyebrow: "How it works",
  stepsHeading: "From listing to first enquiry",
  stepsItems: [
    { a: "List it free", b: "Add your photos, prices and what you offer. It takes about two minutes." },
    { a: "We check it", b: "Our team approves every listing, usually within a day, so travellers can trust it." },
    { a: "Enquiries on WhatsApp", b: "Travellers message you directly. No commission, no middleman." },
  ],
  pricingEyebrow: "Plans and pricing",
  pricingHeading: "Start free. Upgrade when it pays.",
  pricingIntro: `Prices are per business, before ${GST_RATE}% GST. Every plan, including Free, gets enquiries on WhatsApp.`,
  pricingNote: "Each plan includes everything in the plans before it. You buy a plan from your dashboard once your listing is approved.",
  faqEyebrow: "Good to know",
  faqHeading: "Frequently asked questions",
  faqs: [
    { q: "Is listing really free?", a: "Yes. The Free plan has no time limit and no commission on what travellers book with you." },
    { q: "Why pay for a plan?", a: "Paid plans let you show more photos, videos and FAQs, unlock campaigns and analytics, and add a Premium badge. Your listing works without them, and paid plans do not change organic ranking." },
    { q: "Is GST included?", a: `Prices are before GST. ${GST_RATE}% GST is added at checkout and shown on your invoice.` },
    { q: "What happens when a plan ends?", a: `Everything stays on for ${GRACE_DAYS} extra days. After that the listing moves to Free and the Free plan limits apply.` },
    { q: "Can I upgrade later?", a: "Yes. When you move to a higher plan you pay only the price difference for the months left in your current term." },
    { q: "Can I renew automatically?", a: "Yes, once you have a paid plan you can turn on auto-renewal from the billing page and switch it off any time." },
    { q: "Do you offer discounts?", a: `Coupons from our team apply at checkout, and a business that refers another gets ${REFERRAL_PCT}% off a renewal when the new business buys its first plan.` },
  ],
  ctaHeading: "Ready to be found?",
  ctaText: "It is free to list, and you can add a plan any time.",
  ctaButton: "List your business",
  ctaHref: "/register",
});

// DASH-12: the owner guides. lib/help.ts is the built-in copy; an admin edits, adds, removes and reorders them here.
const HELP_SECTIONS: FieldSection[] = [
  { title: "Top of the page", fields: [
    f("heading", "Heading", "text", 120, { required: true }),
    f("intro", "Intro", "textarea", 300),
  ] },
  { title: "Guides", fields: [
    f("guides", "Guides", "items", 100, { maxB: 3000, maxItems: 20, required: true, itemLabels: ["Guide title", "Steps"], hint: "One step per line. Keep button names in “quotes” exactly as they appear on the dashboard. English and Hindi are edited separately." }),
  ] },
];
const HELP_DEFAULTS = (lang: Lang): PageContent => {
  const i = lang === "hi" ? 1 : 0;
  return {
    heading: ["Guides for business owners", "व्यवसाय मालिकों के लिए गाइड"][i],
    intro: ["Each task in a few short steps. Tap “हिन्दी” at the top to read these in Hindi.", "हर काम कुछ आसान कदमों में। ऊपर “English” दबाकर अंग्रेज़ी में पढ़ें।"][i],
    guides: GUIDES.map((g) => ({ a: g.title[i], b: g.steps.map((s) => s[i]).join("\n") })),
  };
};

// The guides as the page shows them. A built-in guide keeps its anchor (/help#photos) wherever it is moved to.
export const helpGuides = (content: PageContent) => pairList(content, "guides").map((p, i) => ({
  id: GUIDES.find((g) => g.title.includes(p.a))?.id ?? `guide-${i + 1}`,
  title: p.a,
  steps: p.b.split("\n").map((s) => s.trim()).filter(Boolean),
}));

const STRUCTURED_SLUGS: StructuredSlug[] = ["home", "about", "contact", "for-business", "help"];
const SECTIONS: Record<StructuredSlug, FieldSection[]> = {
  home: HOME_SECTIONS, about: ABOUT_SECTIONS, contact: CONTACT_SECTIONS, "for-business": FOR_BUSINESS_SECTIONS, help: HELP_SECTIONS,
};
const BASE: Record<StructuredSlug, (lang: Lang) => PageContent> = {
  home: HOME_DEFAULTS, about: ABOUT_DEFAULTS, contact: CONTACT_DEFAULTS, "for-business": FOR_BUSINESS_DEFAULTS, help: HELP_DEFAULTS,
};

// SEO-02/SEO-08: default title and description for each page; an admin can override both per language.
const SEO_DEFAULTS: Record<PageSlug, { en: [string, string]; hi?: [string, string] }> = {
  home: {
    en: ["", "Find trusted local stays, taxis, treks and guides in the Himalayas"],
    hi: ["", "हिमालय में भरोसेमंद स्थानीय होमस्टे, टैक्सी, ट्रेक और गाइड खोजें"],
  },
  about: { en: ["About YatraKhoj", "YatraKhoj helps travellers find local stays, taxis, treks and guides in the Himalayas, and helps local businesses be found."] },
  contact: { en: ["Contact us", "Questions about YatraKhoj, a listing or a partnership: send us a message."] },
  "for-business": { en: ["List your business and plans", "List your homestay, taxi, trek or guide service on YatraKhoj for free. Plans from free to Premium for more photos, videos, campaigns and analytics."] },
  help: {
    en: ["Help for business owners", "Short guides to listing your business on YatraKhoj: photos, enquiries, reviews, verification, plans and promotion."],
    hi: ["व्यवसाय मालिकों के लिए गाइड", "YatraKhoj पर अपना व्यवसाय जोड़ने की आसान गाइड: फ़ोटो, पूछताछ, रिव्यू, सत्यापन, प्लान और प्रचार।"],
  },
  "review-guidelines": { en: ["Review guidelines", "The rules for reviews on YatraKhoj: write about your own visit, be fair and specific, keep it safe, and no paid or fake reviews."] },
  privacy: { en: ["Privacy policy", "How YatraKhoj collects, uses, shares and protects your information, and the choices you have."] },
  terms: { en: ["Terms of use", "The terms for using YatraKhoj's travel discovery directory, listings, reviews and paid business plans."] },
  "refund-policy": { en: ["Refund policy", "How refunds work for YatraKhoj business plans and payments."] },
  "sponsored-content-policy": { en: ["Sponsored content policy", "How sponsored placements are labelled and kept separate from organic ranking and editorial content on YatraKhoj."] },
};

const PAGE_META: Record<PageSlug, { label: string; path: string; group: PageDef["group"] }> = {
  home: { label: "Homepage", path: "/", group: "Homepage" },
  about: { label: "About page", path: "/about", group: "Informational" },
  contact: { label: "Contact page", path: "/contact", group: "Informational" },
  "for-business": { label: "For business & pricing", path: "/for-business", group: "Informational" },
  help: { label: "Help for owners", path: "/help", group: "Informational" },
  "review-guidelines": { label: "Review guidelines", path: "/review-guidelines", group: "Legal" },
  privacy: { label: "Privacy policy", path: "/privacy", group: "Legal" },
  terms: { label: "Terms of use", path: "/terms", group: "Legal" },
  "refund-policy": { label: "Refund policy", path: "/refund-policy", group: "Legal" },
  "sponsored-content-policy": { label: "Sponsored content policy", path: "/sponsored-content-policy", group: "Legal" },
};

export const PAGE_DEFS = Object.fromEntries(PAGE_SLUGS.map((slug) => {
  const meta = PAGE_META[slug], rich = RICH_DEFAULTS[slug as RichPageSlug];
  const def: PageDef = {
    slug, label: meta.label, path: meta.path, group: meta.group,
    kind: rich ? "rich" : "structured",
    seoTitle: SEO_DEFAULTS[slug].en[0], metaDescription: SEO_DEFAULTS[slug].en[1],
    ...(rich ? { rich } : { sections: SECTIONS[slug as StructuredSlug] }),
  };
  return [slug, def];
})) as Record<PageSlug, PageDef>;

export const isPageSlug = (s: string): s is PageSlug => (PAGE_SLUGS as readonly string[]).includes(s);

// ---- Defaults, merging and validation ---------------------------------------------------------

export const pageKey = (slug: PageSlug, lang: Lang) => `page.${slug}.${lang}`;

export const safePageHref = (u: string) => {
  const s = u.trim();
  if (/^#./.test(s) || /^\/(?!\/)/.test(s)) return s;
  if (/^https?:\/\//i.test(s)) {
    try { return new URL(s).hostname ? s : null; } catch { return null; }
  }
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(s)) return s;
  if (/^tel:\+?[0-9 ()-]{6,}$/i.test(s)) return s;
  return null;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();
const defaultSeo = (slug: PageSlug, lang: Lang): [string, string] => SEO_DEFAULTS[slug][lang] ?? SEO_DEFAULTS[slug].en;

function localizeHome(content: PageContent): PageContent {
  const loc = (v: unknown, key = ""): unknown => {
    if (typeof v === "string") return key.endsWith("Href") ? v : tr("hi", v);
    if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? tr("hi", x) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, val]) => [k, typeof val === "string" ? tr("hi", val) : val])) : x));
    return v;
  };
  return Object.fromEntries(Object.entries(content).map(([k, v]) => [k, loc(v, k)])) as PageContent;
}

export function defaults(slug: PageSlug, lang: Lang): { seoTitle: string; metaDescription: string; content: AnyContent } {
  const [seoTitle, metaDescription] = defaultSeo(slug, lang);
  if (RICH_DEFAULTS[slug as RichPageSlug]) return { seoTitle, metaDescription, content: { ...RICH_DEFAULTS[slug as RichPageSlug] } };
  const s = slug as StructuredSlug;
  let content = clone(BASE[s](lang));
  if (s === "contact") {
    content.generalEmail = process.env.CONTACT_EMAIL ?? "";
    content.partnerEmail = process.env.PARTNER_EMAIL ?? "";
  }
  if (s === "home" && lang === "hi") content = localizeHome(content);
  return { seoTitle, metaDescription, content };
}

function mergeField(field: Field, raw: unknown, fallback: ContentValue): ContentValue {
  if (raw === undefined) return fallback;
  if (field.type === "lines") {
    if (!Array.isArray(raw)) return fallback;
    const items = raw.flatMap((x) => (typeof x === "string" && norm(x) ? [norm(x)] : [])).filter((x) => x.length <= field.max);
    if ((field.required || raw.length) && !items.length) return fallback;
    const max = field.maxItems ?? 12;
    return items.length > max ? fallback : items;
  }
  if (field.type === "items" || field.type === "faqs") {
    if (!Array.isArray(raw)) return fallback;
    const faq = field.type === "faqs", k1 = faq ? "q" : "a", k2 = faq ? "a" : "b";
    const maxA = field.max, maxB = field.maxB ?? field.max, max = field.maxItems ?? (faq ? 20 : 8);
    const out: Record<string, string>[] = [];
    for (const row of raw) {
      if (!isObj(row) || typeof row[k1] !== "string" || typeof row[k2] !== "string") continue;
      const a = norm(row[k1] as string), b = norm(row[k2] as string);
      if (!a || !b || a.length > maxA || b.length > maxB) continue;
      out.push(faq ? { q: a, a: b } : { a, b });
    }
    if ((field.required || raw.length) && !out.length) return fallback;
    return out.length > max ? fallback : (out as ContentValue);
  }
  if (typeof raw !== "string") return fallback;
  const s = norm(raw);
  if (field.required && !s) return fallback;
  if (s.length > field.max) return fallback;
  if (!s) return "";
  if (field.type === "link") return safePageHref(s) ?? fallback;
  if (field.type === "email") return EMAIL.test(s) ? s : fallback;
  return s;
}

export function mergeContent(slug: PageSlug, base: AnyContent, override: unknown): AnyContent {
  if (RICH_DEFAULTS[slug as RichPageSlug]) {
    const b = base as RichText;
    if (!isObj(override)) return { ...b };
    const pick = (k: keyof RichText, max: number, required: boolean) => {
      const v = override[k];
      if (typeof v !== "string") return b[k];
      const s = norm(v);
      if (required && !s) return b[k];
      return s.length > max ? b[k] : s;
    };
    return { title: pick("title", 120, true), intro: pick("intro", 600, false), body: pick("body", 50000, true) };
  }
  const b = base as PageContent, src = isObj(override) ? override : {}, out: PageContent = {};
  for (const sec of SECTIONS[slug as StructuredSlug]) for (const field of sec.fields) {
    out[field.key] = mergeField(field, src[field.key], b[field.key]);
  }
  return out;
}

export type PageInput = { published: boolean; seoTitle: string; metaDescription: string; content: unknown };
export type ValidPage = { published: boolean; seoTitle: string; metaDescription: string; content: AnyContent };

function validateField(field: Field, raw: unknown): { value?: ContentValue; error?: string } {
  if (field.type === "lines") {
    if (!Array.isArray(raw) || raw.some((x) => typeof x !== "string")) return { error: `${field.label}: expected a list.` };
    const items = (raw as string[]).map(norm).filter(Boolean), max = field.maxItems ?? 12;
    if (field.required && !items.length) return { error: `${field.label} needs at least one entry.` };
    if (items.length > max) return { error: `${field.label} can have at most ${max} entries.` };
    if (items.some((x) => x.length > field.max)) return { error: `${field.label}: each entry must be ${field.max} characters or fewer.` };
    return { value: items };
  }
  if (field.type === "items" || field.type === "faqs") {
    if (!Array.isArray(raw)) return { error: `${field.label}: expected a list.` };
    const faq = field.type === "faqs", k1 = faq ? "q" : "a", k2 = faq ? "a" : "b";
    const maxA = field.max, maxB = field.maxB ?? field.max, max = field.maxItems ?? (faq ? 20 : 8);
    const out: Record<string, string>[] = [];
    for (const row of raw) {
      if (!isObj(row)) return { error: `${field.label}: each row must be an object.` };
      const a = typeof row[k1] === "string" ? norm(row[k1] as string) : "", b = typeof row[k2] === "string" ? norm(row[k2] as string) : "";
      if (!a && !b) continue;
      if (!a || !b) return { error: `${field.label}: every row needs both fields.` };
      if (a.length > maxA || b.length > maxB) return { error: `${field.label}: each field must be ${maxA}${maxB !== maxA ? ` (first) / ${maxB} (second)` : ""} characters or fewer.` };
      out.push(faq ? { q: a, a: b } : { a, b });
    }
    if (field.required && !out.length) return { error: `${field.label} needs at least one entry.` };
    if (out.length > max) return { error: `${field.label} can have at most ${max} entries.` };
    return { value: out as ContentValue };
  }
  if (typeof raw !== "string") return { error: `${field.label} must be text.` };
  const s = norm(raw);
  if (field.required && !s) return { error: `${field.label} is required.` };
  if (s.length > field.max) return { error: `${field.label} must be ${field.max} characters or fewer.` };
  if (!s) return { value: "" };
  if (field.type === "link") { const href = safePageHref(s); return href ? { value: href } : { error: `${field.label} must start with /, #, http(s)://, mailto: or tel:.` }; }
  if (field.type === "email") return EMAIL.test(s) ? { value: s } : { error: `${field.label} must be a valid email address.` };
  return { value: s };
}

export function validatePageInput(slug: PageSlug, input: PageInput): { ok: true; value: ValidPage } | { ok: false; errors: string[] } {
  const def = PAGE_DEFS[slug], errors: string[] = [];
  const seoTitle = typeof input.seoTitle === "string" ? input.seoTitle.trim() : "";
  const metaDescription = typeof input.metaDescription === "string" ? input.metaDescription.trim() : "";
  if (seoTitle.length > 70) errors.push("Search title must be 70 characters or fewer.");
  if (metaDescription.length > 300) errors.push("Meta description must be 300 characters or fewer.");
  if (def.kind === "rich") {
    if (!isObj(input.content)) return { ok: false, errors: [...errors, "Content is missing."] };
    const title = typeof input.content.title === "string" ? norm(input.content.title) : "";
    const intro = typeof input.content.intro === "string" ? norm(input.content.intro) : "";
    const body = typeof input.content.body === "string" ? norm(input.content.body) : "";
    if (!title) errors.push("Title is required.");
    if (title.length > 120) errors.push("Title must be 120 characters or fewer.");
    if (intro.length > 600) errors.push("Intro must be 600 characters or fewer.");
    if (!body) errors.push("Body text is required.");
    if (body.length > 50000) errors.push("Body text must be 50,000 characters or fewer.");
    return errors.length ? { ok: false, errors } : { ok: true, value: { published: !!input.published, seoTitle, metaDescription, content: { title, intro, body } } };
  }
  if (!isObj(input.content)) return { ok: false, errors: [...errors, "Content is missing."] };
  const content: PageContent = {};
  for (const sec of def.sections ?? []) for (const field of sec.fields) {
    const res = validateField(field, input.content[field.key]);
    if (res.error) errors.push(res.error); else content[field.key] = res.value!;
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: { published: !!input.published, seoTitle, metaDescription, content } };
}

// ---- Reading overrides ------------------------------------------------------------------------

export type StoredRecord = { published: boolean; seoTitle: string; metaDescription: string; content: unknown; updatedAt?: Date | null };

export function parseStored(raw: string): Omit<StoredRecord, "updatedAt"> | null {
  try {
    const v: unknown = JSON.parse(raw);
    if (!isObj(v) || !isObj(v.content)) return null;
    return {
      published: v.published === true,
      seoTitle: typeof v.seoTitle === "string" ? v.seoTitle.trim().slice(0, 70) : "",
      metaDescription: typeof v.metaDescription === "string" ? v.metaDescription.trim().slice(0, 300) : "",
      content: v.content,
    };
  } catch { return null; }
}

// Published override wins; a draft, missing or malformed row leaves the built-in copy in place.
export function resolvePage(slug: PageSlug, lang: Lang, stored: StoredRecord | null) {
  const base = defaults(slug, lang), use = !!stored?.published;
  return {
    content: use ? mergeContent(slug, base.content, stored!.content) : base.content,
    seoTitle: use && stored!.seoTitle ? stored!.seoTitle : base.seoTitle,
    metaDescription: use && stored!.metaDescription ? stored!.metaDescription : base.metaDescription,
    custom: use,
    updatedAt: stored?.updatedAt ?? null,
  };
}

async function readStored(slug: PageSlug, lang: Lang): Promise<StoredRecord | null> {
  const row = await db.setting.findUnique({ where: { key: pageKey(slug, lang) } });
  if (!row) return null;
  const p = parseStored(row.value);
  return p ? { ...p, updatedAt: row.updatedAt } : null;
}

export type PageView = { slug: StructuredSlug; lang: Lang; content: PageContent; seoTitle: string; metaDescription: string; custom: boolean; updatedAt: Date | null };
export type RichPageView = { slug: RichPageSlug; lang: Lang; content: RichText; seoTitle: string; metaDescription: string; custom: boolean; updatedAt: Date | null };

export async function publicPage(slug: StructuredSlug, lang: Lang): Promise<PageView> {
  const r = resolvePage(slug, lang, await readStored(slug, lang));
  return { slug, lang, content: r.content as PageContent, seoTitle: r.seoTitle, metaDescription: r.metaDescription, custom: r.custom, updatedAt: r.updatedAt };
}

export async function publicRichPage(slug: RichPageSlug, lang: Lang): Promise<RichPageView> {
  const r = resolvePage(slug, lang, await readStored(slug, lang));
  return { slug, lang, content: r.content as RichText, seoTitle: r.seoTitle, metaDescription: r.metaDescription, custom: r.custom, updatedAt: r.updatedAt };
}

// Admin editor: the saved row (draft or published) with missing/invalid fields filled from the defaults.
export type StoredPageView = { published: boolean; seoTitle: string; metaDescription: string; content: AnyContent; updatedAt: Date | null };
export async function storedPage(slug: PageSlug, lang: Lang): Promise<StoredPageView | null> {
  const stored = await readStored(slug, lang);
  if (!stored) return null;
  const base = defaults(slug, lang);
  return {
    published: stored.published, seoTitle: stored.seoTitle, metaDescription: stored.metaDescription,
    content: mergeContent(slug, base.content, stored.content), updatedAt: stored.updatedAt ?? null,
  };
}

export type PageStatus = { slug: PageSlug; lang: Lang; exists: boolean; published: boolean; updatedAt: Date | null };
export async function pageStatuses(): Promise<PageStatus[]> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: "page." } } });
  const map = new Map(rows.map((r) => [r.key, r]));
  const out: PageStatus[] = [];
  for (const slug of PAGE_SLUGS) for (const lang of ["en", "hi"] as const) {
    const row = map.get(pageKey(slug, lang)), parsed = row ? parseStored(row.value) : null;
    out.push({ slug, lang, exists: !!parsed, published: parsed?.published ?? false, updatedAt: row?.updatedAt ?? null });
  }
  return out;
}

// ---- Writing ----------------------------------------------------------------------------------

export async function savePage(slug: PageSlug, lang: Lang, input: PageInput) {
  const res = validatePageInput(slug, input);
  if (!res.ok) return res;
  const value = JSON.stringify({ published: res.value.published, seoTitle: res.value.seoTitle, metaDescription: res.value.metaDescription, content: res.value.content });
  const row = await db.setting.upsert({ where: { key: pageKey(slug, lang) }, create: { key: pageKey(slug, lang), value }, update: { value } });
  return { ok: true as const, value: res.value, updatedAt: row.updatedAt };
}

export async function setPagePublished(slug: PageSlug, lang: Lang, published: boolean) {
  const key = pageKey(slug, lang), row = await db.setting.findUnique({ where: { key } });
  if (!row) return false;
  const p = parseStored(row.value);
  if (!p) return false;
  await db.setting.update({ where: { key }, data: { value: JSON.stringify({ ...p, published }) } });
  return true;
}

export const deletePage = (slug: PageSlug, lang: Lang) => db.setting.deleteMany({ where: { key: pageKey(slug, lang) } });

// ---- Small readers for the structured page templates -----------------------------------------

export const txt = (c: PageContent, key: string) => (typeof c[key] === "string" ? (c[key] as string) : "");
export const lineList = (c: PageContent, key: string) => (Array.isArray(c[key]) ? (c[key] as string[]).filter((x): x is string => typeof x === "string") : []);
export const pairList = (c: PageContent, key: string) => (Array.isArray(c[key]) ? (c[key] as Pair[]).filter((x) => x && typeof x === "object" && "a" in x && "b" in x) : []);
export const faqList = (c: PageContent, key: string) => (Array.isArray(c[key]) ? (c[key] as Faq[]).filter((x) => x && typeof x === "object" && "q" in x && "a" in x) : []);
