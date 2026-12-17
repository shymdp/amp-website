-- AMP portal: invite-only accounts + time tracker (run after schema.sql, booking.sql, oauth.sql)

-- ---------- invite list ----------
create table if not exists public.portal_access (
  email text primary key,
  role text not null check (role in ('client','talent')),
  note text,
  created_at timestamptz not null default now()
);
alter table public.portal_access enable row level security;
drop policy if exists "access admin" on public.portal_access;
create policy "access admin" on public.portal_access for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Only invited emails (and the AMP admin) can create an account; the role comes from the invite
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if lower(new.email) in ('hello@ampstudioco.com') then
    r := 'admin';
  else
    select role into r from public.portal_access where email = lower(new.email);
    if r is null then
      raise exception 'AMP_NOT_INVITED';
    end if;
  end if;
  insert into public.profiles (id, email, role, full_name, company)
  values (new.id, lower(new.email), r, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.raw_user_meta_data ->> 'company')
  on conflict (id) do nothing;
  return new;
end; $$;

-- Lets the sign-in page say "not invited yet" before trying to create an account
create or replace function public.is_invited(e text)
returns boolean language sql stable security definer set search_path = public as $fn$
  select lower(trim(e)) = 'hello@ampstudioco.com' or exists (select 1 from portal_access where email = lower(trim(e)));
$fn$;
revoke all on function public.is_invited(text) from public;
grant execute on function public.is_invited(text) to anon, authenticated;

-- ---------- time tracker ----------
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  talent_id uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists time_entries_placement on public.time_entries (placement_id, started_at desc);
create unique index if not exists time_entries_one_open on public.time_entries (talent_id) where ended_at is null;
alter table public.time_entries enable row level security;
drop policy if exists "time admin" on public.time_entries;
create policy "time admin" on public.time_entries for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "time talent read" on public.time_entries;
create policy "time talent read" on public.time_entries for select to authenticated using (talent_id = auth.uid());
drop policy if exists "time client read" on public.time_entries;
create policy "time client read" on public.time_entries for select to authenticated
  using (exists (select 1 from public.placements p where p.id = placement_id and lower(p.client_email) = public.my_email()));

-- Clock in / out use the server clock, so times can't be typed in by hand
create or replace function public.clock_in(p_placement uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare pid uuid; eid uuid;
begin
  select id into pid from placements
   where id = p_placement and lower(talent_email) = public.my_email() and coalesce(health, '') <> 'Ended';
  if pid is null then return jsonb_build_object('error', 'This placement is not linked to your account. Message AMP support.'); end if;
  if exists (select 1 from time_entries where talent_id = auth.uid() and ended_at is null) then
    return jsonb_build_object('error', 'You are already clocked in.');
  end if;
  insert into time_entries (placement_id, talent_id, note) values (pid, auth.uid(), left(p_note, 500)) returning id into eid;
  return jsonb_build_object('id', eid);
end;
$fn$;

create or replace function public.clock_out(p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare eid uuid;
begin
  update time_entries set ended_at = now(), note = coalesce(nullif(left(p_note, 500), ''), note)
   where talent_id = auth.uid() and ended_at is null returning id into eid;
  if eid is null then return jsonb_build_object('error', 'You are not clocked in.'); end if;
  return jsonb_build_object('id', eid);
end;
$fn$;

revoke all on function public.clock_in(uuid, text) from public;
revoke all on function public.clock_out(text) from public;
grant execute on function public.clock_in(uuid, text) to authenticated;
grant execute on function public.clock_out(text) to authenticated;
