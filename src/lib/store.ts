// Sender identity without accounts: each handoff's private key lives in this
// browser. The private manage link (with #k=) restores it on another device.

const KEY = "raven.sent.v1";
const NAME = "raven.name.v1";

export interface SavedHandoff {
  slug: string;
  key: string;
  title: string;
  createdAt: string;
}

function read(): SavedHandoff[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.slug === "string" && typeof x.key === "string") : [];
  } catch {
    return [];
  }
}

export function savedHandoffs() {
  return read();
}

export function saveHandoff(h: SavedHandoff) {
  const rest = read().filter((x) => x.slug !== h.slug);
  localStorage.setItem(KEY, JSON.stringify([h, ...rest].slice(0, 500)));
}

export function senderKeyFor(slug: string) {
  return read().find((x) => x.slug === slug)?.key ?? null;
}

export function forgetHandoff(slug: string) {
  localStorage.setItem(KEY, JSON.stringify(read().filter((x) => x.slug !== slug)));
}

export function rememberedName() {
  return localStorage.getItem(NAME) || "";
}

export function rememberName(name: string) {
  if (name.trim()) localStorage.setItem(NAME, name.trim());
}

export function pushFlag(slug: string, role: "sender" | "receiver") {
  return localStorage.getItem(`raven.push.${role}.${slug}`) === "1";
}

export function setPushFlag(slug: string, role: "sender" | "receiver", on: boolean) {
  const k = `raven.push.${role}.${slug}`;
  if (on) localStorage.setItem(k, "1");
  else localStorage.removeItem(k);
}
