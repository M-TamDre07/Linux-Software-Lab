create table if not exists public.lsl_developer_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 2 and 80),
  organization_name text not null default '' check (length(organization_name) <= 120),
  website_url text not null default '' check (website_url = '' or website_url ~ '^https://[^[:space:]]+$'),
  public_email text not null default '' check (public_email = '' or public_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  bio text not null default '' check (length(bio) <= 1200),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  terms_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lsl_app_submissions (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid not null references public.lsl_developer_profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(slug) <= 64),
  name text not null check (length(btrim(name)) between 2 and 100),
  tagline text not null check (length(btrim(tagline)) between 8 and 220),
  summary text not null check (length(btrim(summary)) between 20 and 320),
  description text not null check (length(btrim(description)) between 40 and 10000),
  category text not null check (length(btrim(category)) between 2 and 60),
  app_type text not null check (app_type in ('desktop', 'web', 'cli', 'library', 'extension')),
  license_identifier text not null check (length(btrim(license_identifier)) between 2 and 64),
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  homepage_url text not null default '' check (homepage_url = '' or homepage_url ~ '^https://[^[:space:]]+$'),
  platforms text[] not null check (cardinality(platforms) between 1 and 12),
  workflow_status text not null default 'draft'
    check (workflow_status in ('draft', 'submitted', 'in_review', 'changes_requested', 'approved', 'rejected', 'withdrawn')),
  developer_note text not null default '' check (length(developer_note) <= 2000),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text not null default '' check (length(review_note) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lsl_submission_releases (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.lsl_app_submissions(id) on delete cascade,
  developer_id uuid not null references public.lsl_developer_profiles(id) on delete cascade,
  version text not null check (version ~ '^[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}$'),
  release_channel text not null default 'testing' check (release_channel in ('alpha', 'beta', 'stable')),
  release_notes text not null default '' check (length(release_notes) <= 8000),
  source_revision text not null default '' check (source_revision = '' or source_revision ~ '^[a-f0-9]{7,64}$'),
  workflow_status text not null default 'draft'
    check (workflow_status in ('draft', 'submitted', 'in_review', 'changes_requested', 'approved', 'rejected')),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_id, version)
);

create table if not exists public.lsl_submission_artifacts (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.lsl_app_submissions(id) on delete cascade,
  release_id uuid not null references public.lsl_submission_releases(id) on delete cascade,
  developer_id uuid not null references public.lsl_developer_profiles(id) on delete cascade,
  artifact_kind text not null check (artifact_kind in ('package', 'source_archive', 'icon', 'screenshot', 'documentation')),
  package_format text not null check (package_format in ('deb', 'rpm', 'appimage', 'flatpak', 'source', 'wheel', 'image', 'pdf')),
  architecture text not null default 'all' check (architecture in ('all', 'x86_64', 'aarch64', 'armv7l', 'i686', 'noarch')),
  file_name text not null check (length(file_name) between 1 and 180),
  object_path text not null unique check (object_path !~ '(^|/)\.\.?(/|$)'),
  reported_mime_type text not null default 'application/octet-stream',
  reported_size_bytes bigint not null check (reported_size_bytes between 1 and 52428800),
  sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
  verification_status text not null default 'quarantined'
    check (verification_status in ('quarantined', 'verified', 'rejected')),
  verification_note text not null default '' check (length(verification_note) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.lsl_submission_review_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.lsl_app_submissions(id) on delete cascade,
  release_id uuid references public.lsl_submission_releases(id) on delete set null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('profile_updated', 'draft_created', 'release_created', 'artifact_attached', 'submitted', 'review_started', 'changes_requested', 'approved', 'rejected', 'withdrawn')),
  from_status text not null default '',
  to_status text not null default '',
  note text not null default '' check (length(note) <= 4000),
  created_at timestamptz not null default now()
);

create index if not exists lsl_developer_profiles_status_created_idx on public.lsl_developer_profiles (status, created_at desc);
create index if not exists lsl_app_submissions_developer_created_idx on public.lsl_app_submissions (developer_id, created_at desc);
create index if not exists lsl_app_submissions_queue_idx on public.lsl_app_submissions (workflow_status, submitted_at desc);
create index if not exists lsl_submission_releases_submission_idx on public.lsl_submission_releases (submission_id, created_at desc);
create index if not exists lsl_submission_artifacts_release_idx on public.lsl_submission_artifacts (release_id, created_at desc);
create index if not exists lsl_submission_review_events_submission_idx on public.lsl_submission_review_events (submission_id, created_at desc);

alter table public.lsl_developer_profiles enable row level security;
alter table public.lsl_app_submissions enable row level security;
alter table public.lsl_submission_releases enable row level security;
alter table public.lsl_submission_artifacts enable row level security;
alter table public.lsl_submission_review_events enable row level security;

revoke all on public.lsl_developer_profiles, public.lsl_app_submissions,
  public.lsl_submission_releases, public.lsl_submission_artifacts,
  public.lsl_submission_review_events from anon, authenticated;
grant select, insert, update, delete on public.lsl_developer_profiles,
  public.lsl_app_submissions, public.lsl_submission_releases,
  public.lsl_submission_artifacts, public.lsl_submission_review_events to service_role;
grant usage, select on sequence public.lsl_submission_review_events_id_seq to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lsl-submission-quarantine', 'lsl-submission-quarantine', false, 52428800,
  array['application/octet-stream','application/zip','application/x-zip-compressed',
    'application/gzip','application/x-gzip','application/vnd.debian.binary-package',
    'application/x-rpm','application/x-debian-package','image/png','image/jpeg',
    'image/webp','application/pdf']::text[])
on conflict (id) do update set
  name = excluded.name, public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists lsl_developer_quarantine_insert_own on storage.objects;
create policy lsl_developer_quarantine_insert_own
on storage.objects for insert to authenticated
with check (bucket_id = 'lsl-submission-quarantine'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and cardinality(storage.foldername(name)) >= 3
  and name !~ '(^|/)\.\.?(/|$)');

drop policy if exists lsl_developer_quarantine_select_own on storage.objects;
create policy lsl_developer_quarantine_select_own
on storage.objects for select to authenticated
using (bucket_id = 'lsl-submission-quarantine'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and cardinality(storage.foldername(name)) >= 3);
