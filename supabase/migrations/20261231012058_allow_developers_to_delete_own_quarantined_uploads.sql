drop policy if exists lsl_developer_quarantine_delete_own on storage.objects;
create policy lsl_developer_quarantine_delete_own
on storage.objects for delete to authenticated
using (bucket_id = 'lsl-submission-quarantine'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and cardinality(storage.foldername(name)) >= 3);
