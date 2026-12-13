-- Sparks: send the monthsary push at 12:00 midnight Malaysia time (16:00 UTC the day before).
-- Before running: replace YOUR-PROJECT-REF and YOUR-CRON-SECRET (the same value you saved as the
-- CRON_SECRET Edge Function secret). The function itself checks whether today is the monthsary.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('sparks-monthsary') where exists (select 1 from cron.job where jobname = 'sparks-monthsary');

select cron.schedule(
  'sparks-monthsary',
  '0 16 * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/monthsary',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
    body := '{}'::jsonb
  );
  $$
);
