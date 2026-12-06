import { currentUser, endSession } from "@/lib/session";

// Log out this device, or every device with ?all=1
export async function DELETE(req: Request) {
  if (!(await currentUser())) return Response.json({ error: "Not signed in." }, { status: 401 });
  await endSession(new URL(req.url).searchParams.get("all") === "1");
  return new Response(null, { status: 204 });
}
