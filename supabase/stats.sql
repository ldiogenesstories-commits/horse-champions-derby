-- Horse Champions Derby: play stats for under-13s (the smaller set, kept in our own database).
-- Run in Supabase: SQL Editor -> New query -> paste -> Run (safe to run more than once).
-- Run this only when the under-13 route is approved (see KIDS_ROUTE_ON in src/stats/config.ts).
-- The table is locked: the game can add events through stats_put, and nobody can read them with the public key.

create table if not exists public.hcd_stats (
  id uuid primary key,
  player uuid not null,
  session uuid not null,
  event text not null,
  props jsonb not null,
  at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists hcd_stats_created on public.hcd_stats (created_at);
alter table public.hcd_stats enable row level security;
revoke all on public.hcd_stats from anon, authenticated;

create or replace function public.stats_put(p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 or pg_column_size(p_events) > 60000 then
    raise exception 'bad batch';
  end if;
  insert into hcd_stats (id, player, session, event, props, at)
  select (e->>'id')::uuid, (e->>'player')::uuid, (e->>'session')::uuid, e->>'event',
    -- Keep only the fields we expect, so nothing else can slip in.
    (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(e->'props') as p(k, v)
      where k in ('returning', 'active_s', 'screen', 'left', 'platform', 'version', 'tester', 'tv') and length(v::text) <= 40),
    (e->>'at')::timestamptz
  from jsonb_array_elements(p_events) as e
  where e->>'event' in ('session_start', 'session_end', 'screen_view')
  on conflict (id) do nothing;
  -- Nothing is kept longer than a year.
  delete from hcd_stats where created_at < now() - interval '1 year';
end;
$$;
revoke all on function public.stats_put(jsonb) from public;
grant execute on function public.stats_put(jsonb) to anon, authenticated;
