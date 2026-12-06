begin;

-- One business profile per account, created during onboarding right after sign-up.
-- onboarded_at stays null until the owner saves (or postpones) the co-created plan.
-- Safe to re-run in the SQL Editor: existing rows are kept and policies are recreated.
create table if not exists public.business_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  owner_name text not null default '' check (length(owner_name) <= 60),
  industry text not null default '' check (length(industry) <= 80),
  stage text not null default '' check (length(stage) <= 40),
  plan_summary text not null default '' check (length(plan_summary) <= 1200),
  plan_goals text[] not null default '{}' check (cardinality(plan_goals) <= 6),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.business_profiles enable row level security;
drop policy if exists claro_business_profiles_owner on public.business_profiles;
drop policy if exists claro_business_profiles_guard on public.business_profiles;
create policy claro_business_profiles_owner on public.business_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy claro_business_profiles_guard on public.business_profiles as restrictive for all to public
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.business_profiles from anon;
grant select, insert, update on public.business_profiles to authenticated;

-- Make the new table visible to the app's API right away instead of waiting for a cache refresh.
notify pgrst, 'reload schema';

commit;
