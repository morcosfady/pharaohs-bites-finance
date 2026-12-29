-- The passcode for the blue days lives here (one row). The owner changes it in the Kitchen Calendar tab;
-- create-order reads it for every order and the website only asks "is this code right?", so the code
-- itself is never in the website files. Capital letters, spaces and symbols do not matter.
create or replace function norm_passcode(p text) returns text language sql immutable set search_path = public as
$$ select lower(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create table if not exists day_passcode (
  id         smallint primary key default 1 check (id = 1),
  passcode   text not null check (passcode ~ '^[ -~]{3,40}$' and length(norm_passcode(passcode)) >= 3),
  updated_at timestamptz not null default now()
);
alter table day_passcode enable row level security;
revoke all on day_passcode from anon, authenticated;
grant select, update on day_passcode to authenticated;
drop policy if exists day_passcode_admin on day_passcode;
create policy day_passcode_admin on day_passcode for all to authenticated using (is_admin()) with check (is_admin());
insert into day_passcode (id, passcode) values (1, 'Merrychristmas') on conflict (id) do nothing;

create or replace function check_day_passcode(p_code text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from day_passcode where norm_passcode(passcode) = norm_passcode(left(p_code, 80))) $$;
revoke all on function check_day_passcode(text) from public;
grant execute on function check_day_passcode(text) to anon, authenticated, service_role;
