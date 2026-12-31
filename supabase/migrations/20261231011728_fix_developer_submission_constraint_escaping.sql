alter table public.lsl_developer_profiles
  drop constraint if exists lsl_developer_profiles_public_email_check;
alter table public.lsl_developer_profiles
  add constraint lsl_developer_profiles_public_email_check
  check (public_email = '' or public_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$');

alter table public.lsl_submission_artifacts
  drop constraint if exists lsl_submission_artifacts_object_path_check;
alter table public.lsl_submission_artifacts
  add constraint lsl_submission_artifacts_object_path_check
  check (object_path !~ '(^|/)\.\.?(/|$)');

drop policy if exists lsl_developer_quarantine_insert_own on storage.objects;
create policy lsl_developer_quarantine_insert_own
on storage.objects for insert to authenticated
with check (bucket_id = 'lsl-submission-quarantine'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and cardinality(storage.foldername(name)) >= 3
  and name !~ '(^|/)\.\.?(/|$)');
