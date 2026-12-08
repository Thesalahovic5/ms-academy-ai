-- MS ACADEMY AI — تشغيل إرسال التسليم كل ٥ دقايق من جوه Supabase نفسه
-- السبب: GitHub Actions بيسيب مواعيد كتير (اتأخر أو ماشتغلش خالص على الريبو ده)،
-- وSupabase عنده pg_cron شغال على الخطة المجانية. الشغلين مش بيتعارضوا:
-- الدالة بتقفل الصفوف اللي بعتتها (status = 'sent') فمستحيل تبعت مرتين.
--
-- التشغيل: SQL Editor مرة واحدة. من غير مفاتيح واتساب الدالة بترجع not_configured
-- ومابتعملش حاجة، فالجدول ده آمن قبل التفعيل.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('deliver-flush') where exists (select 1 from cron.job where jobname = 'deliver-flush');

select cron.schedule('deliver-flush', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://nvgjoudgbycktynujbin.supabase.co/functions/v1/send-delivery',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e'),
    body := '{}'::jsonb
  );
$job$);

-- للمتابعة: آخر تشغيلات الجدول
-- select status, return_message, start_time from cron.job_run_details
--  where jobid = (select jobid from cron.job where jobname = 'deliver-flush')
--  order by start_time desc limit 5;
