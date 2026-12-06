import { currentUser } from "@/lib/session";

export async function GET() {
  const u = await currentUser();
  return u ? Response.json({ user: { id: u.id, mobile: u.mobile, name: u.name, email: u.email } }, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: "Not signed in." }, { status: 401 });
}
