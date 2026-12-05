import { supabase } from "./supabase";
import type { Handoff, HandoffState, HandoffSummary } from "./types";

export class ApiError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const friendly =
      error.code === "P0002" ? "We couldn't find this handoff. Check the link." :
      error.code === "55000" ? "The sender closed this handoff." :
      error.message?.includes("Failed to fetch") ? "You seem to be offline. Try again in a moment." :
      error.message || "Something went wrong.";
    throw new ApiError(friendly, error.code);
  }
  return data as T;
}

export function createHandoff(input: {
  title: string;
  receiverName: string;
  dueAt: Date | null;
  details?: string;
  senderName?: string;
}) {
  return rpc<{ slug: string; sender_key: string }>("raven_create_handoff", {
    p_title: input.title,
    p_receiver_name: input.receiverName,
    p_due_at: input.dueAt ? input.dueAt.toISOString() : null,
    p_details: input.details || null,
    p_sender_name: input.senderName || null,
  });
}

export async function getHandoff(slug: string) {
  const data = await rpc<Handoff | null>("raven_get_handoff", { p_slug: slug });
  if (!data) throw new ApiError("We couldn't find this handoff. Check the link.", "P0002");
  return data;
}

export function getHandoffAsSender(slug: string, key: string) {
  return rpc<Handoff>("raven_get_handoff_as_sender", { p_slug: slug, p_key: key });
}

export function listAsSender(items: { slug: string; key: string }[]) {
  if (items.length === 0) return Promise.resolve([] as HandoffSummary[]);
  return rpc<HandoffSummary[]>("raven_list_as_sender", { p_items: items });
}

export function updateHandoff(slug: string, key: string, input: {
  title: string;
  receiverName: string;
  dueAt: Date | null;
  details?: string;
}) {
  return rpc<Handoff>("raven_update_handoff", {
    p_slug: slug,
    p_key: key,
    p_title: input.title,
    p_receiver_name: input.receiverName,
    p_due_at: input.dueAt ? input.dueAt.toISOString() : null,
    p_details: input.details || null,
  });
}

export function setArchived(slug: string, key: string, archived: boolean) {
  return rpc<Handoff>("raven_set_archived", { p_slug: slug, p_key: key, p_archived: archived });
}

export function setState(slug: string, input: {
  state?: HandoffState | null;
  note?: string;
  file?: { path: string; name: string; size: number } | null;
}) {
  return rpc<Handoff>("raven_set_state", {
    p_slug: slug,
    p_state: input.state ?? null,
    p_note: input.note || null,
    p_file_path: input.file?.path ?? null,
    p_file_name: input.file?.name ?? null,
    p_file_size: input.file?.size ?? null,
  });
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const BUCKET = "raven-files";

export async function uploadFile(slug: string, file: File) {
  if (file.size > MAX_FILE_BYTES) throw new ApiError("Files can be up to 10 MB.");
  const safe = file.name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "-").slice(-120) || "file";
  const path = `${slug}/${crypto.randomUUID()}/${safe}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw new ApiError("The file didn't upload. Try a smaller file or try again.");
  return { path, name: file.name.slice(0, 200), size: file.size };
}

export function fileUrl(path: string) {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Live updates: the database broadcasts on `handoff:<slug>` after every change. */
export function watchHandoff(slug: string, onChange: () => void) {
  const channel = supabase
    .channel(`handoff:${slug}`)
    .on("broadcast", { event: "changed" }, () => onChange())
    .subscribe((status) => {
      // Catch up on anything missed while (re)connecting.
      if (status === "SUBSCRIBED") onChange();
    });
  return () => {
    supabase.removeChannel(channel);
  };
}
