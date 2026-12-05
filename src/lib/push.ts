import { supabase } from "./supabase";
import { setPushFlag } from "./store";

import { VAPID_PUBLIC_KEY as VAPID } from "./config";

export type PushSupport = "supported" | "needs-install" | "unsupported";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined" || !VAPID) return "unsupported";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (hasApis) return "supported";
  // iPhone/iPad: Web Push works only once Raven is added to the Home Screen.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return ios ? "needs-install" : "unsupported";
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Ask for permission, subscribe this browser, and attach it to one handoff. */
export async function enablePush(slug: string, role: "sender" | "receiver", senderKey?: string) {
  if (pushSupport() !== "supported") throw new Error("This browser can't receive pings.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in your browser settings.");

  const reg = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ToBytes(VAPID!),
    });
  }
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc("raven_save_push", {
    p_slug: slug,
    p_role: role,
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_key: senderKey ?? null,
  });
  if (error) throw new Error("Couldn't turn on pings. Try again.");
  setPushFlag(slug, role, true);
}

export async function disablePush(slug: string, role: "sender" | "receiver") {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await supabase.rpc("raven_remove_push", { p_slug: slug, p_endpoint: sub.endpoint });
  setPushFlag(slug, role, false);
}

/** In-tab ping while the sender's page is open but hidden. */
export async function localPing(title: string, body: string, url: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) reg.showNotification(title, { body, icon: "/icons/icon-192.png", tag: url, data: { url } });
}
