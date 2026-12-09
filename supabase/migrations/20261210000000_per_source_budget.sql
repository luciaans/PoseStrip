-- One client must not drain the shared budget. Every request counts against its
-- source, including replays, before any other work happens.
create table booth_private.ingest_source_budget (
  bucket timestamptz not null,
  source text not null check (length(source) <= 64),
  hits integer not null check (hits between 1 and 100),
  primary key (bucket, source)
);
alter table booth_private.ingest_source_budget enable row level security;

drop function public.ingest_booth_event(jsonb);
create function public.ingest_booth_event(p jsonb, p_source text default 'unknown')
returns text language plpgsql security definer set search_path = '' as $$
declare
  event uuid := (p->>'event_id')::uuid;
  minute_bucket timestamptz := pg_catalog.date_trunc('minute', pg_catalog.now());
begin
  insert into booth_private.ingest_source_budget (bucket, source, hits)
  values (minute_bucket, pg_catalog.left(p_source, 64), 1)
  on conflict (bucket, source) do update set hits = booth_private.ingest_source_budget.hits + 1
    where booth_private.ingest_source_budget.hits < 100;
  if not found then return 'limited'; end if;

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
revoke all on function public.ingest_booth_event(jsonb, text) from public, anon, authenticated;
grant execute on function public.ingest_booth_event(jsonb, text) to service_role;

select cron.unschedule('posestrip-telemetry-retention');
select cron.schedule('posestrip-telemetry-retention', '23 3 * * *', $$
  delete from booth_private.events where received_at < pg_catalog.now() - interval '30 days';
  delete from booth_private.ingest_budget where bucket < pg_catalog.now() - interval '1 day';
  delete from booth_private.ingest_source_budget where bucket < pg_catalog.now() - interval '1 day';
$$);
