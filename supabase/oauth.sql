-- Lets a person who just signed up with Google or Microsoft choose client or talent (once, within 30 minutes of sign-up)
create or replace function public.set_my_role(r text)
returns text language plpgsql security definer set search_path = public as $fn$
declare cur text;
begin
  if r not in ('client','talent') then return 'invalid'; end if;
  select role into cur from profiles where id = auth.uid() and created_at > now() - interval '30 minutes';
  if cur is null or cur = 'admin' then return 'locked'; end if;
  update profiles set role = r where id = auth.uid();
  return r;
end;
$fn$;
revoke all on function public.set_my_role(text) from public;
grant execute on function public.set_my_role(text) to authenticated;

-- Fill the name from Google/Microsoft accounts too ("name" instead of "full_name")
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  r := coalesce(new.raw_user_meta_data ->> 'role', 'talent');
  if r not in ('client','talent') then r := 'talent'; end if;
  if lower(new.email) in ('hello@ampstudioco.com') then r := 'admin'; end if;
  insert into public.profiles (id, email, role, full_name, company)
  values (new.id, lower(new.email), r, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.raw_user_meta_data ->> 'company')
  on conflict (id) do nothing;
  return new;
end; $$;
