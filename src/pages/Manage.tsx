import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { BigState, copyText, Due, Spinner, useToast } from "../components/bits";
import { HandoffForm, type HandoffFormValues } from "../components/HandoffForm";
import { BellIcon, CopyIcon, ShareIcon, WhatsAppIcon } from "../components/Icons";
import { Timeline } from "../components/Timeline";
import { Perch, StateTrack } from "../components/Graphics";
import { getHandoffAsSender, setArchived, updateHandoff, watchHandoff } from "../lib/api";
import { dueInfo, formatDue, manageUrl, shareUrl, whatsappHref } from "../lib/format";
import { disablePush, enablePush, localPing, pushSupport } from "../lib/push";
import { forgetHandoff, pushFlag, saveHandoff, senderKeyFor } from "../lib/store";
import { STATES, type Handoff } from "../lib/types";

function keyFromHash(hash: string) {
  const m = /[#&]k=([A-Za-z0-9]{16,64})/.exec(hash);
  return m ? m[1] : null;
}

export default function Manage() {
  const { slug = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isNew = new URLSearchParams(location.search).has("new");

  const [key] = useState(() => keyFromHash(location.hash) ?? senderKeyFor(slug));
  const [h, setH] = useState<Handoff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pushOn, setPushOn] = useState(() => pushFlag(slug, "sender"));
  const [flash, setFlash] = useState(0);
  const lastState = useRef<string | null>(null);
  const lastEventId = useRef<number | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    if (!key) return;
    try {
      const next = await getHandoffAsSender(slug, key);
      const newest = next.events[next.events.length - 1];
      if (lastEventId.current !== null && newest && newest.id !== lastEventId.current && newest.actor === "receiver") {
        setFlash((n) => n + 1);
        const label = newest.kind === "state" && newest.state ? STATES[newest.state].label : "New note";
        if (document.hidden) {
          document.title = `● ${next.receiver_name}: ${label}`;
          // A push may also arrive; the shared tag keeps it to one notification.
          if (!pushFlag(slug, "sender")) localPing(`${next.receiver_name}: ${label}`, next.title, `/t/${slug}/manage`);
        }
        toast.show(`${next.receiver_name}: ${label}`);
      }
      lastEventId.current = newest?.id ?? null;
      lastState.current = next.state;
      setH(next);
      setError(null);
      saveHandoff({ slug, key, title: next.title, createdAt: next.created_at });
    } catch (e) {
      setError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, key]);

  // Keep the key in this browser and get it out of the address bar.
  useEffect(() => {
    if (key && location.hash) navigate(`${location.pathname}${location.search}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!key) return;
    load();
    const stop = watchHandoff(slug, () => {
      setLive(true);
      load();
    });
    const onVisible = () => {
      if (!document.hidden) {
        if (h) document.title = `${h.title} | Raven - By RelayLabs`;
        load();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, key, load]);

  useEffect(() => {
    if (h && !document.hidden) document.title = `${h.title} | Raven - By RelayLabs`;
  }, [h]);

  if (!key) {
    return (
      <div className="narrow empty">
        <Perch variant="lost" />
        <h1 style={{ fontSize: 28, marginTop: 16 }}>This browser doesn't hold the sender key</h1>
        <p className="muted">Open your private sender link from the device you created it on, or view the public page.</p>
        <Link className="btn btn-ghost" to={`/t/${slug}`}>Open public page</Link>
      </div>
    );
  }
  if (error && !h) {
    return (
      <div className="narrow empty">
        <Perch variant="lost" />
        <h1 style={{ fontSize: 28, marginTop: 16 }}>Can't open this handoff</h1>
        <p className="muted">{error}</p>
        <button className="link-btn" onClick={() => { forgetHandoff(slug); navigate("/sent"); }}>Remove it from my list</button>
      </div>
    );
  }
  if (!h) return <Spinner />;

  const link = shareUrl(slug);
  const done = h.state === "done";
  const due = dueInfo(h.due_at, done);
  const from = h.sender_name ? ` from ${h.sender_name}` : "";
  const shareText = `Hi ${h.receiver_name}, here's a task${from}: “${h.title}”${h.due_at ? `, due ${formatDue(h.due_at)}` : ""}. Tap to update me (no signup): ${link}`;
  const nudgeText = `Hi ${h.receiver_name}, quick check on “${h.title}”. One tap to update me: ${link}`;
  const support = pushSupport();

  async function save(v: HandoffFormValues) {
    setBusy(true);
    try {
      setH(await updateHandoff(slug, key!, v));
      setEditing(false);
      toast.show("Saved");
    } catch (e) {
      toast.show((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive() {
    if (!h) return;
    setBusy(true);
    try {
      setH(await setArchived(slug, key!, !h.archived));
      toast.show(h.archived ? "Reopened" : "Closed. The link now shows it's closed.");
    } catch (e) {
      toast.show((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function togglePush() {
    try {
      if (pushOn) {
        await disablePush(slug, "sender");
        setPushOn(false);
        toast.show("Pings off for this handoff");
      } else {
        await enablePush(slug, "sender", key!);
        setPushOn(true);
        toast.show("You'll get a ping when something changes");
      }
    } catch (e) {
      toast.show((e as Error).message, true);
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: h!.title, text: shareText.replace(link, "").trim(), url: link });
    } catch {
      /* user cancelled */
    }
  }

  return (
    <div className="stack">
      {h.state === "sent" && !h.archived && (
        <section className="callout">
          <div className="eyebrow">{isNew ? "Handoff ready" : "Not opened yet"}</div>
          <h2 style={{ fontSize: 26, margin: "8px 0 6px" }}>Send this link to {h.receiver_name}</h2>
          <p style={{ margin: "0 0 16px", color: "#c9c3dd" }}>They tap one button to update you. No signup, no app.</p>
          <div className="share-box">
            <div className="share-url">{link.replace(/^https?:\/\//, "")}</div>
            <button className="btn btn-blue" onClick={async () => toast.show((await copyText(link)) ? "Link copied" : "Couldn't copy", false)}>
              <CopyIcon /> Copy
            </button>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <a className="btn btn-wa" href={whatsappHref(shareText)} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /> WhatsApp</a>
            {"share" in navigator && <button className="btn btn-ghost" onClick={nativeShare}><ShareIcon /> More</button>}
          </div>
        </section>
      )}

      <div className="split">
        <div className="stack">
          <section className={`card${flash ? " flash" : ""}`} key={flash}>
            <div className="status-hero">
              <BigState state={h.state} />
              <span className={`live${live ? "" : " off"}`} title={live ? "Updates appear here instantly" : "Connecting"}>
                <i /> {live ? "Live" : "Connecting"}
              </span>
            </div>
            <StateTrack state={h.state} />
            <hr className="divider" />
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              {h.sender_name ? `${h.sender_name} → ${h.receiver_name}` : `For ${h.receiver_name}`}
              {h.archived && " · Closed"}
            </div>
            <h1 className="handoff-title" style={{ fontSize: "clamp(24px, 4vw, 32px)" }}>{h.title}</h1>
            <div style={{ marginTop: 10 }}><Due iso={h.due_at} done={done} /></div>
            {h.details && <p className="details">{h.details}</p>}
            {h.state === "blocked" && (
              <div className="banner late" style={{ marginTop: 16, marginBottom: 0 }}>
                {h.receiver_name} is blocked. Check their note below, or message them.
              </div>
            )}
          </section>

          {editing ? (
            <section className="card">
              <h2 className="card-title">Edit handoff</h2>
              <HandoffForm
                initial={{ title: h.title, receiverName: h.receiver_name, dueAt: h.due_at ? new Date(h.due_at) : null, details: h.details ?? "", senderName: h.sender_name ?? "" }}
                submitLabel="Save changes"
                busy={busy}
                showSender={false}
                onSubmit={save}
                onCancel={() => setEditing(false)}
              />
            </section>
          ) : (
            <section className="card">
              <h2 className="card-title">Activity</h2>
              <Timeline handoff={h} />
            </section>
          )}
        </div>

        <aside className="stack">
          <section className="card">
            <h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><BellIcon /> Pings</h2>
            {support === "supported" ? (
              <>
                <p className="muted" style={{ margin: "0 0 12px", fontSize: 14 }}>
                  {pushOn ? "On for this device. You'll hear from Raven only when something changes." : "Get a notification on this device when the status changes, even with Raven closed."}
                </p>
                <button className={`btn btn-sm ${pushOn ? "btn-ghost" : "btn-blue"}`} onClick={togglePush}>
                  {pushOn ? "Turn off" : "Ping me on changes"}
                </button>
              </>
            ) : support === "needs-install" ? (
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>On iPhone, tap Share then “Add to Home Screen”. Open Raven from there to turn on pings.</p>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>This browser can't receive pings. Keep this tab open and it updates live.</p>
            )}
          </section>

          {!h.archived && !done && (
            <section className="card">
              <h2 className="card-title">Nudge</h2>
              <p className="muted" style={{ margin: "0 0 12px", fontSize: 14 }}>
                {h.due_at
                  ? due?.tone === "late"
                    ? "It's past the deadline. Raven already sent a reminder if they turned them on."
                    : "If nothing moves before the deadline, Raven nudges them automatically. You can also nudge now."
                  : "No deadline set, so there's no automatic reminder. You can nudge by hand."}
              </p>
              <a className="btn btn-sm btn-wa" href={whatsappHref(nudgeText)} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /> Nudge on WhatsApp</a>
            </section>
          )}

          <section className="card links-card">
            <h2 className="card-title">Links</h2>
            <div className="label" style={{ marginBottom: 6 }}>Their link</div>
            <div className="share-box" style={{ marginBottom: 14 }}>
              <div className="share-url">{link.replace(/^https?:\/\//, "")}</div>
              <button className="btn btn-ghost btn-sm" aria-label="Copy their link" onClick={async () => toast.show((await copyText(link)) ? "Link copied" : "Couldn't copy")}><CopyIcon /></button>
            </div>
            <div className="label" style={{ marginBottom: 6 }}>Your private link</div>
            <p className="muted" style={{ fontSize: 13, margin: "0 0 8px" }}>Opens this sender view on another device. Don't share it.</p>
            <button className="btn btn-ghost btn-sm" onClick={async () => toast.show((await copyText(manageUrl(slug, key!))) ? "Private link copied" : "Couldn't copy")}>
              <CopyIcon /> Copy private link
            </button>
          </section>

          <section className="card">
            <div className="row" style={{ gap: 8 }}>
              {!editing && !h.archived && <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>}
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={toggleArchive}>{h.archived ? "Reopen" : "Close handoff"}</button>
              <Link className="btn btn-ghost btn-sm" to={`/t/${slug}`}>Their view</Link>
            </div>
          </section>
        </aside>
      </div>
      {toast.node}
    </div>
  );
}
