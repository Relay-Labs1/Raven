import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Due, Spinner, useToast } from "../components/bits";
import { BellIcon, StateIcon } from "../components/Icons";
import { DoneCheck, Perch, Stamp } from "../components/Graphics";
import { Timeline } from "../components/Timeline";
import { getHandoff, MAX_FILE_BYTES, setState, uploadFile, watchHandoff } from "../lib/api";
import { dueInfo } from "../lib/format";
import { enablePush, pushSupport } from "../lib/push";
import { pushFlag, senderKeyFor } from "../lib/store";
import { RECEIVER_STATES, STATES, type Handoff, type ReceiverState } from "../lib/types";

const HINT: Record<ReceiverState, string> = {
  got_it: "Seen it, it's on my list",
  in_progress: "Working on it now",
  blocked: "Stuck, need something",
  done: "Finished",
};

export default function Receiver() {
  const { slug = "" } = useParams();
  const [h, setH] = useState<Handoff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReceiverState | "note" | null>(null);
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [pushOn, setPushOn] = useState(() => pushFlag(slug, "receiver"));
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const isSender = Boolean(senderKeyFor(slug));

  const load = useCallback(async () => {
    try {
      setH(await getHandoff(slug));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [slug]);

  useEffect(() => {
    load();
    return watchHandoff(slug, load);
  }, [slug, load]);

  useEffect(() => {
    if (h) document.title = `${h.title} | Raven - By RelayLabs`;
  }, [h]);

  async function tap(state: ReceiverState) {
    if (!h || busy) return;
    const prev = h;
    setBusy(state);
    setH({ ...h, state }); // optimistic: one tap should feel instant
    try {
      const next = await setState(slug, { state });
      setH(next);
      const who = h.sender_name || "The sender";
      toast.show(state === prev.state ? `Already ${STATES[state].label}` : `${who} will see “${STATES[state].label}” right away`);
      if (state === "blocked") setNoteOpen(true);
    } catch (e) {
      setH(prev);
      toast.show((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }

  async function sendNote() {
    if (!h || (!note.trim() && !file)) return;
    setBusy("note");
    try {
      const uploaded = file ? await uploadFile(slug, file) : null;
      setH(await setState(slug, { note, file: uploaded }));
      setNote("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setNoteOpen(false);
      toast.show("Sent");
    } catch (e) {
      toast.show((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }

  async function remindMe() {
    try {
      await enablePush(slug, "receiver");
      setPushOn(true);
      toast.show("We'll nudge you once if the deadline gets close");
    } catch (e) {
      toast.show((e as Error).message, true);
    }
  }

  if (error && !h) {
    return (
      <div className="narrow empty">
        <Perch variant="lost" />
        <h1 style={{ fontSize: 28, marginTop: 16 }}>Link not found</h1>
        <p className="muted">{error}</p>
      </div>
    );
  }
  if (!h) return <Spinner />;

  const done = h.state === "done";
  const due = dueInfo(h.due_at, done);
  const support = pushSupport();

  return (
    <div className="narrow">
      {isSender && (
        <div className="banner closed">
          <span>You sent this one. This is what {h.receiver_name} sees.</span>
          <a href={`/t/${slug}/manage`} style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>Your view →</a>
        </div>
      )}
      {h.archived && <div className="banner closed">{h.sender_name || "The sender"} closed this handoff. No action needed.</div>}
      {!h.archived && done && <div className="banner done"><DoneCheck /> Marked done. Thank you!</div>}
      {!h.archived && !done && due?.tone === "late" && (
        <div className="banner late">The deadline has passed. A quick tap lets {h.sender_name || "them"} know where it stands.</div>
      )}
      {!h.archived && !done && due?.tone === "soon" && <div className="banner soon">Due soon.</div>}

      <section className="card receiver-card">
        <Stamp />
        <div className="handoff-head">
          <div className="fromto eyebrow">
            {h.sender_name ? `${h.sender_name} → ${h.receiver_name}` : `For ${h.receiver_name}`}
          </div>
          <h1 className="handoff-title">{h.title}</h1>
          <div style={{ marginTop: 12 }}>
            <Due iso={h.due_at} done={done} />
          </div>
          {h.details && <p className="details">{h.details}</p>}
        </div>

        <hr className="divider" />
        <h2 className="label" style={{ margin: "0 0 12px" }}>Where is it at?</h2>
        <div className="state-grid" role="group" aria-label="Set status">
          {RECEIVER_STATES.map((s) => (
            <button
              key={s}
              type="button"
              className="state-btn"
              aria-pressed={h.state === s}
              disabled={h.archived || busy !== null}
              onClick={() => tap(s)}
            >
              <span className={`ico tone-${STATES[s].tone}`} style={{ color: "var(--ink)" }}>
                <StateIcon state={s} />
              </span>
              <span className="name">{STATES[s].label}</span>
              <span className="sub">{HINT[s]}</span>
            </button>
          ))}
        </div>

        {!h.archived && (
          <details className="more" style={{ marginTop: 18 }} open={noteOpen} onToggle={(e) => setNoteOpen((e.target as HTMLDetailsElement).open)}>
            <summary><span>Add a note or file <span className="muted" style={{ fontWeight: 400, marginLeft: 4 }}>(optional)</span></span></summary>
            <div style={{ marginTop: 12 }}>
              <textarea
                className="textarea"
                placeholder={h.state === "blocked" ? "What do you need to get unstuck?" : "A quick note"}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-label="Note"
              />
              <div className="row" style={{ marginTop: 10, alignItems: "center" }}>
                <label className="btn btn-ghost btn-sm" style={{ flex: "0 0 auto" }}>
                  {file ? "Change file" : "Attach file"}
                  <input
                    ref={fileRef}
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      if (f && f.size > MAX_FILE_BYTES) {
                        toast.show("Files can be up to 10 MB.", true);
                        e.target.value = "";
                        return;
                      }
                      setFile(f);
                    }}
                  />
                </label>
                <span className="muted" style={{ fontSize: 14, flex: "1 1 120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {file ? file.name : "Up to 10 MB"}
                </span>
                <button className="btn btn-sm" style={{ flex: "0 0 auto" }} disabled={busy !== null || (!note.trim() && !file)} onClick={sendNote}>
                  {busy === "note" ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </details>
        )}
      </section>

      {!h.archived && !done && h.due_at && support !== "unsupported" && !pushOn && (
        <section className="card" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <BellIcon />
          <div style={{ flex: "1 1 200px" }}>
            <div style={{ fontWeight: 600 }}>Want a nudge before it's due?</div>
            <div className="muted" style={{ fontSize: 14 }}>
              {support === "needs-install"
                ? "On iPhone, tap Share then “Add to Home Screen”, open Raven from there, and turn this on."
                : "One reminder, only if it's still open. No account needed."}
            </div>
          </div>
          {support === "supported" && <button className="btn btn-ghost btn-sm" onClick={remindMe}>Remind me</button>}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">Activity</h2>
        <Timeline handoff={h} />
      </section>
      {toast.node}
    </div>
  );
}
