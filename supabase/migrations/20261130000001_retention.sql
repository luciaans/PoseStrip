create extension if not exists pg_cron;
select cron.schedule('posestrip-telemetry-retention', '23 3 * * *', $$
  delete from booth_private.events where received_at < now() - interval '30 days';
  delete from booth_private.ingest_budget where bucket < now() - interval '1 day';
$$);
