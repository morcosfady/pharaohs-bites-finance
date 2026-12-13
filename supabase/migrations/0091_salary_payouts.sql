-- Salary tab: money actually paid out to Fady / Howaida (their share of the profit).
create table if not exists salary_payouts (
  id          uuid primary key default gen_random_uuid(),
  person      text not null check (person in ('fady', 'howaida')),
  amount      numeric(12,2) not null check (amount > 0),
  paid_on     date not null default current_date,
  note        text not null default '',
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index if not exists salary_payouts_person_idx on salary_payouts (person, paid_on desc);
alter table salary_payouts enable row level security;
drop policy if exists all_admin on salary_payouts;
create policy all_admin on salary_payouts for all to authenticated using (is_admin()) with check (is_admin());
revoke all on salary_payouts from anon;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'salary_payouts') then
    alter publication supabase_realtime add table public.salary_payouts;
  end if;
end $$;
