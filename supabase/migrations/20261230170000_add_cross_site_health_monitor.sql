create table if not exists public.lsl_site_health_state (
  site_key text primary key check (site_key in ('tama-andrea', 'linux-software-lab')),
  status text not null check (status in ('up', 'down')),
  checked_at timestamptz not null default now(),
  http_status integer,
  response_ms integer,
  detail text not null default ''
);

create table if not exists public.lsl_site_health_events (
  id bigint generated always as identity primary key,
  site_key text not null check (site_key in ('tama-andrea', 'linux-software-lab')),
  previous_status text check (previous_status is null or previous_status in ('up', 'down')),
  current_status text not null check (current_status in ('up', 'down')),
  checked_at timestamptz not null default now(),
  http_status integer,
  response_ms integer,
  detail text not null default ''
);

create index if not exists lsl_site_health_events_checked_at_idx
  on public.lsl_site_health_events (checked_at desc);

alter table public.lsl_site_health_state enable row level security;
alter table public.lsl_site_health_events enable row level security;

revoke all on public.lsl_site_health_state, public.lsl_site_health_events
  from public, anon, authenticated;

grant select, insert, update, delete on public.lsl_site_health_state,
  public.lsl_site_health_events to service_role;
grant usage, select on sequence public.lsl_site_health_events_id_seq to service_role;
