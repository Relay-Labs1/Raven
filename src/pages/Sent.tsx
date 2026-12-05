import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Spinner, StatePill, useNow } from "../components/bits";
import { Perch } from "../components/Graphics";
import { listAsSender } from "../lib/api";
import { dueInfo, timeAgo } from "../lib/format";
import { savedHandoffs } from "../lib/store";
import type { HandoffSummary } from "../lib/types";

export default function Sent() {
  const [items, setItems] = useState<HandoffSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useNow(60_000);

  const load = useCallback(async () => {
    try {
      const saved = savedHandoffs().map(({ slug, key }) => ({ slug, key }));
      setItems(await listAsSender(saved));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    document.title = "Sent | Raven - By RelayLabs";
    load();
    const t = setInterval(load, 30_000);
    const onVis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  if (error && !items) return <div className="narrow error-box">{error}</div>;
  if (!items) return <Spinner />;

  if (items.length === 0) {
    return (
      <div className="narrow empty">
        <Perch />
        <h1 style={{ fontSize: 30, marginTop: 16 }}>Nothing handed off yet</h1>
        <p className="muted">Handoffs you create on this device show up here.</p>
        <Link className="btn" to="/">New handoff</Link>
      </div>
    );
  }

  const open = items.filter((i) => !i.archived && i.state !== "done");
  const attention = open.filter((i) => i.state === "blocked" || dueInfo(i.due_at, false)?.tone === "late");
  const rest = open.filter((i) => !attention.includes(i));
  const finished = items.filter((i) => !i.archived && i.state === "done");
  const closed = items.filter((i) => i.archived);

  return (
    <div className="narrow" style={{ maxWidth: 760 }}>
      <div className="section-head" style={{ marginTop: 8 }}>
        <h1 style={{ fontSize: 34 }}>Sent</h1>
        <Link className="btn btn-sm" to="/">New handoff</Link>
      </div>
      <Group title="Needs you" items={attention} />
      <Group title="Open" items={rest} />
      <Group title="Done" items={finished} />
      <Group title="Closed" items={closed} />
    </div>
  );
}

function Group({ title, items }: { title: string; items: HandoffSummary[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <div className="section-head">
        <h2 className="eyebrow">{title} · {items.length}</h2>
      </div>
      <ul className="list">
        {items.map((i) => {
          const due = dueInfo(i.due_at, i.state === "done");
          return (
            <li key={i.slug}>
              <Link to={`/t/${i.slug}/manage`}>
                <span className="t">{i.title}</span>
                <StatePill state={i.state} />
                <span className="m">
                  <span>→ {i.receiver_name}</span>
                  {due && <span style={{ color: due.tone === "late" ? "var(--red)" : due.tone === "soon" ? "var(--amber)" : undefined }}>
                    {due.relative ? `due ${due.relative}` : `due ${due.label}`}
                  </span>}
                  <span>updated {timeAgo(i.state_changed_at)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
