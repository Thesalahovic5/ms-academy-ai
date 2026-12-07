-- MS ACADEMY AI — صور أوراق الطلبة اللي بتتصحح
-- الصورة بتتحفظ هنا (مش في jobs.request) عشان تتحول لصورة مضغوطة وحدها،
-- وكل صف مربوط بصاحب الحساب زي باقي الجداول.
create table if not exists public.paper_scans (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    image       text not null,
    mime        text not null default 'image/jpeg',
    created_at  timestamptz not null default now()
);
create index if not exists paper_scans_owner_idx on public.paper_scans (owner_id, created_at desc);
alter table public.paper_scans enable row level security;
drop policy if exists paper_scans_owner on public.paper_scans;
create policy paper_scans_owner on public.paper_scans
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.paper_scans to authenticated;
grant select, insert, update, delete on public.paper_scans to service_role;
