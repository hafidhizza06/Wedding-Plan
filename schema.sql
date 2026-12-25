begin;
create table public.wedding_plan(id int primary key check(id=1),rev integer not null default 0, data jsonb, members uuid[] not null default '{}');
alter table public.wedding_plan enable row level security;
revoke all on public.wedding_plan from public,anon,authenticated;
grant select,update(data,rev) on public.wedding_plan to authenticated;
create policy couple on public.wedding_plan for all to authenticated using ((select auth.uid())=any(members)) with check ((select auth.uid())=any(members));
insert into public.wedding_plan(id) values(1);
commit;
