"use client";
import { useEffect, useState } from "react";
import { dropPushSub, savePushSub } from "./actions";

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// Subscribes or unsubscribes THIS browser. The opt-in boxes above decide what may be sent to it.
export default function PushToggle({ publicKey }: { publicKey: string }) {
  const [on, setOn] = useState<boolean | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setOn(null);
    navigator.serviceWorker.register("/sw.js").then((r) => r.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => setOn(null));
  }, []);
  async function toggle() {
    setErr("");
    try {
      const reg = await navigator.serviceWorker.ready, cur = await reg.pushManager.getSubscription();
      if (cur) { await dropPushSub(cur.endpoint); await cur.unsubscribe(); return setOn(false); }
      if ((await Notification.requestPermission()) !== "granted") return setErr("Notifications are blocked in this browser.");
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
      await savePushSub(s.toJSON());
      setOn(true);
    } catch { setErr("Could not change push notifications in this browser."); }
  }
  if (on === null) return <p className="hint">This browser does not support push notifications.</p>;
  return (
    <div className="space-y-2">
      <button type="button" onClick={toggle} className="btn h-10 border border-gray-300 bg-white px-4">{on ? "Turn off push on this browser" : "Turn on push on this browser"}</button>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
    </div>
  );
}
