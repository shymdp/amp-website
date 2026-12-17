-- AMP built-in booking calendar (run after schema.sql)

create table if not exists public.booking_settings (
  id int primary key default 1 check (id = 1),
  timezone text not null default 'Asia/Manila',
  days int[] not null default '{1,2,3,4,5}',
  start_time time not null default '09:00',
  end_time time not null default '18:00',
  slot_minutes int not null default 30 check (slot_minutes between 15 and 120),
  min_notice_hours int not null default 12,
  max_days_ahead int not null default 30,
  meeting_link text,
  updated_at timestamptz not null default now()
);
insert into public.booking_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.blocked_dates (
  day date primary key,
  note text
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  start_at timestamptz not null,
  end_at timestamptz not null,
  firstname text, lastname text, email text not null, company text, country text,
  visitor_tz text,
  request_id uuid references public.client_requests(id) on delete set null,
  status text not null default 'Confirmed' check (status in ('Confirmed','Completed','No-show','Cancelled')),
  admin_notes text
);
create unique index if not exists bookings_slot_unique on public.bookings (start_at) where status <> 'Cancelled';

alter table public.booking_settings enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.bookings enable row level security;
drop policy if exists "settings admin" on public.booking_settings;
create policy "settings admin" on public.booking_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "blocked admin" on public.blocked_dates;
create policy "blocked admin" on public.blocked_dates for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "bookings admin" on public.bookings;
create policy "bookings admin" on public.bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "bookings read own" on public.bookings;
create policy "bookings read own" on public.bookings for select to authenticated using (lower(email) = public.my_email());

-- What the public calendar needs: hours, blocked days and taken start times only (no names, no emails)
create or replace function public.booking_availability()
returns jsonb language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
    'timezone', s.timezone, 'days', s.days,
    'start_time', to_char(s.start_time, 'HH24:MI'), 'end_time', to_char(s.end_time, 'HH24:MI'),
    'slot_minutes', s.slot_minutes, 'min_notice_hours', s.min_notice_hours, 'max_days_ahead', s.max_days_ahead,
    'blocked', coalesce((select jsonb_agg(day) from blocked_dates where day >= current_date), '[]'::jsonb),
    'taken', coalesce((select jsonb_agg(start_at) from bookings where status <> 'Cancelled' and start_at >= now()), '[]'::jsonb)
  ) from booking_settings s where s.id = 1;
$fn$;

-- Books a slot after checking it against the rules; also saves the match answers as a hiring request
create or replace function public.book_consult(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  s booking_settings;
  st timestamptz := (p->>'start_at')::timestamptz;
  loc timestamp;
  req uuid;
  bid uuid;
  em text := lower(trim(coalesce(p->>'email', '')));
begin
  select * into s from booking_settings where id = 1;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('error', 'Please enter a valid email.'); end if;
  if st is null then return jsonb_build_object('error', 'Please pick a time.'); end if;
  loc := st at time zone s.timezone;
  if st < now() + make_interval(hours => s.min_notice_hours) or st > now() + make_interval(days => s.max_days_ahead)
     or not (extract(isodow from loc)::int = any (s.days))
     or loc::time < s.start_time or loc::time + make_interval(mins => s.slot_minutes) > s.end_time
     or (extract(epoch from (loc::time - s.start_time))::int % (s.slot_minutes * 60)) <> 0
     or exists (select 1 from blocked_dates where day = loc::date)
  then return jsonb_build_object('error', 'That time is not available. Please pick another.'); end if;
  if (select count(*) from bookings where lower(email) = em and status = 'Confirmed' and start_at > now()) >= 2 then
    return jsonb_build_object('error', 'You already have a call booked with us. Check your calendar or email hello@ampstudioco.com to change it.');
  end if;

  insert into client_requests (firstname, lastname, email, company, country, role_needed, hires_needed, work_hours, start_timing, package_interest, details)
  values (left(p->>'firstname', 80), left(p->>'lastname', 80), em, left(p->>'company', 120), left(p->>'country', 80),
          left(p->>'role_needed', 80), left(p->>'hires_needed', 20), left(p->>'work_hours', 60), left(p->>'start_timing', 60),
          left(p->>'package_interest', 60), left(p->>'details', 2000))
  returning id into req;

  begin
    insert into bookings (start_at, end_at, firstname, lastname, email, company, country, visitor_tz, request_id)
    values (st, st + make_interval(mins => s.slot_minutes), left(p->>'firstname', 80), left(p->>'lastname', 80), em,
            left(p->>'company', 120), left(p->>'country', 80), left(p->>'visitor_tz', 60), req)
    returning id into bid;
  exception when unique_violation then
    delete from client_requests where id = req;
    return jsonb_build_object('error', 'Someone just booked that time. Please pick another.');
  end;

  return jsonb_build_object('id', bid, 'start_at', st, 'end_at', st + make_interval(mins => s.slot_minutes), 'meeting_link', s.meeting_link);
end;
$fn$;

revoke all on function public.booking_availability() from public;
revoke all on function public.book_consult(jsonb) from public;
grant execute on function public.booking_availability() to anon, authenticated;
grant execute on function public.book_consult(jsonb) to anon, authenticated;
