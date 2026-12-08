-- Document vault storage (task T4). Private bucket; files live at
-- '<house_id>/<uuid>-<filename>'. Supabase encrypts storage at rest.

insert into storage.buckets (id, name, public, file_size_limit)
values ('vault', 'vault', false, 26214400)  -- 25 MB per file
on conflict (id) do nothing;

create policy vault_read on storage.objects for select to authenticated
  using (bucket_id = 'vault' and exists (
    select 1 from public.documents d where d.storage_path = storage.objects.name and public.can_see_document(d)));

create policy vault_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'vault' and public.is_family((storage.foldername(name))[1]::uuid));

create policy vault_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vault' and exists (
    select 1 from public.documents d where d.storage_path = storage.objects.name
      and (d.uploaded_by = auth.uid() or public.is_admin(d.house_id))));
