-- Who got which email campaign (one row per person, so nobody is emailed twice). Server only: RLS on, no policies.
-- Applied live 2026-12-31. The recipient rows were added by hand and are not in this file.
create table if not exists public.email_campaign_sends (
  campaign text not null, email text not null, first_name text not null,
  status text not null default 'queued', detail text, updated_at timestamptz not null default now(),
  primary key (campaign, email)
);
alter table public.email_campaign_sends enable row level security;
revoke all on public.email_campaign_sends from anon, authenticated;
