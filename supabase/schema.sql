-- MS ACADEMY AI — الشكل اللي كل حاجة بتتخزن فيه.
-- شغّله مرة واحدة من Supabase → SQL Editor → New query → الصق → Run.
-- كل حاجة هنا آمنة التكرار (if not exists)، فتقدر تشغله تاني من غير ما يمسح حاجة.

create extension if not exists pgcrypto;

-- الطلبات: طلب المالك زي ما كتبه
create table if not exists public.jobs (
    id uuid primary key default gen_random_uuid(),
    request text not null,
    status text not null default 'queued',   -- queued | planning | running | ready_for_approval | approved | rejected | edited | failed
    source text not null default 'app',
    plan_note text,
    error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- المهام: تقسيم المدير الأكاديمي لكل موظف
create table if not exists public.tasks (
    id uuid primary key default gen_random_uuid(),
    job_id uuid not null references public.jobs(id) on delete cascade,
    employee_id text not null,
    employee_name text not null,
    title text not null,
    brief text not null,
    status text not null default 'queued',   -- queued | running | done | failed
    output_id uuid,
    error text,
    created_at timestamptz not null default now()
);

-- النتائج: شغل كل موظف، والملف النهائي اللي المدير جمعه
create table if not exists public.outputs (
    id uuid primary key default gen_random_uuid(),
    job_id uuid not null references public.jobs(id) on delete cascade,
    task_id uuid references public.tasks(id) on delete set null,
    employee_id text not null,
    content text not null,
    is_final boolean not null default false,
    created_at timestamptz not null default now()
);

-- الموافقات: قرار المالك على الملف النهائي
create table if not exists public.approvals (
    id uuid primary key default gen_random_uuid(),
    job_id uuid not null references public.jobs(id) on delete cascade,
    output_id uuid references public.outputs(id) on delete set null,
    status text not null default 'pending',  -- pending | approved | rejected | edited
    edited_content text,
    decided_at timestamptz,
    created_at timestamptz not null default now()
);

create index if not exists jobs_created_idx on public.jobs (created_at desc);
create index if not exists tasks_job_idx on public.tasks (job_id);
create index if not exists outputs_job_idx on public.outputs (job_id);
create index if not exists approvals_job_idx on public.approvals (job_id);

-- updated_at بيتحدث لوحده
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end $$;

drop trigger if exists jobs_touch on public.jobs;
create trigger jobs_touch before update on public.jobs
for each row execute function public.touch_updated_at();

-- مفيش وصول مباشر من المتصفح للجداول: السيرفر بس هو اللي بيكتب ويقرا.
-- (السيرفر بيستخدم الـ secret key، فمش محتاج سياسات RLS للقراءة العامة.)
alter table public.jobs enable row level security;
alter table public.tasks enable row level security;
alter table public.outputs enable row level security;
alter table public.approvals enable row level security;

-- الصلاحيات: RLS لوحدها مش كفاية، من غير grants أي قراءة أو كتابة بترجع
-- 403 permission denied for table (نفس السبب اللي ظهر في schema-phase1.sql).
grant usage on schema public to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant select, insert, update, delete on public.jobs to service_role;
grant select, insert, update, delete on public.tasks to service_role;
grant select, insert, update, delete on public.outputs to service_role;
grant select, insert, update, delete on public.approvals to service_role;
grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.outputs to authenticated;
grant select, insert, update, delete on public.approvals to authenticated;
