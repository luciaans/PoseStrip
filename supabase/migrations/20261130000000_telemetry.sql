create schema if not exists booth_private;
revoke all on schema booth_private from public, anon, authenticated;

create table booth_private.events (
  event_id uuid primary key,
  session_id uuid not null,
  event_name text not null check (event_name in (
    'booth_opened', 'session_started', 'camera_permission_granted', 'camera_permission_denied',
    'upload_fallback_used', 'capture_completed', 'composition_completed', 'export_attempted',
    'export_completed', 'download_requested', 'share_requested', 'cta_clicked', 'session_error'
  )),
  campaign_id text not null check (length(campaign_id) <= 64),
  attempt_id uuid,
  device_class text not null check (device_class in ('mobile', 'desktop')),
  error_code text check (error_code in ('camera', 'upload', 'export')),
  received_at timestamptz not null default now()
);
alter table booth_private.events enable row level security;
create index events_campaign_received on booth_private.events (campaign_id, received_at);
create index events_received on booth_private.events (received_at);
create index events_campaign_session on booth_private.events (campaign_id, session_id);

create table booth_private.ingest_budget (
  bucket timestamptz primary key,
  hits integer not null check (hits between 1 and 240)
);
alter table booth_private.ingest_budget enable row level security;

create or replace function public.ingest_booth_event(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  event uuid := (p->>'event_id')::uuid;
  minute_bucket timestamptz := date_trunc('minute', now());
begin
  if exists (select 1 from booth_private.events where event_id = event) then return 'duplicate'; end if;
  insert into booth_private.ingest_budget (bucket, hits) values (minute_bucket, 1)
  on conflict (bucket) do update set hits = booth_private.ingest_budget.hits + 1
    where booth_private.ingest_budget.hits < 240;
  if not found then return 'limited'; end if;

  insert into booth_private.events (event_id, session_id, campaign_id, event_name, attempt_id, device_class, error_code)
  values (event, (p->>'session_id')::uuid, p->>'campaign_id', p->>'event_name', (p->>'attempt_id')::uuid,
    p->>'device_class', p->>'error_code')
  on conflict (event_id) do nothing;

  if found then return 'accepted'; end if;
  update booth_private.ingest_budget set hits = hits - 1 where bucket = minute_bucket;
  return 'duplicate';
end;
$$;
revoke all on function public.ingest_booth_event(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_booth_event(jsonb) to service_role;

create or replace function public.booth_aggregate_report(p_campaign text, p_start timestamptz, p_end timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
  with cohort as (
    select session_id, min(received_at) as started_at
    from booth_private.events
    where campaign_id = p_campaign and event_name = 'session_started'
    group by session_id
    having min(received_at) >= p_start and min(received_at) < p_end
  ),
  events as (
    select e.* from booth_private.events e join cohort c using (session_id)
    where e.campaign_id = p_campaign and e.received_at >= p_start
      and e.received_at <= c.started_at + interval '24 hours'
  ),
  attempts as (
    select session_id, attempt_id,
      bool_or(event_name = 'export_completed') as completed
    from events
    where attempt_id is not null and event_name in ('export_attempted', 'export_completed')
    group by session_id, attempt_id
    having bool_or(event_name = 'export_attempted')
  )
  select jsonb_build_object(
    'campaign', p_campaign, 'cohort_from', p_start, 'cohort_until', p_end,
    'sessions', (select count(*) from cohort),
    'sessions_exported', (select count(distinct session_id) from attempts where completed),
    'export_attempts', (select count(*) from attempts),
    'exports_completed', (select count(*) from attempts where completed),
    'errors', (select count(*) from events where event_name in ('session_error', 'camera_permission_denied')),
    'cta_clicks', (select count(*) from events where event_name = 'cta_clicked'),
    'limitations', 'Opt-in telemetry only. Missingness is unknown. Recent cohorts may still be active. Clicks do not verify external actions.'
  ) where p_end > p_start and p_end - p_start <= interval '30 days';
$$;
revoke all on function public.booth_aggregate_report(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_aggregate_report(text, timestamptz, timestamptz) to service_role;
