-- Raven platform wiring: live updates (Realtime broadcast), push fan-out
-- (pg_net -> raven-push edge function), file uploads (Storage) and the
-- reminder schedule (pg_cron).

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Live updates + push fan-out on every new event
-- ---------------------------------------------------------------------------

create or replace function public.raven_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_fn_url text;
begin
  select slug into v_slug from public.handoffs where id = new.handoff_id;

  -- Everyone watching this link refetches. The payload holds no task data,
  -- so a public channel is safe; the slug itself is the secret.
  perform realtime.send(
    jsonb_build_object('event_id', new.id, 'kind', new.kind),
    'changed',
    'handoff:' || v_slug,
    false
  );

  if new.kind in ('state', 'note', 'reminder', 'overdue') then
    select value into v_fn_url from public.raven_config where key = 'functions_url';
    if v_fn_url is not null then
      perform net.http_post(
        url := v_fn_url || '/raven-push',
        body := jsonb_build_object('event_id', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json'),
        timeout_milliseconds := 10000
      );
    end if;
  end if;

  return new;
end;
$$;

create trigger raven_on_event
after insert on public.handoff_events
for each row execute function public.raven_on_event();

-- Called by the raven-push edge function (service role) to claim an event
-- exactly once and get everything it needs to send notifications.
create or replace function public.raven_claim_push(p_event_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.handoff_events;
  h public.handoffs;
begin
  update public.handoff_events
     set pushed_at = now()
   where id = p_event_id and pushed_at is null
  returning * into e;
  if e.id is null then
    return null;
  end if;
  select * into h from public.handoffs where id = e.handoff_id;

  return jsonb_build_object(
    'event', jsonb_build_object('id', e.id, 'kind', e.kind, 'state', e.state, 'note', e.note,
                                'file_name', e.file_name),
    'handoff', jsonb_build_object('slug', h.slug, 'title', h.title, 'receiver_name', h.receiver_name,
                                  'sender_name', h.sender_name, 'due_at', h.due_at, 'state', h.state),
    'app_url', (select value from public.raven_config where key = 'app_url'),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'role', s.role, 'endpoint', s.endpoint,
                                          'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s where s.handoff_id = h.id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.raven_drop_push(p_ids bigint[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where id = any (p_ids);
$$;

create or replace function public.raven_vapid()
returns jsonb
language sql
security definer
stable
set search_path = ''
as $$
  select jsonb_object_agg(key, value)
  from public.raven_config
  where key in ('vapid_public_key', 'vapid_private_key', 'vapid_subject');
$$;

revoke execute on function public.raven_on_event(), public.raven_claim_push(bigint),
  public.raven_drop_push(bigint[]), public.raven_vapid(), public.raven_queue_reminders()
  from public, anon, authenticated;
grant execute on function public.raven_claim_push(bigint), public.raven_drop_push(bigint[]),
  public.raven_vapid()
  to service_role;

-- ---------------------------------------------------------------------------
-- Files: a note can carry one file (10 MB). Public bucket, unguessable paths
-- (<slug>/<uuid>/<name>); uploads only into an open handoff's folder.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('raven-files', 'raven-files', true, 10485760)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

create policy "raven: upload into an open handoff"
on storage.objects for insert
to anon, authenticated
with check (
  bucket_id = 'raven-files'
  and public.raven_slug_accepts_files((storage.foldername(name))[1])
);

-- ---------------------------------------------------------------------------
-- Reminder schedule: every 10 minutes
-- ---------------------------------------------------------------------------

select cron.schedule('raven-reminders', '*/10 * * * *', $$select public.raven_queue_reminders()$$);
