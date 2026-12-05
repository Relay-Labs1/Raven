import { fileSize, timeAgo } from "../lib/format";
import { fileUrl } from "../lib/api";
import { STATES, type Handoff, type HandoffEvent } from "../lib/types";
import { FileIcon } from "./Icons";
import { useNow } from "./bits";

function describe(e: HandoffEvent, h: Handoff): string {
  const who = e.actor === "receiver" ? h.receiver_name : e.actor === "sender" ? h.sender_name || "Sender" : "Raven";
  switch (e.kind) {
    case "created": return `${h.sender_name || "Sender"} handed this to ${h.receiver_name}`;
    case "state": return `${who} marked it ${STATES[e.state ?? "sent"].label}`;
    case "note": return `${who} added ${e.note ? "a note" : "a file"}`;
    case "edited": return `${who} updated the details`;
    case "reminder": return `Raven sent ${h.receiver_name} a gentle reminder`;
    case "overdue": return `The deadline passed. Raven nudged ${h.receiver_name}`;
    case "archived": return `${who} closed this handoff`;
    case "reopened": return `${who} reopened this handoff`;
  }
}

export function Timeline({ handoff }: { handoff: Handoff }) {
  useNow(60_000);
  const events = [...handoff.events].reverse();
  return (
    <ol className="timeline">
      {events.map((e) => {
        const tone = e.kind === "state" && e.state ? STATES[e.state].tone : e.kind === "overdue" ? "blocked" : "sent";
        return (
          <li key={e.id}>
            <span className={`dot tone-${tone}`} style={{ background: "var(--paper)" }} />
            <div>
              <div className="what">{describe(e, handoff)}</div>
              <div className="when" title={new Date(e.created_at).toLocaleString()}>{timeAgo(e.created_at)}</div>
              {e.note && <div className="note">{e.note}</div>}
              {e.file_path && (
                <a className="file" href={fileUrl(e.file_path)} target="_blank" rel="noopener noreferrer">
                  <FileIcon />
                  <span>{e.file_name || "Attachment"}</span>
                  <small>{fileSize(e.file_size)}</small>
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
