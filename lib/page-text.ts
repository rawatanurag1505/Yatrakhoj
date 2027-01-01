// NFR-COMP-02 / REV-11 / PAY-11: built-in copy for the policy and legal pages. Admins can edit these
// at /admin/pages (per language); this text is the fallback whenever no published override exists.
// Body text uses the format parsed by lib/blog.ts parseBody().
export type RichText = { title: string; intro: string; body: string };
export type RichPageSlug = "review-guidelines" | "privacy" | "terms" | "refund-policy" | "sponsored-content-policy";

export const RICH_DEFAULTS: Record<RichPageSlug, RichText> = {
  "review-guidelines": {
    title: "Review guidelines",
    intro: "These rules apply to every review on YatraKhoj. Our moderators and the checks in our system follow them.",
    body: `## Write about your own visit

Review a place or service you actually used. One review per traveller per business; you can edit yours any time.

## Be fair and specific

Say what was good and what wasn't, with enough detail to help the next traveller (20 to 1,500 characters).

## Keep it safe

No phone numbers, links, personal details, abuse, hate or threats. Photos must be your own and show your visit.

## No paid or fake reviews

Don't review your own business or a competitor, and don't offer or accept anything in return for a review.

## What we check

Some reviews, including all reviews with photos, are looked at before they appear. Anyone can report a review, and we remove ones that break these rules. A business can reply but can't remove your review.`,
  },
  privacy: {
    title: "Privacy policy",
    intro: "This policy explains what information YatraKhoj collects, why we use it, who we share it with and the choices you have.",
    body: `## Who we are

YatraKhoj is a travel discovery directory for local stays, taxis, treks, guides and other travel services, mainly in Uttarakhand, India. This policy covers the YatraKhoj website and the accounts, listings, enquiries and reviews on it.

## What we collect

- **Account information:** your mobile number (used to sign in with a one-time code), your name, and any email address or profile photo you add. Passwords, where used for admin or staff sign-in, are stored as one-way hashes.
- **Business and listing information:** details owners and our team add about a business, including contact numbers, address, location pin, photos, videos, prices, opening hours and service details. Owners can add staff accounts to help manage a listing.
- **Verification documents:** documents uploaded to verify a business or its owner. These are encrypted at rest and only our verification team can open them. Rejected documents are deleted after 90 days, and other documents one year after the business stops being verified.
- **Reviews, replies and reports:** the text and photos you submit with a review, an owner's reply, and any reports you make about a listing or review.
- **Enquiries and messages:** details you submit when you contact a business (such as dates, guests and your requirements) or send us a message through the contact page. Enquiries are stored so the business and you can follow up.
- **Saved trips:** the listings and destinations you save to a trip while signed in.
- **Usage and analytics:** with your consent, we record searches, page views, impressions, saves and clicks on contact buttons, together with a random visitor or session identifier and basic technical information such as browser type. We do not record analytics events before you accept analytics, and we do not use them to identify you personally.
- **Payments:** when a business buys a plan, our payment provider processes the payment. We store the plan, amount, tax, invoice details, payment reference and status. We do not store full card or UPI credentials.

## How we use information

- To provide the directory: publish and show listings, destinations, guides and reviews.
- To pass your enquiry to the business you chose to contact, and to let you track your enquiries.
- To verify businesses, moderate reviews, handle reports and prevent fraud or misuse.
- To operate paid plans, issue invoices and provide owner analytics and reports.
- To understand how travellers find listings and improve search, ranking and the website, using aggregated data where possible.
- To send service messages you need, such as sign-in codes, enquiry alerts and plan reminders, and optional notifications or offers you can turn off in your account.

## What we share

- **With the business you contact:** your enquiry details and contact information are shared with that business so it can respond. Reviews and business profile information are public.
- **With service providers:** companies that host our infrastructure, send messages or email, process payments or provide analytics act on our instructions and under appropriate confidentiality terms.
- **For legal reasons:** we may disclose information where required by law, or to protect the rights, safety and security of our users, businesses or the public.
- We do not sell personal information.

## Cookies and analytics choices

We use essential cookies and local storage for sign-in sessions, language preference, consent choices and security. Analytics is optional: if you decline, we do not record usage events for you. We keep daily totals of how often analytics is accepted, declined or withdrawn; these totals hold nothing that identifies you. You can change your choice at any time with the "Analytics choice" link in the footer. If you accept analytics, we also use Google Analytics (through Google Tag Manager) and Microsoft Clarity. They set their own cookies and receive the pages you visit and details of your device and browser. Clarity also records clicks, scrolling and how a page looked, with typed text and signed-in screens masked. Google and Microsoft handle this data under their own privacy terms. Neither is loaded before you accept. To keep out spam, the blog comment, review and contact forms may use Google reCAPTCHA. It loads when you start filling in one of those forms, whether or not you accepted analytics, and Google then receives details of your device and browser under its own privacy terms. If you post a blog comment, your name and comment are shown with the article.

## Retention and security

We keep account and listing information while the account or listing is active and for a reasonable period afterwards for records, disputes and legal obligations. Analytics data is kept for a limited period and then deleted or aggregated. We use access controls, encryption for verification documents and other reasonable safeguards, but no system can guarantee absolute security.

## Your choices and rights

- You can view and edit your profile and delete your account from your account page.
- Business owners can edit listing details from the owner dashboard and request changes where a field is reviewed by our team.
- You can withdraw analytics consent from the footer at any time.
- You can ask us to access, correct or delete your information, or raise a privacy concern, through our [contact page](/contact).

## Changes to this policy

We may update this policy as the service changes. The latest version is always published on this page, and material changes will be communicated where appropriate.`,
  },
  terms: {
    title: "Terms of use",
    intro: "These terms govern your use of YatraKhoj. By using the website or creating an account, you agree to them.",
    body: `## What YatraKhoj is

YatraKhoj is a travel discovery platform that helps travellers find local stays, taxis, trek operators, guides, restaurants and other travel services, and contact those businesses directly. We are not a party to any booking, contract or payment between you and a business, and we do not own or operate the listed businesses.

## Listings and information

- Businesses are responsible for the accuracy of their listings, including prices, availability, services, photos and contact details.
- Our team reviews listings before they go live, but approval does not mean we endorse a business or guarantee its services.
- We may edit, suspend or remove listings that are misleading, unsafe, illegal or break these terms. Sponsored placements and badges are explained on the website and in our [sponsored content policy](/sponsored-content-policy).

## Using YatraKhoj

You agree not to misuse the website, including by attempting to access other accounts, scraping or overloading the service, posting false or harmful content, uploading malware, or using contact details for spam or unsolicited marketing. You must be old enough to enter a binding contract under applicable law to create an account or buy a plan.

## Reviews and other content

- Reviews must follow our [review guidelines](/review-guidelines) and describe your own genuine experience.
- By posting content, you grant YatraKhoj a non-exclusive, worldwide, royalty-free licence to host, display, reproduce and adapt that content for operating and promoting the platform. You keep ownership of your content.
- You are responsible for the content you submit and confirm you have the rights to share it. We may moderate, edit for formatting, or remove content that breaks our rules or the law.
- Businesses can reply to reviews but cannot remove or edit traveller reviews.

## Enquiries and communications

When you contact a business through YatraKhoj, your message is sent to that business and a copy is stored so you can track it. Any booking, payment, cancellation or refund for travel services is arranged directly with the business under its own terms. Always confirm availability, inclusions, prices and cancellation terms before paying anyone.

## Paid business plans and sponsored placements

Businesses can buy optional plans and sponsored placements as described on the [business page](/for-business). Prices are shown before GST, which is added at checkout. Plans, renewals, upgrades, auto-renewal, refunds and sponsored placements are subject to our [refund policy](/refund-policy) and [sponsored content policy](/sponsored-content-policy). Paid placements are labelled as Sponsored and do not change organic ranking scores.

## Third-party services and links

The website may link to third-party websites or open WhatsApp, phone or email apps. We do not control those services and are not responsible for their content or practices. Your use of them is governed by their own terms.

## Disclaimers and limitation of liability

The website and its content are provided on an "as is" and "as available" basis. To the extent permitted by law, YatraKhoj is not liable for indirect or consequential losses, or for losses arising from services provided by listed businesses, travel disruptions, or reliance on information in listings, reviews or guides. Nothing in these terms limits liability that cannot be limited under applicable law.

## Changes and termination

We may update these terms and will publish the latest version on this page. If you breach these terms, we may suspend or close your account or listing. You can stop using the service at any time and delete your account from your account page.

## Governing law and contact

These terms are governed by the laws of India, and courts in Uttarakhand have jurisdiction over disputes, subject to any mandatory rights you have. For questions about these terms, use our [contact page](/contact).`,
  },
  "refund-policy": {
    title: "Refund policy",
    intro: "This policy explains how refunds work for paid business plans and other payments made to YatraKhoj.",
    body: `## Plans and billing

- The Free plan has no charge. Paid plans are prepaid subscriptions for listing features, with the price and duration shown on the [business page](/for-business) and at checkout.
- Prices are before GST; GST is added at checkout and shown on the invoice.
- Plans activate after payment is confirmed. Offline payments recorded by our team activate only after approval.
- If you buy a higher plan while your current plan is active, you pay the difference for the months left in your current term and your expiry date stays the same. Downgrades take effect when the current plan ends.
- Auto-renewal is optional and can be switched off from the billing page. Turning it off stops future charges; it does not by itself refund a payment already made.

## When we refund

- **Duplicate or wrong charges:** if you are charged twice, charged the wrong amount, or paid for a plan that was not activated, contact us and we will correct it or refund the affected amount.
- **Service failure:** if a paid feature does not work and we cannot fix it within a reasonable time, we may refund the unused portion of that plan.
- **What a full refund changes:** it removes only what the refunded payment paid for. Refunding a plan purchase or renewal takes away the time it added, and the listing returns to the Free plan if no paid time is left. Refunding an upgrade returns you to the plan you had before it, with the same expiry date; if you have since renewed the higher plan, that renewal stays. A partial refund keeps your plan as it is.
- **Auto-renewal after a refund:** it is switched off if the refunded payment was an automatic renewal, or if the full refund leaves you on a different plan from the one set to renew.
- **Referral credits:** credits used on a fully refunded payment are returned to you. If a business you referred has no paid payment left after a full refund, the unused credit you earned for referring it is cancelled.
- **Change of mind:** because paid plans give immediate access to digital listing features, payments are generally non-refundable once the plan is active, except where required by law or where we agree otherwise in writing.

## How to request a refund

Contact us through the [contact page](/contact) within 7 days of the payment, with the business name, invoice number or payment reference and the reason for the request. We may ask for details to verify the payment.

## How refunds are processed

- Approved refunds are returned to the original payment method. For online payments, we initiate the refund through our payment provider; banks and payment apps may take 5 to 10 business days to credit it.
- Offline payments (cash, bank transfer or UPI recorded by our team) are refunded outside the platform by bank transfer or UPI after approval, and the refund is recorded against the payment.
- Partial refunds are possible where only part of the amount is affected. Refunds are recorded against the payment record.
- If you raise a chargeback with your bank or payment provider, we may share payment and usage records to respond to it.

## Statutory rights

Nothing in this policy limits any refund or consumer rights you have under applicable Indian law.`,
  },
  "sponsored-content-policy": {
    title: "Sponsored content policy",
    intro: "YatraKhoj separates paid visibility from organic ranking and editorial recommendations. This policy explains how.",
    body: `## What counts as sponsored

Sponsored placements are paid slots that show an approved business in a clearly labelled strip or at the top of a page, such as the homepage strip, destination pages, category pages and search results. Every paid placement is labelled **Sponsored**.

Some plans include placement benefits, such as category-page placement for the Premium plan. These placements use the same Sponsored label and follow the same rules as booked placements.

## Sponsored placements stay separate from organic ranking

- Sponsored listings are shown in their own labelled strip or slot and are excluded from organic ranking on that page. They do not receive extra points in the organic score and do not push organic results down within the organic list.
- Organic ranking uses the factors described in our ranking model: search relevance, destination match, listing quality, reviews, engagement and availability, plus a bounded boost for newly approved listings. Paying for a plan or placement does not change a listing's organic score.
- The **Recommended** label is editorial and is never sold. The **Premium** badge identifies listings on the Business or Premium plans and is not a ranking boost.
- Where a slot has more eligible listings than places, the order rotates over time so each listing gets a turn. Each slot has a fixed maximum number of placements.

## Eligibility and content standards

- Only approved listings in good standing can appear in sponsored placements. Suspended, rejected or unapproved listings are not shown.
- Sponsored listings must follow the same accuracy and content rules as any other listing. Misleading claims, prohibited services or content that breaks our terms are not allowed.
- If a sponsored listing is suspended or removed, its placement stops showing. Placements also end automatically on their end date.

## Reviews and editorial independence

Businesses cannot buy, edit or remove traveller reviews, and sponsorship does not affect review moderation or the order of reviews. Our guides, destination content and blog articles are editorial and are not sold as sponsored placements. Any future paid content will be clearly labelled and kept separate from editorial content.

## Questions

For questions about sponsored placements or to report a sponsored listing that looks misleading, use our [contact page](/contact).`,
  },
};
