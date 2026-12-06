begin;

-- Version 2 uses sparse, ordered work windows, not one task for every calendar day.
-- Legacy plans keep their original validation and dates. Acceptance already uses
-- explicit day offsets, so IDs and completion records stay unchanged. Windows
-- and effort/wait estimates persist in plan JSON; due_date remains the start anchor.

create or replace function public.claro_plan_action_notes(action jsonb)
returns text language sql immutable set search_path = '' as $$
  select (action->>'details') ||
    case when coalesce(action->>'effort', '') <> '' then E'\n\nEstimated effort: ' || (action->>'effort') else '' end ||
    case when coalesce(action->>'waiting', '') <> '' then E'\n\nWaiting: ' || (action->>'waiting') else '' end || coalesce(E'\n\n' || string_agg(
    (resource->>'label') || ': ' || (resource->>'value') ||
    case when resource->>'sourceUrl' <> '' and resource->>'sourceUrl' <> resource->>'value'
      then E'\nSource: ' || (resource->>'sourceUrl') else '' end, E'\n\n' order by ordinality), '')
  from jsonb_array_elements(action->'resources') with ordinality as items(resource, ordinality);
$$;

create or replace function public.claro_valid_decision_plan(value jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare rec jsonb; item jsonb; resource jsonb; day_value jsonb; action jsonb;
  day_number integer := 0; previous_day integer := 0; end_day integer; latest_end integer := 0;
  day_count integer := 0; action_count integer := 0; duration integer;
  flexible boolean := coalesce(value->'scheduleVersion' = '2'::jsonb, false); source_urls text[] := '{}';
begin
  if value is null or jsonb_typeof(value) is distinct from 'object' or length(value::text) > 250000 or
    value->>'status' is distinct from 'ready' or jsonb_typeof(value->'questions') is distinct from 'array' or
    jsonb_array_length(value->'questions') <> 0 or
    jsonb_typeof(value->'durationDays') is distinct from 'number' or
    (value->>'durationDays')::numeric <> trunc((value->>'durationDays')::numeric) then return false; end if;
  duration := (value->>'durationDays')::integer;
  if duration not between 1 and (case when flexible then 90 else 30 end) or not public.claro_plan_text(value->'scheduleReason', 1, 400) or
    jsonb_typeof(value->'sources') is distinct from 'array' or jsonb_array_length(value->'sources') not between 1 and 12 or
    jsonb_typeof(value->'assumptions') is distinct from 'array' or jsonb_array_length(value->'assumptions') > 5 or
    jsonb_typeof(value->'days') is distinct from 'array' then return false; end if;
  if (value ? 'scheduleVersion' and not flexible) or
    (flexible and jsonb_array_length(value->'days') not between 1 and 6) or
    (not flexible and jsonb_array_length(value->'days') <> duration) then return false; end if;
  for item in select * from jsonb_array_elements(value->'sources') loop
    if not public.claro_plan_text(item->'title', 1, 160) or not public.claro_plan_url(item->'url') or
      item->>'url' = any(source_urls) then return false; end if;
    source_urls := array_append(source_urls, item->>'url');
  end loop;
  for item in select * from jsonb_array_elements(value->'assumptions') loop
    if not public.claro_plan_text(item, 1, 300) then return false; end if;
  end loop;
  rec := value->'recommendation';
  if jsonb_typeof(rec) is distinct from 'object' or
    not public.claro_plan_text(rec->'name', 1, 120) or not public.claro_plan_text(rec->'headline', 1, 180) or
    not public.claro_plan_text(rec->'reason', 1, 700) or not public.claro_plan_text(rec->'tradeoff', 1, 400) or
    not public.claro_plan_url(rec->'website') or not (rec->>'website' = any(source_urls)) or
    jsonb_typeof(rec->'contacts') is distinct from 'array' or jsonb_array_length(rec->'contacts') not between 1 and 4 or
    jsonb_typeof(rec->'specs') is distinct from 'array' or jsonb_array_length(rec->'specs') > 6 then return false; end if;
  for resource in select * from jsonb_array_elements(rec->'contacts') loop
    if not public.claro_plan_resource(resource) or
      (resource->>'sourceUrl' <> '' and not (resource->>'sourceUrl' = any(source_urls))) or
      (resource->>'kind' = 'link' and not (resource->>'value' = any(source_urls))) then return false; end if;
  end loop;
  for item in select * from jsonb_array_elements(rec->'specs') loop
    if not public.claro_plan_text(item->'label', 1, 80) or not public.claro_plan_text(item->'value', 1, 300) or
      not public.claro_plan_url(item->'sourceUrl') or not (item->>'sourceUrl' = any(source_urls)) then return false; end if;
  end loop;
  for day_value in select * from jsonb_array_elements(value->'days') loop
    day_count := day_count + 1;
    if jsonb_typeof(day_value->'day') is distinct from 'number' or
      (day_value->>'day')::numeric <> trunc((day_value->>'day')::numeric) or
      jsonb_typeof(day_value->'actions') is distinct from 'array' or jsonb_array_length(day_value->'actions') not between 1 and 2 then return false; end if;
    day_number := (day_value->>'day')::integer;
    if flexible then
      if jsonb_typeof(day_value->'endDay') is distinct from 'number' or
        (day_value->>'endDay')::numeric <> trunc((day_value->>'endDay')::numeric) then return false; end if;
      end_day := (day_value->>'endDay')::integer;
    else
      end_day := day_number;
      if day_number <> day_count then return false; end if;
    end if;
    if day_number <= previous_day or end_day < day_number or end_day > duration or
      (day_count = 1 and day_number <> 1) then return false; end if;
    previous_day := day_number; latest_end := greatest(latest_end, end_day);
    for action in select * from jsonb_array_elements(day_value->'actions') loop
      action_count := action_count + 1;
      if flexible and (not public.claro_plan_text(action->'effort', 1, 80) or
        not public.claro_plan_text(action->'waiting', 0, 240)) then return false; end if;
      if not public.claro_plan_text(action->'title', 1, 120) or not public.claro_plan_text(action->'details', 1, 700) or
        jsonb_typeof(action->'resources') is distinct from 'array' or jsonb_array_length(action->'resources') > 4 then return false; end if;
      for resource in select * from jsonb_array_elements(action->'resources') loop
        if not public.claro_plan_resource(resource) or
          (resource->>'sourceUrl' <> '' and not (resource->>'sourceUrl' = any(source_urls))) or
          (resource->>'kind' = 'link' and not (resource->>'value' = any(source_urls))) then return false; end if;
      end loop;
      -- Never truncate information the owner needs to execute a step.
      if length(public.claro_plan_action_notes(action)) > 2000 then return false; end if;
    end loop;
  end loop;
  if latest_end <> duration or (flexible and action_count > 8) then return false; end if;
  return true;
exception when others then return false;
end;
$$;

commit;
