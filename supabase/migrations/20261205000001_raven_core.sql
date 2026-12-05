-- Raven core schema
-- One task, one link. The receiver never needs an account: every write goes
-- through SECURITY DEFINER functions that check the unguessable slug (receiver)
-- or the hashed sender key (sender). Tables are closed to anon/authenticated.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types and tables
-- ---------------------------------------------------------------------------

create type public.handoff_state as enum ('sent', 'got_it', 'in_progress', 'blocked', 'done');

create table public.handoffs (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique,
  sender_key_hash   text not null,
  title             text not null check (char_length(btrim(title)) between 1 and 140),
  details           text check (details is null or char_length(details) <= 2000),
  sender_name       text check (sender_name is null or char_length(sender_name) <= 60),
  receiver_name     text not null check (char_length(btrim(receiver_name)) between 1 and 60),
  due_at            timestamptz,
  state             public.handoff_state not null default 'sent',
  state_changed_at  timestamptz not null default now(),
  last_receiver_at  timestamptz,
  reminder_sent_at  timestamptz,
  overdue_sent_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz
);

create index handoffs_reminder_idx on public.handoffs (due_at)
  where archived_at is null and state <> 'done';

create table public.handoff_events (
  id          bigint generated always as identity primary key,
  handoff_id  uuid not null references public.handoffs (id) on delete cascade,
  kind        text not null check (kind in ('created', 'state', 'note', 'edited', 'reminder', 'overdue', 'archived', 'reopened')),
  actor       text not null check (actor in ('sender', 'receiver', 'system')),
  state       public.handoff_state,
  note        text check (note is null or char_length(note) <= 500),
  file_path   text,
  file_name   text check (file_name is null or char_length(file_name) <= 200),
  file_size   integer check (file_size is null or file_size between 0 and 10485760),
  pushed_at   timestamptz,
  created_at  timestamptz not null default now()
);

create index handoff_events_handoff_idx on public.handoff_events (handoff_id, created_at);

create table public.push_subscriptions (
  id          bigint generated always as identity primary key,
  handoff_id  uuid not null references public.handoffs (id) on delete cascade,
  role        text not null check (role in ('sender', 'receiver')),
  endpoint    text not null check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  created_at  timestamptz not null default now(),
  unique (handoff_id, role, endpoint)
);

create index push_subscriptions_handoff_idx on public.push_subscriptions (handoff_id, role);

-- Server-side settings (VAPID keys, function URL). Never exposed to clients.
create table public.raven_config (
  key   text primary key,
  value text not null
);

alter table public.handoffs           enable row level security;
alter table public.handoff_events     enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.raven_config       enable row level security;

revoke all on public.handoffs, public.handoff_events, public.push_subscriptions, public.raven_config
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.raven_random_token(p_len integer)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(p_len);
  out text := '';
begin
  for i in 0 .. p_len - 1 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return out;
end;
$$;

create or replace function public.raven_hash(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p_value, 'sha256'), 'hex');
$$;

-- Public, receiver-safe view of one handoff as JSON (no secrets).
create or replace function public.raven_handoff_json(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'slug',          h.slug,
    'title',         h.title,
    'details',       h.details,
    'sender_name',   h.sender_name,
    'receiver_name', h.receiver_name,
    'due_at',        h.due_at,
    'state',         h.state,
    'state_changed_at', h.state_changed_at,
    'last_receiver_at', h.last_receiver_at,
    'created_at',    h.created_at,
    'archived',      h.archived_at is not null,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'actor', e.actor, 'state', e.state,
        'note', e.note, 'file_path', e.file_path, 'file_name', e.file_name,
        'file_size', e.file_size, 'created_at', e.created_at
      ) order by e.created_at, e.id)
      from public.handoff_events e
      where e.handoff_id = h.id
    ), '[]'::jsonb)
  )
  from public.handoffs h
  where h.id = p_id;
$$;

create or replace function public.raven_sender_handoff_id(p_slug text, p_key text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id
  from public.handoffs
  where slug = p_slug
    and sender_key_hash = public.raven_hash(coalesce(p_key, ''));
  if v_id is null then
    raise exception 'Handoff not found or key is wrong' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sender API
-- ---------------------------------------------------------------------------

create or replace function public.raven_create_handoff(
  p_title text,
  p_receiver_name text,
  p_due_at timestamptz default null,
  p_details text default null,
  p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_key  text := public.raven_random_token(32);
  v_id   uuid;
begin
  if p_due_at is not null and p_due_at < now() - interval '1 day' then
    raise exception 'Deadline is in the past' using errcode = '22023';
  end if;

  loop
    v_slug := public.raven_random_token(10);
    exit when not exists (select 1 from public.handoffs where slug = v_slug);
  end loop;

  insert into public.handoffs (slug, sender_key_hash, title, details, sender_name, receiver_name, due_at)
  values (
    v_slug,
    public.raven_hash(v_key),
    btrim(p_title),
    nullif(btrim(coalesce(p_details, '')), ''),
    nullif(btrim(coalesce(p_sender_name, '')), ''),
    btrim(p_receiver_name),
    p_due_at
  )
  returning id into v_id;

  insert into public.handoff_events (handoff_id, kind, actor, state)
  values (v_id, 'created', 'sender', 'sent');

  return jsonb_build_object('slug', v_slug, 'sender_key', v_key);
end;
$$;

create or replace function public.raven_get_handoff_as_sender(p_slug text, p_key text)
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_id uuid := public.raven_sender_handoff_id(p_slug, p_key);
begin
  return public.raven_handoff_json(v_id)
    || jsonb_build_object(
         'is_sender', true,
         'sender_push_count', (select count(*) from public.push_subscriptions where handoff_id = v_id and role = 'sender'),
         'receiver_push_count', (select count(*) from public.push_subscriptions where handoff_id = v_id and role = 'receiver')
       );
end;
$$;

-- Summaries for the sender's "Sent" list. p_items: [{"slug": "...", "key": "..."}]
create or replace function public.raven_list_as_sender(p_items jsonb)
returns jsonb
language sql
security definer
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', h.slug, 'title', h.title, 'receiver_name', h.receiver_name,
    'due_at', h.due_at, 'state', h.state, 'state_changed_at', h.state_changed_at,
    'created_at', h.created_at, 'archived', h.archived_at is not null
  ) order by h.created_at desc), '[]'::jsonb)
  from jsonb_to_recordset(
         case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end
       ) as i(slug text, key text)
  join public.handoffs h
    on h.slug = i.slug
   and h.sender_key_hash = public.raven_hash(coalesce(i.key, ''))
  where (select jsonb_array_length(p_items)) <= 500;
$$;

create or replace function public.raven_update_handoff(
  p_slug text,
  p_key text,
  p_title text,
  p_receiver_name text,
  p_due_at timestamptz,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := public.raven_sender_handoff_id(p_slug, p_key);
  v_old_due timestamptz;
begin
  select due_at into v_old_due from public.handoffs where id = v_id;

  update public.handoffs
     set title = btrim(p_title),
         receiver_name = btrim(p_receiver_name),
         details = nullif(btrim(coalesce(p_details, '')), ''),
         due_at = p_due_at,
         -- a new deadline earns a fresh reminder
         reminder_sent_at = case when p_due_at is distinct from v_old_due then null else reminder_sent_at end,
         overdue_sent_at  = case when p_due_at is distinct from v_old_due then null else overdue_sent_at end,
         updated_at = now()
   where id = v_id;

  insert into public.handoff_events (handoff_id, kind, actor)
  values (v_id, 'edited', 'sender');

  return public.raven_get_handoff_as_sender(p_slug, p_key);
end;
$$;

create or replace function public.raven_set_archived(p_slug text, p_key text, p_archived boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := public.raven_sender_handoff_id(p_slug, p_key);
  v_was boolean;
begin
  select archived_at is not null into v_was from public.handoffs where id = v_id;
  if v_was is distinct from p_archived then
    update public.handoffs
       set archived_at = case when p_archived then now() else null end,
           updated_at = now()
     where id = v_id;
    insert into public.handoff_events (handoff_id, kind, actor)
    values (v_id, case when p_archived then 'archived' else 'reopened' end, 'sender');
  end if;
  return public.raven_get_handoff_as_sender(p_slug, p_key);
end;
$$;

-- ---------------------------------------------------------------------------
-- Receiver API (anyone holding the link)
-- ---------------------------------------------------------------------------

create or replace function public.raven_get_handoff(p_slug text)
returns jsonb
language sql
security definer
stable
set search_path = ''
as $$
  select public.raven_handoff_json(h.id)
  from public.handoffs h
  where h.slug = p_slug;
$$;

create or replace function public.raven_set_state(
  p_slug text,
  p_state public.handoff_state default null,
  p_note text default null,
  p_file_path text default null,
  p_file_name text default null,
  p_file_size integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.handoffs;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_changed boolean;
begin
  select * into h from public.handoffs where slug = p_slug for update;
  if h.id is null then
    raise exception 'Handoff not found' using errcode = 'P0002';
  end if;
  if h.archived_at is not null then
    raise exception 'This handoff was closed by the sender' using errcode = '55000';
  end if;
  if p_state = 'sent' then
    raise exception 'Invalid state' using errcode = '22023';
  end if;
  if p_file_path is not null and p_file_path not like (p_slug || '/%') then
    raise exception 'Invalid file' using errcode = '22023';
  end if;

  v_changed := p_state is not null and p_state <> h.state;

  if not v_changed and v_note is null and p_file_path is null then
    -- Nothing new: a repeat tap on the current state is a no-op.
    return public.raven_handoff_json(h.id);
  end if;

  if v_changed then
    update public.handoffs
       set state = p_state, state_changed_at = now(), last_receiver_at = now(), updated_at = now()
     where id = h.id;
  else
    update public.handoffs
       set last_receiver_at = now(), updated_at = now()
     where id = h.id;
  end if;

  insert into public.handoff_events (handoff_id, kind, actor, state, note, file_path, file_name, file_size)
  values (
    h.id,
    case when v_changed then 'state' else 'note' end,
    'receiver',
    case when v_changed then p_state else h.state end,
    v_note,
    p_file_path,
    left(p_file_name, 200),
    p_file_size
  );

  return public.raven_handoff_json(h.id);
end;
$$;

-- Used by the storage policy: files may only be uploaded under an open handoff's slug.
create or replace function public.raven_slug_accepts_files(p_slug text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.handoffs
    where slug = p_slug and archived_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- Push subscriptions
-- ---------------------------------------------------------------------------

create or replace function public.raven_save_push(
  p_slug text,
  p_role text,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_key text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_role = 'sender' then
    v_id := public.raven_sender_handoff_id(p_slug, p_key);
  elsif p_role = 'receiver' then
    select id into v_id from public.handoffs where slug = p_slug;
  else
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  if v_id is null then
    raise exception 'Handoff not found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.push_subscriptions where handoff_id = v_id) >= 20 then
    raise exception 'Too many devices for this handoff' using errcode = '54000';
  end if;

  insert into public.push_subscriptions (handoff_id, role, endpoint, p256dh, auth)
  values (v_id, p_role, p_endpoint, p_p256dh, p_auth)
  on conflict (handoff_id, role, endpoint)
  do update set p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end;
$$;

create or replace function public.raven_remove_push(p_slug text, p_endpoint text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with d as (
    delete from public.push_subscriptions s
    using public.handoffs h
    where h.id = s.handoff_id and h.slug = p_slug and s.endpoint = p_endpoint
    returning 1
  )
  select exists (select 1 from d);
$$;

-- ---------------------------------------------------------------------------
-- Reminders: "if nothing moves before the deadline, nudge gently"
-- ---------------------------------------------------------------------------
-- Due-soon reminder: the handoff is open, not blocked (the sender owns that),
-- the deadline is within the lead window (24h, or half the handoff's lifetime
-- for short tasks, at least 1h), and the receiver has not touched it in that
-- window. Overdue: past the deadline, not done, once.

create or replace function public.raven_queue_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select h.id
    from public.handoffs h
    where h.archived_at is null
      and h.state not in ('done', 'blocked')
      and h.due_at is not null
      and h.reminder_sent_at is null
      and now() < h.due_at
      and now() >= h.due_at - greatest(interval '1 hour',
                                       least(interval '24 hours', (h.due_at - h.created_at) / 2))
      and coalesce(h.last_receiver_at, h.created_at)
            < h.due_at - greatest(interval '1 hour',
                                  least(interval '24 hours', (h.due_at - h.created_at) / 2))
    for update skip locked
  loop
    update public.handoffs set reminder_sent_at = now() where id = r.id;
    insert into public.handoff_events (handoff_id, kind, actor) values (r.id, 'reminder', 'system');
    n := n + 1;
  end loop;

  for r in
    select h.id
    from public.handoffs h
    where h.archived_at is null
      and h.state <> 'done'
      and h.due_at is not null
      and h.overdue_sent_at is null
      and now() >= h.due_at
      and now() < h.due_at + interval '7 days'
    for update skip locked
  loop
    update public.handoffs
       set overdue_sent_at = now(),
           reminder_sent_at = coalesce(reminder_sent_at, now())
     where id = r.id;
    insert into public.handoff_events (handoff_id, kind, actor) values (r.id, 'overdue', 'system');
    n := n + 1;
  end loop;

  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: only the RPC surface is callable from the browser
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.raven_create_handoff(text, text, timestamptz, text, text),
  public.raven_get_handoff_as_sender(text, text),
  public.raven_list_as_sender(jsonb),
  public.raven_update_handoff(text, text, text, text, timestamptz, text),
  public.raven_set_archived(text, text, boolean),
  public.raven_get_handoff(text),
  public.raven_set_state(text, public.handoff_state, text, text, text, integer),
  public.raven_slug_accepts_files(text),
  public.raven_save_push(text, text, text, text, text, text),
  public.raven_remove_push(text, text)
to anon, authenticated;
