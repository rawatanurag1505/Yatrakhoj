import { mine, own } from "@/lib/api";
import { myEnquiries } from "@/lib/leads";

// Enquiries sent from the signed-in traveller's own mobile number (to send one, POST /api/enquiries)
export const GET = () => mine(async (u) => own({
  data: (await myEnquiries(u.mobile)).map((e) => ({ id: e.id, ref: e.ref, createdAt: e.createdAt, outcome: e.outcome, business: { name: e.business.name, slug: e.business.status === "approved" ? e.business.slug : null, destination: e.business.destination.name } })),
}));
