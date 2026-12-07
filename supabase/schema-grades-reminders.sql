-- MS ACADEMY AI — تصحيح الأوراق والتذكيرات
-- شغّل الملف ده مرة واحدة من SQL Editor في مشروع Supabase بتاعك.
-- جدولين، كل واحد محمي بـ Row Level Security زي باقي الجداول: كل صف مربوط بصاحب الحساب.

create extension if not exists "pgcrypto";

-- 1) الدرجات: صف لكل ورقة اتصححت، والدرجة محسوبة في الكود وقت التصحيح.
create table if not exists public.grades (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    student_id  uuid references public.students (id) on delete set null,
    student_name text not null,
    exam_title  text not null,
    exam_total  integer not null,
    score       numeric not null,
    marks       jsonb not null default '[]'::jsonb,
    note        text,
    graded_at   timestamptz not null default now()
);
create index if not exists grades_owner_idx on public.grades (owner_id, graded_at desc);

-- 2) التذكيرات: في القاعدة مش على جهاز واحد.
create table if not exists public.reminders (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    title       text not null,
    due_date    date not null,
    due_time    text,
    done        boolean not null default false,
    done_at     timestamptz,
    created_at  timestamptz not null default now()
);
create index if not exists reminders_owner_idx on public.reminders (owner_id, due_date);

-- 3) الحماية
alter table public.grades enable row level security;
alter table public.reminders enable row level security;

drop policy if exists grades_owner on public.grades;
create policy grades_owner on public.grades
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

drop policy if exists reminders_owner on public.reminders;
create policy reminders_owner on public.reminders
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

-- 4) الصلاحيات: RLS لوحدها مش كفاية
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.grades to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, insert, update, delete on public.grades to service_role;
grant select, insert, update, delete on public.reminders to service_role;
