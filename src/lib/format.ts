const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function timeAgo(iso: string, now = Date.now()) {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function formatDue(iso: string) {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export type DueTone = "calm" | "soon" | "late";

export function dueInfo(iso: string | null, done: boolean, now = Date.now()) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  const tone: DueTone = done ? "calm" : ms < 0 ? "late" : ms < 24 * 3600 * 1000 ? "soon" : "calm";
  const rel = ms < 0 ? `${timeAgo(iso, now).replace(/^in /, "")} overdue`.replace("ago overdue", "overdue") : timeAgo(iso, now);
  return { label: formatDue(iso), relative: done ? null : rel, tone };
}

export function fileSize(bytes: number | null) {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Value for <input type="datetime-local"> in the user's local time. */
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function quickDeadlines(now = new Date()) {
  const at = (days: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const friday = (() => {
    const add = (5 - now.getDay() + 7) % 7 || 7;
    return at(add, 17);
  })();
  const list: { label: string; date: Date }[] = [];
  if (now.getHours() < 16) list.push({ label: "Today 5 PM", date: at(0, 17) });
  list.push({ label: "Tomorrow", date: at(1, 17) });
  if (friday.getTime() - now.getTime() > 2 * 86400000) list.push({ label: "Friday", date: friday });
  list.push({ label: "Next week", date: at(7, 17) });
  return list;
}

export function shareUrl(slug: string) {
  return `${window.location.origin}/t/${slug}`;
}

export function manageUrl(slug: string, key: string) {
  return `${window.location.origin}/t/${slug}/manage#k=${key}`;
}

export function whatsappHref(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
