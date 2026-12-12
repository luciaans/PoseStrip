begin;
do $$
declare
  session uuid := gen_random_uuid();
  attempt uuid := gen_random_uuid();
  event uuid := gen_random_uuid();
  body jsonb := jsonb_build_object(
    'event_id', event, 'session_id', session, 'campaign_id', 'synthetic-report',
    'event_name', 'session_started', 'device_class', 'desktop'
  );
  report jsonb;
begin
  -- A duplicate race can return the only reserved hit in a minute bucket.
  insert into booth_private.ingest_budget (bucket, hits)
  values (date_trunc('minute', now()) - interval '1 minute', 1);
  update booth_private.ingest_budget set hits = hits - 1
  where bucket = date_trunc('minute', now()) - interval '1 minute';

  if has_function_privilege('anon', 'public.ingest_booth_event(jsonb,text)', 'execute')
    or has_function_privilege('authenticated', 'public.booth_aggregate_report(text,timestamptz,timestamptz)', 'execute') then
    raise exception 'public role can execute a restricted function';
  end if;
  if public.ingest_booth_event(body) <> 'accepted' or public.ingest_booth_event(body) <> 'duplicate' then
    raise exception 'duplicate event was not detected';
  end if;
  perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid(), 'attempt_id', attempt, 'event_name', 'export_attempted'));
  perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid(), 'attempt_id', attempt, 'event_name', 'export_completed'));
  perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid(), 'attempt_id', attempt, 'event_name', 'export_completed'));
  perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid(), 'event_name', 'cta_clicked'));
  perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid(), 'session_id', gen_random_uuid(), 'event_name', 'cta_clicked'));
  report := public.booth_aggregate_report('synthetic-report', now() - interval '1 hour', now() + interval '1 minute');
  if (report->>'sessions')::int <> 1 or (report->>'sessions_exported')::int <> 1
    or (report->>'export_attempts')::int <> 1 or (report->>'exports_completed')::int <> 1
    or (report->>'cta_clicks')::int <> 1 then
    raise exception 'incorrect aggregation';
  end if;

  for counter in 1..100 loop
    perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid()), 'flood');
  end loop;
  if public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid()), 'flood') <> 'limited' then
    raise exception 'source budget was not enforced';
  end if;

  for counter in 1..134 loop
    perform public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid()), 'spread-' || counter);
  end loop;
  if public.ingest_booth_event(body || jsonb_build_object('event_id', gen_random_uuid()), 'extra') <> 'limited' then
    raise exception 'budget was not enforced';
  end if;
end;
$$;
rollback;
