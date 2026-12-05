import { useEffect, useState } from "react";
import { dueInfo } from "../lib/format";
import { STATES, type HandoffState } from "../lib/types";
import { StateIcon } from "./Icons";

export function StatePill({ state }: { state: HandoffState }) {
  const s = STATES[state];
  return <span className={`pill tone-${s.tone}`}>{s.label}</span>;
}

export function Due({ iso, done }: { iso: string | null; done: boolean }) {
  useNow(60_000);
  const d = dueInfo(iso, done);
  if (!d) return <span className="due muted">No deadline</span>;
  return (
    <span className={`due due-${d.tone}`}>
      <span>Due {d.label}</span>
      {d.relative && <span className="due-rel">{d.relative}</span>}
    </span>
  );
}

export function BigState({ state }: { state: HandoffState }) {
  const s = STATES[state];
  return (
    <div className="status-big">
      <span className={`ico pill-ico tone-${s.tone}`} style={{ borderRadius: 16 }}>
        <StateIcon state={state} size={28} />
      </span>
      <div>
        <div className="word">{s.label}</div>
        <div className="muted" style={{ fontSize: 15, marginTop: 4 }}>{s.verb}</div>
      </div>
    </div>
  );
}

/** Re-render every `ms` so relative times stay fresh. */
export function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function useToast() {
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.error ? 5000 : 2800);
    return () => clearTimeout(t);
  }, [toast]);
  const node = toast ? (
    <div className={`toast${toast.error ? " error" : ""}`} role="status" aria-live="polite">
      {toast.text}
    </div>
  ) : null;
  return { show: (text: string, error = false) => setToast({ text, error }), node };
}

export function Spinner() {
  return <div className="spinner" role="progressbar" aria-label="Loading" />;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
