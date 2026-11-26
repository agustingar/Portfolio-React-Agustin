create extension if not exists pgcrypto;

create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create table if not exists private.tino_gate (
  id int primary key default 1 check (id = 1),
  salt text not null,
  password_hash text not null
);

insert into private.tino_gate (id, salt, password_hash)
values (
  1,
  'bd06e319dd3d2babd307f68b3717d3a6',
  'a39df6acb5eb91c86d7aef87ea4e4e6e912041e128c44a964b761aba9534b8dc'
)
on conflict (id) do nothing;

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  path text not null,
  referrer_host text,
  source text not null,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  lang text,
  device text,
  session_id text
);

create index if not exists visits_created_at_idx on public.visits (created_at desc);
create index if not exists visits_source_idx on public.visits (source);

alter table public.visits enable row level security;

drop policy if exists visits_insert on public.visits;
create policy visits_insert on public.visits
  for insert
  to anon, authenticated
  with check (
    char_length(path) between 1 and 300
    and path not like '/tino%'
    and char_length(source) between 1 and 80
    and (referrer_host is null or char_length(referrer_host) <= 200)
    and (session_id is null or char_length(session_id) <= 80)
  );

create or replace function public.tino_dashboard(pass text, days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  gate private.tino_gate%rowtype;
  since timestamptz;
  span int;
begin
  select * into gate from private.tino_gate where id = 1;
  if gate.password_hash is null
     or encode(digest(convert_to(coalesce(pass, '') || gate.salt, 'UTF8'), 'sha256'), 'hex')
        is distinct from gate.password_hash then
    raise exception 'unauthorized' using errcode = '28000';
  end if;

  span := greatest(1, least(coalesce(days, 30), 365));
  since := now() - make_interval(days => span);

  return jsonb_build_object(
    'days', span,
    'totals', jsonb_build_object(
      'views', (select count(*) from public.visits where created_at >= since),
      'sessions', (select count(distinct session_id) from public.visits where created_at >= since),
      'today', (select count(*) from public.visits where created_at >= date_trunc('day', now())),
      'sources', (select count(distinct source) from public.visits where created_at >= since)
    ),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'views', views) order by day)
      from (
        select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*) as views
        from public.visits
        where created_at >= since
        group by 1
      ) d
    ), '[]'::jsonb),
    'by_source', coalesce((
      select jsonb_agg(jsonb_build_object('source', source, 'views', views) order by views desc)
      from (
        select source, count(*) as views
        from public.visits
        where created_at >= since
        group by source
        order by views desc
        limit 12
      ) s
    ), '[]'::jsonb),
    'by_path', coalesce((
      select jsonb_agg(jsonb_build_object('path', path, 'views', views) order by views desc)
      from (
        select path, count(*) as views
        from public.visits
        where created_at >= since
        group by path
        order by views desc
        limit 12
      ) p
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(row_to_json(r) order by r.created_at desc)
      from (
        select created_at, path, source, referrer_host, utm_source, utm_medium, utm_campaign, device, lang
        from public.visits
        order by created_at desc
        limit 40
      ) r
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.tino_dashboard(text, int) from public;
grant execute on function public.tino_dashboard(text, int) to anon, authenticated;
