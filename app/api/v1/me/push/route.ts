import { body, mine, own, ownError } from "@/lib/api";
import { dropPushSub, savePushSub } from "@/lib/preferences";

// Register this device for push. A phone app sends {"platform": "android" | "ios", "token": "<FCM or APNs token>"}; a browser sends its web-push
// {"endpoint": "...", "keys": {"p256dh": "...", "auth": "..."}}. Registering the same device again just keeps it. Which messages arrive is set by the
// opt-ins in /api/v1/me/notifications. ponytail: phone tokens are stored but nothing is sent to them yet (needs FCM/APNs).
export const POST = (req: Request) => mine(async (u) => (await savePushSub(u, await body(req))) ? own({ ok: true }) : ownError("Send a web-push subscription, or {\"platform\":\"android\"|\"ios\",\"token\":\"...\"}.", 400));

// {"token": "..."} or {"endpoint": "..."}: stop sending to this device (call it when the user signs out)
export const DELETE = (req: Request) => mine(async (u) => {
  const b = await body(req), id = typeof b?.token === "string" ? b.token : typeof b?.endpoint === "string" ? b.endpoint : "";
  return id && (await dropPushSub(u, id)) ? own({ ok: true }) : ownError("Device not found.", 404);
});
