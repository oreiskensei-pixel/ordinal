-- Ordinal database. Run once in the Supabase SQL editor.
-- Only check-in numbers are stored. Journal, Ask and Vent text never leave the phone.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  company text not null constraint profiles_company_check check (company = 'AOF 1st Coy'),
  platoon text not null constraint profiles_platoon_check check (platoon in ('1','2','3','4','5','Taskforce')),
  section text check (char_length(section) <= 40), -- optional, typed by the recruit
  share boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.checkins (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  mood smallint check (mood between 1 and 5),
  stress smallint check (stress between 1 and 5),
  energy smallint check (energy between 1 and 5),
  factor text check (char_length(factor) <= 40),
  primary key (user_id, day)
);

-- Admins are listed by email. No policies, so nobody can read or change this table through the API.
create table public.admin_emails (email text primary key);
-- Add each admin (kept out of this public file): insert into public.admin_emails values ('name@example.com');

alter table public.profiles enable row level security;
alter table public.checkins enable row level security;
alter table public.admin_emails enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_emails where email = lower(auth.jwt() ->> 'email'))
$$;

-- Total sign-ups, so the admin can see "X of Y sharing" without reading profiles that do not share.
create function public.recruit_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin() then (select count(*) from public.profiles) end
$$;

-- Recruit profile is created with the account, from the sign-up form. Admin accounts send no company, so get none.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ? 'company' then
    if not coalesce((new.raw_user_meta_data ->> 'share')::boolean, false) then
      raise exception 'Recruits must agree to share check-in numbers';
    end if;
    insert into public.profiles (id, name, company, platoon, section, share)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), new.raw_user_meta_data ->> 'company', new.raw_user_meta_data ->> 'platoon',
            nullif(btrim(new.raw_user_meta_data ->> 'section'), ''), coalesce((new.raw_user_meta_data ->> 'share')::boolean, false));
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create policy "own or shared to admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (share and (select public.is_admin())));
create policy "own update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own or shared to admin" on public.checkins for select to authenticated
  using (user_id = (select auth.uid()) or ((select public.is_admin()) and exists (select 1 from public.profiles p where p.id = user_id and p.share)));
-- Check-ins are only stored while the recruit has sharing on.
create policy "own insert while sharing" on public.checkins for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.share));
create policy "own update while sharing" on public.checkins for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.share));
create policy "own delete" on public.checkins for delete to authenticated
  using (user_id = (select auth.uid()));

revoke execute on function public.is_admin, public.recruit_count from anon, public;
grant execute on function public.is_admin, public.recruit_count to authenticated;

-- Table access (new projects grant none by default). Recruits can only flip sharing on their profile.
grant select on public.profiles to authenticated;
grant update (share) on public.profiles to authenticated;
grant select, insert, update, delete on public.checkins to authenticated;
