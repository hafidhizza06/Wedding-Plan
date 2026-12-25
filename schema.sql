begin;
create table public.wedding_plan(id int primary key check(id=1),rev integer not null default 0, data jsonb, members uuid[] not null default '{}');
alter table public.wedding_plan enable row level security;
revoke all on public.wedding_plan from public,anon,authenticated;
grant select,update(data,rev) on public.wedding_plan to authenticated;
create policy couple on public.wedding_plan for all to authenticated using ((select auth.uid())=any(members)) with check ((select auth.uid())=any(members));
insert into public.wedding_plan(id) values(1);
commit;

-- Lampiran tugas: bucket privat, hanya untuk akun yang lolos wedding_private.allowed().
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lampiran', 'lampiran', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','application/pdf','text/plain','text/csv','application/zip','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;
create policy lampiran_baca on storage.objects for select to authenticated using (bucket_id = 'lampiran' and (select wedding_private.allowed()));
create policy lampiran_tambah on storage.objects for insert to authenticated with check (bucket_id = 'lampiran' and (select wedding_private.allowed()));
create policy lampiran_hapus on storage.objects for delete to authenticated using (bucket_id = 'lampiran' and (select wedding_private.allowed()));
