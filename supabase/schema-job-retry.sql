-- MS ACADEMY AI — عدد محاولات إعادة التشغيل لما الموديل يبقى مشغول
-- الدالة بتزوّد الرقم ده كل مرة الموديل يرفض بسبب الازدحام، والبرنامج بيعرض
-- للمالك إن الطلب «بيحاول تاني» بدل ما يقول «فشل».
alter table public.jobs add column if not exists attempts integer not null default 0;
