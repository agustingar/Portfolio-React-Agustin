create extension if not exists pgcrypto;

create schema if not exists tino;

create table if not exists tino.gate (
  id int primary key default 1 check (id = 1),
  pass_hash text not null
);

revoke all on schema tino from public, anon, authenticated;
revoke all on table tino.gate from public, anon, authenticated;

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  path text not null,
  referrer_host text,
  source text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  lang text,
  device text,
  session_id text
);

create index if not exists visits_created_at_idx on public.visits (created_at desc);

alter table public.visits enable row level security;

drop policy if exists visits_insert_public on public.visits;
create policy visits_insert_public on public.visits
  for insert
  to anon, authenticated
  with check (
    char_length(path) between 1 and 300
    and path not like '/tino%'
  );

grant insert on public.visits to anon, authenticated;

create or replace function public.tino_dashboard(pass text, days int)
returns json
language plpgsql
security definer
set search_path = public, tino, extensions
as $$
declare
  window_days int := least(greatest(coalesce(days, 30), 1), 365);
  since timestamptz := now() - make_interval(days => window_days);
  ok boolean;
  result json;
begin
  select (pass_hash = crypt(pass, pass_hash))
    into ok
  from tino.gate
  where id = 1;

  if not coalesce(ok, false) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;

  select json_build_object(
    'totals', (
      select json_build_object(
        'views', count(*),
        'sessions', count(distinct session_id),
        'today', count(*) filter (where created_at >= date_trunc('day', now())),
        'sources', count(distinct source)
      )
      from public.visits
      where created_at >= since
    ),
    'by_day', (
      select coalesce(json_agg(json_build_object('day', day, 'views', views) order by day), '[]'::json)
      from (
        select created_at::date as day, count(*)::int as views
        from public.visits
        where created_at >= since
        group by 1
      ) d
    ),
    'by_source', (
      select coalesce(json_agg(json_build_object('source', source, 'views', views) order by views desc), '[]'::json)
      from (
        select coalesce(source, 'direct') as source, count(*)::int as views
        from public.visits
        where created_at >= since
        group by 1
        order by 2 desc
        limit 12
      ) s
    ),
    'by_path', (
      select coalesce(json_agg(json_build_object('path', path, 'views', views) order by views desc), '[]'::json)
      from (
        select path, count(*)::int as views
        from public.visits
        where created_at >= since
        group by 1
        order by 2 desc
        limit 20
      ) p
    ),
    'recent', (
      select coalesce(
        json_agg(
          json_build_object(
            'created_at', created_at,
            'source', source,
            'path', path,
            'device', device,
            'utm_source', utm_source,
            'utm_medium', utm_medium,
            'utm_campaign', utm_campaign
          )
          order by created_at desc
        ),
        '[]'::json
      )
      from (
        select created_at, source, path, device, utm_source, utm_medium, utm_campaign
        from public.visits
        where created_at >= since
        order by created_at desc
        limit 40
      ) r
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.tino_dashboard(text, int) from public;
grant execute on function public.tino_dashboard(text, int) to anon, authenticated;
