-- MS ACADEMY AI — تسليم الملفات المعتمدة (الخطوة الأخيرة: واتساب صاحب الحساب)
-- شغّل الملف ده بعد schema-jobs.sql.
-- البرنامج بيكتب صفوف هنا لما صاحب الحساب يوافق على ملف. اللي بيبعت واتساب بيقرا
-- الصفوف اللي status = 'requested'، يبعتها لرقم صاحب الحساب بس، وبعدين يحدّث الصف.
create table if not exists public.deliveries (
    id         uuid primary key default gen_random_uuid(),
    job_id     uuid not null references public.jobs (id) on delete cascade,
    file_name  text not null,
    mime       text not null default 'text/html',
    content    text not null,
    status     text not null default 'requested' check (status in ('requested', 'sent', 'failed')),
    error      text,
    created_at timestamptz not null default now(),
    sent_at    timestamptz
);
create index if not exists deliveries_status_idx on public.deliveries (status, created_at);
alter table public.deliveries enable row level security;
drop policy if exists deliveries_owner on public.deliveries;
create policy deliveries_owner on public.deliveries
    for all to authenticated
    using (exists (select 1 from public.jobs j where j.id = deliveries.job_id and j.owner_id = auth.uid()))
    with check (exists (select 1 from public.jobs j where j.id = deliveries.job_id and j.owner_id = auth.uid()));

-- الصلاحيات: زي باقي الجداول — RLS لوحدها مش كفاية، لازم grants.
-- الـauthenticated بيكتب الصف وقت الموافقة، والـservice_role للجسر اللي بيبعت،
-- والـanon مالوش أي صلاحية كتابة أو قراءة.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
grant select, insert, update, delete on public.deliveries to service_role;
