-- MS ACADEMY AI — حالة إرسال التذكير على واتساب
-- الجسر هو اللي بيبعت، وهو الوحيد اللي بيحط «اتبعت» — بعد ما واتساب يقبل الرسالة
-- ويرجّع رقم رسالة. البرنامج بيقرأ الحالة ويعرضها، ومابيدّعيش إنه بعت.
alter table public.reminders add column if not exists sent_at timestamptz;
alter table public.reminders add column if not exists provider_message_id text;
alter table public.reminders add column if not exists send_error text;
alter table public.reminders add column if not exists attempts integer not null default 0;
alter table public.reminders add column if not exists late boolean not null default false;
