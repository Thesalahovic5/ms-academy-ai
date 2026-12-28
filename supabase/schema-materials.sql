-- موادي — ملفات المالك اللي الموظفين بيشتغلوا منها.
-- الجدول بيحتفظ بالاسم والنوع والحجم ومسار الملف في المخزن، والمخزن نفسه
-- (bucket اسمه materials، خاص مش عام) بيحتفظ بالبايتات في فولدر باسم صاحب الحساب.
--
-- اتشغّل على المشروع nvgjoudgbycktynujbin في 28 ديسمبر 2026.
-- السبب: الجدول كان موجود وسياسات RLS بتاعته موجودة، بس الـGRANT على مستوى
-- الجدول لدور authenticated كان ناقص، فالشاشة كانت بتطلع
-- «permission denied for table materials» والرفع كان مستحيل.

create table if not exists public.materials (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null default auth.uid(),
    name text not null,
    mime text not null,
    size_bytes bigint not null,
    storage_path text not null,
    created_at timestamptz not null default now()
);

alter table public.materials enable row level security;

-- كل صف مربوط بصاحبه: مفيش حد بيقرأ أو يكتب صفوف مش بتاعته.
drop policy if exists "owner reads own materials" on public.materials;
create policy "owner reads own materials" on public.materials
    for select using (owner_id = auth.uid());

drop policy if exists "owner inserts own materials" on public.materials;
create policy "owner inserts own materials" on public.materials
    for insert with check (owner_id = auth.uid());

drop policy if exists "owner deletes own materials" on public.materials;
create policy "owner deletes own materials" on public.materials
    for delete using (owner_id = auth.uid());

-- الـGRANT الناقص: من غيره RLS مش بتتسأل أصلاً، القاعدة بترفض من الأول.
grant select, insert, delete on table public.materials to authenticated;

-- المخزن: bucket خاص، وكل ملف في فولدر اسمه = uid صاحبه.
insert into storage.buckets (id, name, public)
values ('materials', 'materials', false)
on conflict (id) do nothing;

drop policy if exists "owner uploads materials" on storage.objects;
create policy "owner uploads materials" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (auth.uid())::text);

drop policy if exists "owner reads materials" on storage.objects;
create policy "owner reads materials" on storage.objects
    for select to authenticated
    using (bucket_id = 'materials' and (storage.foldername(name))[1] = (auth.uid())::text);

drop policy if exists "owner deletes materials" on storage.objects;
create policy "owner deletes materials" on storage.objects
    for delete to authenticated
    using (bucket_id = 'materials' and (storage.foldername(name))[1] = (auth.uid())::text);
