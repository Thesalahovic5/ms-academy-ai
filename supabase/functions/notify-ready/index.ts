// MS ACADEMY AI — Edge Function: notify-ready
//
// بيبعت رسالة تليجرام للمالك أول ما الشغل يخلص: عنوان الشغل، مين عملها، ولينك الملف.
// تليجرام شغال على هواوي من غير خدمات جوجل، عكس الإشعارات العادية.
//
// من غير الأسرار (TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID) الدالة مابتبعتش حاجة
// وبترجع not_configured — يعني الكود موجود وشغال، بس مستني التوكن.
//
// قواعد ثابتة:
//  ١) رسالة واحدة لكل شغلانة: بنحجز الصف الأول بـ jobs.notified_at، واللي بياخد
//     الحجز هو اللي بيبعت. لو الشغل اتعاد أو الصفحة اتفتحت تاني، مافيش تكرار.
//  ٢) مفيش إرسال والشغل لسه شغال: بنبعت بس لو الحالة ready_for_approval أو approved.
//  ٣) فشل الإشعار مابيكسرش الشغل: الحجز بيترجع فاضي تاني، والدالة بترجع 200 دايمًا.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';
const CHAT_ID = Deno.env.get('TELEGRAM_CHAT_ID') || '';
const APP_URL = (Deno.env.get('APP_URL') || 'https://thesalahovic5.github.io/ms-academy-ai').replace(/\/+$/, '');
const TICK = Deno.env.get('NOTIFY_TICK') || '';
const MAX_PER_RUN = 5;
const TELEGRAM = 'https://api.telegram.org';

const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const authHeaders = {
    apikey: SERVICE_KEY,
    authorization: `Bearer ${SERVICE_KEY}`,
    'content-type': 'application/json',
};

/* قراءة مباشرة من REST بمفتاح الخدمة — من غير مكتبة زيادة. */
async function rest<T>(path: string): Promise<T[]> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: authHeaders });
    if (!response.ok) throw new Error(`rest ${response.status}: ${(await response.text()).slice(0, 200)}`);
    return (await response.json()) as T[];
}

async function patch(path: string, body: unknown, prefer: string): Promise<Record<string, unknown>[]> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method: 'PATCH',
        headers: { ...authHeaders, prefer },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`patch ${response.status}: ${(await response.text()).slice(0, 200)}`);
    const text = await response.text();
    return text ? (JSON.parse(text) as Record<string, unknown>[]) : [];
}

/* عنوان قصير للشغلانة: طلب المالك زي ما هو، من غير سطور زيادة. */
function jobTitle(request: string): string {
    const line = String(request || '').replace(/\s+/g, ' ').trim();
    if (!line) return 'شغل جديد';
    return line.length > 90 ? `${line.slice(0, 90)}…` : line;
}

function messageText(title: string, employees: string[]): string {
    const who = employees.length ? employees.join('، ') : 'الشركة';
    return [
        `خلص الشغل: ${title}`,
        `عملها: ${who}`,
        `الملف جاهز في البرنامج: ${APP_URL}/#/documents`,
    ].join('\n');
}

async function sendTelegram(text: string): Promise<string> {
    const response = await fetch(`${TELEGRAM}/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            chat_id: CHAT_ID,
            text,
            disable_web_page_preview: true,
        }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body?.ok) {
        throw new Error(`telegram ${response.status}: ${JSON.stringify(body).slice(0, 300)}`);
    }
    return String(body?.result?.message_id || '');
}

type JobRow = { id: string; request: string; status: string; notified_at: string | null };

async function notifyJob(job: JobRow): Promise<{ id: string; sent: boolean; error?: string }> {
    const id = String(job.id);
    if (job.status !== 'ready_for_approval' && job.status !== 'approved') {
        return { id, sent: false, error: 'not_finished' };
    }
    if (job.notified_at) return { id, sent: false, error: 'already_notified' };

    /* الحجز: أول واحد بيحط notified_at هو اللي بيبعت، فمفيش رسالة مكررة. */
    const claimed = await patch(
        `jobs?id=eq.${encodeURIComponent(id)}&notified_at=is.null`,
        { notified_at: new Date().toISOString() },
        'return=representation',
    );
    if (!claimed.length) return { id, sent: false, error: 'already_notified' };

    try {
        const tasks = await rest<{ employee_name: string }>(
            `tasks?job_id=eq.${encodeURIComponent(id)}&select=employee_name&order=created_at.asc`,
        );
        const employees = [...new Set(tasks.map((row) => String(row.employee_name || '').trim()).filter(Boolean))];
        const messageId = await sendTelegram(messageText(jobTitle(job.request), employees));
        await patch(`jobs?id=eq.${encodeURIComponent(id)}`, { notify_ref: `tg:${messageId}` }, 'return=minimal');
        return { id, sent: true };
    } catch (problem) {
        /* الإرسال فشل: بنفك الحجز عشان المحاولة الجاية تقدر تبعت. */
        await patch(`jobs?id=eq.${encodeURIComponent(id)}`, { notified_at: null }, 'return=minimal').catch(() => undefined);
        return { id, sent: false, error: String((problem as Error)?.message || problem).slice(0, 300) };
    }
}

Deno.serve(async (req) => {
    if (req.method !== 'POST' && req.method !== 'GET') return json(405, { ok: false, error: 'method' });
    if (TICK && req.headers.get('x-tick') !== TICK) return json(401, { ok: false, error: 'bad_tick' });
    if (!BOT_TOKEN || !CHAT_ID) return json(200, { ok: true, skipped: 'not_configured' });

    let body: { jobId?: string } = {};
    try {
        body = (await req.json()) as { jobId?: string };
    } catch (_problem) {
        body = {};
    }

    try {
        let jobs: JobRow[] = [];
        if (body.jobId) {
            jobs = await rest<JobRow>(
                `jobs?id=eq.${encodeURIComponent(body.jobId)}&select=id,request,status,notified_at&limit=1`,
            );
        } else {
            jobs = await rest<JobRow>(
                `jobs?status=in.(ready_for_approval,approved)&notified_at=is.null&select=id,request,status,notified_at&order=created_at.asc&limit=${MAX_PER_RUN}`,
            );
        }
        const results = [];
        for (const job of jobs) results.push(await notifyJob(job));
        return json(200, { ok: true, sent: results.filter((row) => row.sent).length, results });
    } catch (problem) {
        return json(200, { ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
});
