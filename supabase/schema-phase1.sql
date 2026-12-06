-- MS ACADEMY AI — Phase 1 schema
-- شغّل الملف ده مرة واحدة من SQL Editor في مشروع Supabase بتاعك.
-- كل جدول محمي بـ Row Level Security: كل صف مربوط بصاحب الحساب،
-- ومحدش يقدر يقرأ أو يكتب صف مش بتاعه حتى لو معاه المفتاح العام.

create extension if not exists "pgcrypto";

-- 1) الطلاب
create table if not exists public.students (
    id              uuid primary key default gen_random_uuid(),
    owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
    full_name       text not null,
    grade           text,
    academic_year   text,
    parent_name     text,
    parent_phone    text,
    parent_alt_phone text,
    group_name      text,
    enrollment_date date default current_date,
    status          text not null default 'active' check (status in ('active', 'archived')),
    notes           text,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists students_owner_idx on public.students (owner_id, status);
create index if not exists students_name_idx on public.students (owner_id, full_name);

-- 2) المجموعات (فصول/مجموعات الطلاب)
create table if not exists public.groups (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    name        text not null,
    grade       text,
    location    text,
    day_of_week text,
    start_time  text,
    duration_minutes int,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists groups_owner_idx on public.groups (owner_id);

-- 3) الحضور
create table if not exists public.attendance (
    id          uuid primary key default gen_random_uuid(),
    owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
    student_id  uuid not null references public.students (id) on delete cascade,
    session_date date not null,
    status      text not null check (status in ('present', 'absent', 'late', 'excused')),
    note        text,
    created_at  timestamptz not null default now(),
    unique (student_id, session_date)
);

create index if not exists attendance_student_idx on public.attendance (student_id, session_date);

-- 4) updated_at تلقائي
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists students_touch on public.students;
create trigger students_touch before update on public.students
    for each row execute function public.touch_updated_at();

drop trigger if exists groups_touch on public.groups;
create trigger groups_touch before update on public.groups
    for each row execute function public.touch_updated_at();

-- 5) RLS: كل صف لصاحبه بس
alter table public.students enable row level security;
alter table public.groups enable row level security;
alter table public.attendance enable row level security;

drop policy if exists students_owner on public.students;
create policy students_owner on public.students
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

drop policy if exists groups_owner on public.groups;
create policy groups_owner on public.groups
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());

drop policy if exists attendance_owner on public.attendance;
create policy attendance_owner on public.attendance
    for all to authenticated
    using (owner_id = auth.uid())
    with check (owner_id = auth.uid());
-- 4) الصلاحيات: RLS لوحدها مش كفاية، لازم grants للـ authenticated
-- (من غير السطور دي أي قراءة أو كتابة بترجع 403 permission denied for table)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.groups to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
grant select, insert, update, delete on public.students to service_role;
grant select, insert, update, delete on public.groups to service_role;
grant select, insert, update, delete on public.attendance to service_role;
