-- MS ACADEMY AI — مدير التطبيقات: جدول الفحص وجدول الاقتراحات
-- شغّل الملف ده مرة واحدة في SQL Editor.

create table if not exists public.app_checks (
    id            uuid primary key default gen_random_uuid(),
    owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
    app_id        text not null,
    ok            boolean not null default false,
    http_status   int,
    ms            int,
    version       text,
    last_modified text,
    note          text,
    checked_at    timestamptz not null default now()
);

create index if not exists app_checks_owner_idx on public.app_checks (owner_id, app_id, checked_at desc);

alter table public.app_checks enable row level security;
drop policy if exists "own app checks" on public.app_checks;
create policy "own app checks" on public.app_checks for select using (owner_id = auth.uid());

create table if not exists public.app_proposals (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    app_id      text not null,
    title       text not null,
    reason      text not null default '',
    status      text not null default 'proposed' check (status in ('proposed', 'handed', 'done')),
    created_at  timestamptz not null default now(),
    handed_at   timestamptz
);

create index if not exists app_proposals_owner_idx on public.app_proposals (owner_id, created_at desc);

alter table public.app_proposals enable row level security;
drop policy if exists "own proposals read" on public.app_proposals;
create policy "own proposals read" on public.app_proposals for select using (owner_id = auth.uid());
drop policy if exists "own proposals insert" on public.app_proposals;
create policy "own proposals insert" on public.app_proposals for insert with check (owner_id = auth.uid());
drop policy if exists "own proposals update" on public.app_proposals;
create policy "own proposals update" on public.app_proposals for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
