-- Allow authenticated users to upload files to the 'uploads' bucket
create policy "Allow authenticated uploads"
on storage.objects for insert
to authenticated
with check ( bucket_id = 'uploads' );

-- Allow users to update/delete their own files (optional but good)
create policy "Allow users to update own files"
on storage.objects for update
to authenticated
using ( auth.uid() = owner )
with check ( bucket_id = 'uploads' );

-- Public read access is usually handled by the "Public Bucket" setting, 
-- but explicit policy never hurts:
create policy "Allow public read access"
on storage.objects for select
to public
using ( bucket_id = 'uploads' );
