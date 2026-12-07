-- MS ACADEMY AI — مفتاح إجابات الورقة المصوّرة، بعد ما المالك يأكده بنفسه.
-- مفتاح واحد لكل ورقة ولكل صاحب حساب؛ الورقة التانية بنفس الشكل مابتكلّفوش تأكيد تاني.
create table if not exists public.paper_keys (
    id           uuid primary key default gen_random_uuid(),
    owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    paper_key    text not null,
    title        text,
    questions    jsonb not null default '[]'::jsonb,
    confirmed_at timestamptz,
    created_at   timestamptz not null default now(),
    unique (owner_id, paper_key)
);
create index if not exists paper_keys_owner_idx on public.paper_keys (owner_id, created_at desc);
alter table public.paper_keys enable row level security;
drop policy if exists paper_keys_owner on public.paper_keys;
create policy paper_keys_owner on public.paper_keys
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.paper_keys to authenticated, service_role;
