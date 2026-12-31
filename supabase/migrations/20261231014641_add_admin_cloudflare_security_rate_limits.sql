create table if not exists public.lsl_security_rate_limits (
  bucket_key text not null check (length(bucket_key) between 16 and 160),
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  expires_at timestamptz not null,
  primary key (bucket_key, window_started_at)
);

create index if not exists lsl_security_rate_limits_expiry_idx
  on public.lsl_security_rate_limits (expires_at);

alter table public.lsl_security_rate_limits enable row level security;
revoke all on public.lsl_security_rate_limits from anon, authenticated;
grant select, insert, update, delete on public.lsl_security_rate_limits to service_role;

create or replace function public.consume_lsl_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  if p_key is null
    or length(p_key) < 16
    or length(p_key) > 160
    or p_limit < 1
    or p_limit > 1000
    or p_window_seconds < 1
    or p_window_seconds > 86400 then
    return false;
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.lsl_security_rate_limits (
    bucket_key, window_started_at, request_count, expires_at
  )
  values (
    p_key, v_window_start, 1,
    v_window_start + make_interval(secs => p_window_seconds)
  )
  on conflict (bucket_key, window_started_at)
  do update set
    request_count = public.lsl_security_rate_limits.request_count + 1,
    expires_at = excluded.expires_at
  where public.lsl_security_rate_limits.request_count < p_limit
  returning request_count into v_count;

  delete from public.lsl_security_rate_limits
  where expires_at < clock_timestamp() - interval '1 day';

  return v_count is not null;
end;
$$;

revoke all on function public.consume_lsl_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_lsl_rate_limit(text, integer, integer)
  to service_role;
