-- Kitchen calendar: a day in closed_days is now either 'closed' (red, "Fully booked") or
-- 'passcode' (blue on the website, opens only with the passcode we send in our chats).
-- No row = open. The website (anon) reads day + kind; the private reason stays admin-only.
alter table closed_days add column if not exists kind text not null default 'closed';
alter table closed_days drop constraint if exists closed_days_kind_check;
alter table closed_days add constraint closed_days_kind_check check (kind in ('closed','passcode'));
grant select (kind) on closed_days to anon;
insert into closed_days (day, kind) values ('2026-12-23','passcode'),('2026-12-24','passcode'),('2026-12-25','passcode'),('2026-12-26','passcode'),('2026-12-27','passcode')
on conflict (day) do update set kind = 'passcode';
