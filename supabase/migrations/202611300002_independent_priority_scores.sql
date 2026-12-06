begin;

create or replace function public.save_priorities(p_factors jsonb, p_task_id text default null, p_expected_user_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  active_count integer;
begin
  if actor is null then raise exception 'Sign in to save priorities.' using errcode = '42501'; end if;
  if p_expected_user_id is not null and p_expected_user_id <> actor then
    raise exception 'Your account changed. Reopen the screen before saving.' using errcode = '42501';
  end if;
  -- Serialize saves/reverts for the account, including the first save (no rows yet).
  perform 1 from auth.users where id = actor for update;
  if p_task_id is not null and not exists (
    select 1 from public.tasks where id = p_task_id and user_id = actor
  ) then raise exception 'Task not found in your account.' using errcode = '42501'; end if;
  if p_factors is null or jsonb_typeof(p_factors) <> 'array' then
    raise exception 'Expected a priority array.';
  end if;
  -- Empty task overrides mean follow universal. Universal can never be empty.
  if p_task_id is not null and jsonb_array_length(p_factors) = 0 then
    delete from public.task_priorities where task_id = p_task_id and user_id = actor;
    return;
  end if;
  select count(*) into active_count from jsonb_array_elements(p_factors) f
    where not coalesce((f->>'excluded')::boolean, false);
  if active_count < 2 or active_count > 8 or
    exists (select 1 from jsonb_array_elements(p_factors) f where
      jsonb_typeof(f->'weight') is distinct from 'number' or
      (f->>'weight')::numeric <> trunc((f->>'weight')::numeric) or
      (f->>'weight')::numeric not between 0 and 100 or
      (coalesce((f->>'excluded')::boolean, false) and ((f->>'weight')::numeric <> 0 or p_task_id is null))) or
    (select count(distinct f->>'factor') from jsonb_array_elements(p_factors) f) <> jsonb_array_length(p_factors) or
    (select count(distinct lower(btrim(f->>'name'))) from jsonb_array_elements(p_factors) f
      where not coalesce((f->>'excluded')::boolean, false)) <> active_count then
    raise exception 'Use 2–8 unique factors rated from 0 to 100.';
  end if;
  if p_task_id is null then
    delete from public.universal_priorities where user_id = actor;
    insert into public.universal_priorities(user_id, factor, weight, sort_order, name, description, color)
      select actor, f->>'factor', (f->>'weight')::integer, ordinality::integer - 1,
        btrim(f->>'name'), coalesce(f->>'description', ''), f->>'color'
      from jsonb_array_elements(p_factors) with ordinality as rows(f, ordinality);
  else
    delete from public.task_priorities where task_id = p_task_id and user_id = actor;
    insert into public.task_priorities(task_id, user_id, factor, weight, sort_order, name, description, color, excluded)
      select p_task_id, actor, f->>'factor', (f->>'weight')::integer, ordinality::integer - 1,
        btrim(f->>'name'), coalesce(f->>'description', ''), f->>'color', coalesce((f->>'excluded')::boolean, false)
      from jsonb_array_elements(p_factors) with ordinality as rows(f, ordinality);
  end if;
end;
$$;

create or replace function public.claro_valid_snapshot(value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare item jsonb; keys text[] := '{}';
begin
  if value is null or jsonb_typeof(value) <> 'array' then return false; end if;
  if jsonb_array_length(value) < 1 or jsonb_array_length(value) > 32 then return false; end if;
  for item in select * from jsonb_array_elements(value) loop
    if jsonb_typeof(item) <> 'object' or
      jsonb_typeof(item->'id') is distinct from 'string' or length(btrim(item->>'id')) = 0 or
      item->>'id' = any(keys) or
      jsonb_typeof(item->'name') is distinct from 'string' or length(btrim(item->>'name')) = 0 or
      jsonb_typeof(item->'description') is distinct from 'string' or
      jsonb_typeof(item->'color') is distinct from 'string' or (item->>'color') !~ '^#[0-9a-fA-F]{6}$' or
      jsonb_typeof(item->'weight') is distinct from 'number' then return false; end if;
    if (item->>'weight')::numeric not between 0 and 100 or
      (item->>'weight')::numeric <> trunc((item->>'weight')::numeric) then return false; end if;
    keys := array_append(keys, item->>'id');
  end loop;
  return true;
end;
$$;

create or replace function public.claro_plan_current_priorities(p_task_id text, p_user_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  with overrides as (
    select * from public.task_priorities where task_id = p_task_id and user_id = p_user_id and not inherited
  ), merged as (
    select coalesce(o.factor, u.factor) as factor, coalesce(o.weight, u.weight) as weight,
      coalesce(o.name, u.name) as name, coalesce(o.description, u.description) as description,
      coalesce(o.color, u.color) as color, coalesce(o.excluded, false) as excluded,
      coalesce(u.sort_order, 2147483647) as universal_order, o.sort_order as override_order
    from (select * from public.universal_priorities where user_id = p_user_id) u
    full join overrides o on o.factor = u.factor
  ) select coalesce(jsonb_agg(jsonb_build_object('id', factor, 'name', name, 'description', description,
    'color', color, 'weight', weight)
    order by factor collate "C"), '[]'::jsonb) from merged where not excluded;
$$;

commit;
