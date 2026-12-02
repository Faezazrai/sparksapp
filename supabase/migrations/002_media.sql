-- Sparks: private storage for chat photos and videos. Run once in Supabase → SQL Editor.
-- Only the two people in public.members can upload or view; files are served through
-- short-lived signed links, never public URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "sparks media read" on storage.objects;
drop policy if exists "sparks media upload" on storage.objects;
drop policy if exists "sparks media delete" on storage.objects;

create policy "sparks media read" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_member());
create policy "sparks media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member());
create policy "sparks media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_member() and owner = auth.uid());
