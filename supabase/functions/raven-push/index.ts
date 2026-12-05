// raven-push: sends Web Push notifications for one handoff event.
//
// Called by the raven_on_event trigger (pg_net) with { event_id }. The body is
// not trusted: raven_claim_push marks the event as pushed exactly once and
// returns the data, so a stray call can at most send a notification that was
// due anyway. Deployed with verify_jwt = false for that reason.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type State = "sent" | "got_it" | "in_progress" | "blocked" | "done";

const STATE_LABEL: Record<State, string> = {
  sent: "Sent",
  got_it: "Got it",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

interface Sub {
  id: number;
  role: "sender" | "receiver";
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface Claim {
  event: { id: number; kind: string; state: State | null; note: string | null; file_name: string | null };
  handoff: {
    slug: string;
    title: string;
    receiver_name: string;
    sender_name: string | null;
    due_at: string | null;
    state: State;
  };
  app_url: string | null;
  subscriptions: Sub[];
}

interface Message {
  title: string;
  body: string;
  url: string;
  tag: string;
}

function relativeDue(dueAt: string | null): string {
  if (!dueAt) return "";
  const ms = new Date(dueAt).getTime() - Date.now();
  const abs = Math.abs(ms);
  const h = Math.round(abs / 3_600_000);
  const d = Math.round(abs / 86_400_000);
  const span = abs < 3_600_000 ? "under an hour" : h < 36 ? `${h} hour${h === 1 ? "" : "s"}` : `${d} days`;
  return ms >= 0 ? `due in ${span}` : `${span} overdue`;
}

function clip(text: string, n: number): string {
  return text.length > n ? text.slice(0, n - 1) + "…" : text;
}

function messagesFor(c: Claim): { sender?: Message; receiver?: Message } {
  const app = (c.app_url ?? "").replace(/\/$/, "");
  const h = c.handoff;
  const e = c.event;
  const receiverUrl = `${app}/t/${h.slug}`;
  const senderUrl = `${app}/t/${h.slug}/manage`;
  const from = h.sender_name || "the sender";
  const tag = `raven-${h.slug}`;

  if (e.kind === "state" || e.kind === "note") {
    const head = e.kind === "state" && e.state ? STATE_LABEL[e.state] : "New note";
    const extra = e.note ? `“${clip(e.note, 140)}”` : e.file_name ? `Attached ${e.file_name}` : "";
    return {
      sender: {
        title: `${h.receiver_name}: ${head}`,
        body: extra ? `${h.title}\n${extra}` : h.title,
        url: senderUrl,
        tag,
      },
    };
  }

  if (e.kind === "reminder") {
    return {
      receiver: {
        title: `Gentle nudge: ${clip(h.title, 60)}`,
        body: `It's ${relativeDue(h.due_at)}. One tap lets ${from} know where it stands.`,
        url: receiverUrl,
        tag,
      },
      sender: {
        title: `Raven nudged ${h.receiver_name}`,
        body: `“${clip(h.title, 80)}” hasn't moved and is ${relativeDue(h.due_at)}.`,
        url: senderUrl,
        tag,
      },
    };
  }

  if (e.kind === "overdue") {
    return {
      receiver: {
        title: `${clip(h.title, 60)} is past its deadline`,
        body: `No stress. One tap tells ${from} where it stands.`,
        url: receiverUrl,
        tag,
      },
      sender: {
        title: `Overdue: ${clip(h.title, 60)}`,
        body: `${h.receiver_name}'s last status: ${STATE_LABEL[h.state]}.`,
        url: senderUrl,
        tag,
      },
    };
  }

  return {};
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let eventId: number;
  try {
    const body = await req.json();
    eventId = Number(body?.event_id);
    if (!Number.isSafeInteger(eventId) || eventId <= 0) throw new Error("bad id");
  } catch {
    return Response.json({ error: "event_id required" }, { status: 400 });
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: claim, error } = await db.rpc("raven_claim_push", { p_event_id: eventId });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!claim) return Response.json({ sent: 0, reason: "already handled" });

  const c = claim as Claim;
  const msgs = messagesFor(c);
  const targets = c.subscriptions.filter((s) => msgs[s.role]);
  if (targets.length === 0) return Response.json({ sent: 0 });

  const { data: vapid, error: vErr } = await db.rpc("raven_vapid");
  if (vErr || !vapid?.vapid_public_key || !vapid?.vapid_private_key) {
    return Response.json({ error: "VAPID keys missing" }, { status: 500 });
  }
  webpush.setVapidDetails(
    vapid.vapid_subject || "mailto:hello@example.com",
    vapid.vapid_public_key,
    vapid.vapid_private_key,
  );

  const gone: number[] = [];
  let sent = 0;
  await Promise.all(
    targets.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(msgs[s.role]),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.id);
        else console.error("push failed", s.id, code, (err as Error).message);
      }
    }),
  );

  if (gone.length) await db.rpc("raven_drop_push", { p_ids: gone });
  return Response.json({ sent, removed: gone.length });
});
