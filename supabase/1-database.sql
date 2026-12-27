-- MubkyPay DEMO. Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.mubky_state (
  id int primary key,
  version bigint not null,
  data jsonb not null
);
-- Row level security with no policies: browsers cannot read or change this table.
-- Only the edge function (which holds the secret key inside Supabase) can.
alter table public.mubky_state enable row level security;
revoke all on public.mubky_state from anon, authenticated;
insert into public.mubky_state (id, version, data) values (1, 0, '{}'::jsonb) on conflict (id) do nothing;
