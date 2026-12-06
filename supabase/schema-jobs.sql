-- MS ACADEMY AI — schema المهام (الوظائف والموظفين)
-- شغّل الملف ده مرة واحدة بعد schema-phase1.sql من SQL Editor.
-- نفس القاعدة: كل صف مربوط بصاحب الحساب ومحمي بـ Row Level Security،
-- والدالة (Edge Function) بس هي اللي بتكتب حالة المهام بمفتاح الخدمة.

create extension if not exists "pgcrypto";

-- 1) الوظيفة: الطلب اللي المالك كتبه
create table if not exists public.jobs (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    request     text not null,
    status      text not null default 'queued'
                check (status in ('queued', 'planned', 'running', 'ready_for_approval', 'approved', 'rejected', 'failed')),
    note        text,
    error       text,
    delivery    text not null default 'none' check (delivery in ('none', 'ready', 'requested', 'sent')),
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists jobs_owner_idx on public.jobs (owner_id, created_at desc);

-- 2) المهام اللي المدير الأكاديمي قسّمها على الموظفين
create table if not exists public.tasks (
    id            uuid primary key default gen_random_uuid(),
    job_id        uuid not null references public.jobs (id) on delete cascade,
    employee_id   text not null,
    employee_name text not null,
    title         text,
    brief         text,
    status        text not null default 'pending'
                  check (status in ('pending', 'running', 'done', 'failed')),
    error         text,
    output_id     uuid,
    created_at    timestamptz not null default now()
);

create index if not exists tasks_job_idx on public.tasks (job_id, created_at);

-- 3) المخرجات: الشغل الحقيقي اللي الموظف كتبه
create table if not exists public.outputs (
    id          uuid primary key default gen_random_uuid(),
    job_id      uuid not null references public.jobs (id) on delete cascade,
    task_id     uuid references public.tasks (id) on delete set null,
    employee_id text not null,
    content     text not null,
    is_final    boolean not null default false,
    created_at  timestamptz not null default now()
);

create index if not exists outputs_job_idx on public.outputs (job_id);

-- 4) مركز الموافقة: المالك بس اللي بيوافق أو يرفض
create table if not exists public.approvals (
    id          uuid primary key default gen_random_uuid(),
    job_id      uuid not null references public.jobs (id) on delete cascade,
    output_id   uuid references public.outputs (id) on delete set null,
    status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    note        text,
    decided_at  timestamptz,
    created_at  timestamptz not null default now()
);

create index if not exists approvals_job_idx on public.approvals (job_id, status);

-- 5) سجل التعديل: كل إضافة أو تعديل أو حذف على أي جدول من دول
create table if not exists public.job_audit (
    id          bigserial primary key,
    table_name  text not null,
    row_id      text not null,
    action      text not null check (action in ('insert', 'update', 'delete')),
    actor_id    uuid,
    at          timestamptz not null default now()
);

create index if not exists job_audit_at_idx on public.job_audit (at desc);

create or replace function public.jobs_touch()
returns trigger language plpgsql as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists jobs_touch on public.jobs;
create trigger jobs_touch before update on public.jobs
    for each row execute function public.jobs_touch();

create or replace function public.jobs_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    insert into public.job_audit (table_name, row_id, action, actor_id)
    values (tg_table_name, coalesce(new.id, old.id)::text, lower(tg_op), auth.uid());
    return coalesce(new, old);
end;
$$;

drop trigger if exists jobs_audit on public.jobs;
create trigger jobs_audit after insert or update or delete on public.jobs
    for each row execute function public.jobs_audit();

drop trigger if exists outputs_audit on public.outputs;
create trigger outputs_audit after insert or update or delete on public.outputs
    for each row execute function public.jobs_audit();

drop trigger if exists approvals_audit on public.approvals;
create trigger approvals_audit after insert or update or delete on public.approvals
    for each row execute function public.jobs_audit();

-- 6) الحماية
alter table public.jobs      enable row level security;
alter table public.tasks     enable row level security;
alter table public.outputs   enable row level security;
alter table public.approvals enable row level security;
alter table public.job_audit enable row level security;

drop policy if exists jobs_owner on public.jobs;
create policy jobs_owner on public.jobs
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

drop policy if exists tasks_owner on public.tasks;
create policy tasks_owner on public.tasks
    for all to authenticated
    using (exists (select 1 from public.jobs j where j.id = tasks.job_id and j.owner_id = auth.uid()))
    with check (exists (select 1 from public.jobs j where j.id = tasks.job_id and j.owner_id = auth.uid()));

drop policy if exists outputs_owner on public.outputs;
create policy outputs_owner on public.outputs
    for all to authenticated
    using (exists (select 1 from public.jobs j where j.id = outputs.job_id and j.owner_id = auth.uid()))
    with check (exists (select 1 from public.jobs j where j.id = outputs.job_id and j.owner_id = auth.uid()));

drop policy if exists approvals_owner on public.approvals;
create policy approvals_owner on public.approvals
    for all to authenticated
    using (exists (select 1 from public.jobs j where j.id = approvals.job_id and j.owner_id = auth.uid()))
    with check (exists (select 1 from public.jobs j where j.id = approvals.job_id and j.owner_id = auth.uid()));

drop policy if exists job_audit_owner on public.job_audit;
create policy job_audit_owner on public.job_audit
    for select to authenticated
    using (actor_id = auth.uid());

-- الصلاحيات: RLS لوحدها مش كفاية، من غير grants أي قراءة أو كتابة بترجع
-- 403 permission denied for table. الدالة بتستخدم service_role، والـ authenticated
-- ممنوح كمان لكن RLS من غير policies معناها إنه مش شايف أي صف لحد ما نضيف سياسات مالك.
grant usage on schema public to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant select, insert, update, delete on public.jobs to service_role;
grant select, insert, update, delete on public.tasks to service_role;
grant select, insert, update, delete on public.outputs to service_role;
grant select, insert, update, delete on public.approvals to service_role;
grant select, insert, update, delete on public.job_audit to service_role;
grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.outputs to authenticated;
grant select, insert, update, delete on public.approvals to authenticated;
grant select, insert, update, delete on public.job_audit to authenticated;
