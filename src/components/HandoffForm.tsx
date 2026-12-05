import { useMemo, useState, type FormEvent } from "react";
import { DEADLINE_HINT, DETAILS_PLACEHOLDER, RECEIVER_PLACEHOLDER, SENDER_PLACEHOLDER, TASK_PLACEHOLDER } from "../lib/copy";
import { fromLocalInput, quickDeadlines, toLocalInput } from "../lib/format";

export interface HandoffFormValues {
  title: string;
  receiverName: string;
  dueAt: Date | null;
  details: string;
  senderName: string;
}

export function HandoffForm({
  initial,
  submitLabel,
  busy,
  showSender = true,
  onSubmit,
  onCancel,
}: {
  initial: HandoffFormValues;
  submitLabel: string;
  busy: boolean;
  showSender?: boolean;
  onSubmit: (v: HandoffFormValues) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [receiverName, setReceiverName] = useState(initial.receiverName);
  const [due, setDue] = useState(initial.dueAt ? toLocalInput(initial.dueAt) : "");
  const [details, setDetails] = useState(initial.details);
  const [senderName, setSenderName] = useState(initial.senderName);
  const [error, setError] = useState<string | null>(null);
  const quick = useMemo(() => quickDeadlines(), []);

  function submit(e: FormEvent) {
    e.preventDefault();
    const dueAt = fromLocalInput(due);
    if (!title.trim()) return setError("Add what needs doing.");
    if (!receiverName.trim()) return setError("Add who's doing it.");
    if (dueAt && dueAt.getTime() < Date.now() - 60_000 && due !== (initial.dueAt ? toLocalInput(initial.dueAt) : "")) {
      return setError("That deadline is in the past.");
    }
    setError(null);
    onSubmit({ title: title.trim(), receiverName: receiverName.trim(), dueAt, details: details.trim(), senderName: senderName.trim() });
  }

  return (
    <form onSubmit={submit} noValidate>
      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="field">
        <label htmlFor="title">What needs doing?</label>
        <input id="title" className="input input-lg" value={title} maxLength={140} autoFocus={!initial.title}
          placeholder={TASK_PLACEHOLDER} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label htmlFor="receiver">Who's doing it?</label>
          <input id="receiver" className="input" value={receiverName} maxLength={60} placeholder={RECEIVER_PLACEHOLDER}
            autoComplete="off" onChange={(e) => setReceiverName(e.target.value)} />
        </div>
        {showSender && (
          <div className="field">
            <label htmlFor="sender">Your name</label>
            <input id="sender" className="input" value={senderName} maxLength={60} placeholder={SENDER_PLACEHOLDER}
              autoComplete="given-name" onChange={(e) => setSenderName(e.target.value)} />
          </div>
        )}
      </div>
      <div className="field">
        <label htmlFor="due">Deadline</label>
        <div className="chips" role="group" aria-label="Quick deadlines">
          {quick.map((q) => {
            const v = toLocalInput(q.date);
            return (
              <button type="button" key={q.label} className="chip" aria-pressed={due === v} onClick={() => setDue(v)}>
                {q.label}
              </button>
            );
          })}
          <button type="button" className="chip" aria-pressed={due === ""} onClick={() => setDue("")}>No deadline</button>
        </div>
        <input id="due" type="datetime-local" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
        <span className="hint">{DEADLINE_HINT}</span>
      </div>
      <div className="field">
        <label htmlFor="details">Details <span className="muted">(optional)</span></label>
        <textarea id="details" className="textarea" value={details} maxLength={2000}
          placeholder={DETAILS_PLACEHOLDER} onChange={(e) => setDetails(e.target.value)} />
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button className="btn btn-block" type="submit" disabled={busy} style={{ flex: "1 1 auto" }}>
          {busy ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} style={{ flex: "0 0 auto" }}>Cancel</button>
        )}
      </div>
    </form>
  );
}
