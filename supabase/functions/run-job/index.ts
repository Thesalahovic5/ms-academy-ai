// MS ACADEMY AI — Edge Function: خطوة واحدة لكل نداء.
//
// ليه خطوة واحدة؟ خطة Supabase المجانية بتقطع الدالة بعد ١٥٠ ثانية.
// فكل نداء بيعمل نداء موديل واحد بس، بيحفظ نتيجته، وبعدين بينادي نفسه
// تاني عشان يكمّل. كده الشغل بيكمّل حتى لو المتصفح اتقفل أو الاتصال قطع،
// والوظيفة نفسها مابتاخدش وقت طويل في أي نداء.
//
// الأمان: لازم توكن صاحب الحساب (Supabase JWT) في الهيدر.
// مفتاح Gemini والservice role مابيظهروش في الصفحة أبدًا.
//
// Deno.serve — تشغيل: supabase functions deploy run-job

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
const FUNCTION_URL = Deno.env.get('FUNCTION_URL') || ''; // مثال: https://<ref>.functions.supabase.co/run-job

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/* ——— حدود الخصوصية: نفس القاعدة اللي في السيرفر، ومطبقة قبل أي نداء ——— */
const PRIVACY_PATTERNS: { name: string; pattern: RegExp }[] = [
    { name: 'phone_number', pattern: /(?:\+?\d[\d\s()\-]{7,}\d)/ },
    { name: 'email', pattern: /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/ },
    { name: 'national_id', pattern: /\b\d{14}\b/ },
];

function privacyFindings(text: string): string[] {
    return PRIVACY_PATTERNS.filter((item) => item.pattern.test(String(text || ''))).map((item) => item.name);
}

class PrivacyError extends Error {
    findings: string[];
    constructor(findings: string[]) {
        super(`privacy_blocked: ${findings.join(', ')}`);
        this.findings = findings;
    }
}

async function model(prompt: string, json = false, temperature = 0.4): Promise<string> {
    const findings = privacyFindings(prompt);
    if (findings.length) throw new PrivacyError(findings);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        GEMINI_MODEL,
    )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
        }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`gemini: ${data?.error?.message || response.status}`);
    const text = (data.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || '').join('').trim();
    if (!text) throw new Error('gemini: empty answer');
    return text;
}

const ROSTER = [
    { id: 'director', name: 'المدير الأكاديمي', duty: 'يقرا الطلب ويقسّمه ويراجع الشغل' },
    { id: 'grammar', name: 'خبير الجرامر', duty: 'شرح القواعد وتدريباتها' },
    { id: 'vocab', name: 'خبير المفردات والقراءة والترجمة', duty: 'المفردات والقراءة والترجمة' },
    { id: 'exams', name: 'مصمم الامتحانات', duty: 'الامتحانات ونماذجها والإجابات' },
    { id: 'notes', name: 'مصمم المذكرات والمواد', duty: 'المذكرات والملخصات وأوراق المراجعة' },
    { id: 'video', name: 'منتج الفيديوهات التعليمية', duty: 'سكريبتات الفيديو والستوري بورد' },
    { id: 'students', name: 'مسؤول الطلاب وأولياء الأمور', duty: 'متابعة الطلبة وأولياء الأمور' },
    { id: 'results', name: 'محلل نتائج الطلاب', duty: 'تحليل الدرجات ونقط الضعف' },
    { id: 'marketing', name: 'مدير التسويق والسوشيال ميديا', duty: 'البوستات والحملات' },
    { id: 'research', name: 'مسؤول الأبحاث والمكتبة والمناهج', duty: 'المصادر والمناهج والمكتبة' },
    { id: 'money', name: 'المدير المالي', duty: 'الإيرادات والمصروفات والتقارير المالية' },
    { id: 'schedule', name: 'موظف الجدول', duty: 'الجدول والتنبيهات وكشف التعارض' },
];

const rosterText = ROSTER.map((item, index) => `${index + 1}. ${item.id} — ${item.name}: ${item.duty}`).join('\n');
const employeeById = (id: string) => ROSTER.find((item) => item.id === id);

async function failJob(jobId: string, error: unknown) {
    const message =
        error instanceof PrivacyError
            ? `الطلب فيه بيانات شخصية (${error.findings.join('، ')})، والخطة المجانية للموديل مابتسمحش بتبعت بيانات زي دي. شيلها أو ابعت أرقام مجمّعة.`
            : String((error as Error)?.message || error).slice(0, 800);
    await db.from('jobs').update({ status: 'failed', error: message }).eq('id', jobId);
}

/* نداء لنفسه عشان يكمّل الخطوة اللي بعدها، من غير ما نستنى نتيجة */
function chain(jobId: string, authorization: string) {
    if (!FUNCTION_URL) return;
    void fetch(`${FUNCTION_URL}?jobId=${jobId}`, {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ jobId }),
    }).catch(() => undefined);
}

async function step(jobId: string): Promise<{ done: boolean; step: string }> {
    const { data: job, error } = await db.from('jobs').select('*').eq('id', jobId).single();
    if (error || !job) throw new Error('job not found');

    if (job.status === 'failed' || job.status === 'ready_for_approval' || job.status === 'approved') {
        return { done: true, step: 'settled' };
    }

    // 1) التخطيط: المدير الأكاديمي يقسّم الطلب مرة واحدة
    if (job.status === 'queued') {
        const prompt = `إنت المدير الأكاديمي في شركة تعليمية لمدرس إنجليزي اسمه مستر محمد صلاح.
الموظفين المتاحين:
${rosterText}

طلب المالك:
"""${job.request}"""

قسّم الطلب على الموظفين اللي شغلهم يخصه فعلًا. لو الطلب بيخص موظف واحد، ابعت مهمة واحدة.
رجّع JSON بالشكل ده بالظبط:
{"tasks":[{"employeeId":"<id من القايمة>","title":"<عنوان قصير>","brief":"<المطلوب بالتفصيل>"}],"note":"<سطر واحد للمالك>"}
ماتخترعش موظف مش في القايمة.`;
        const raw = await model(prompt, true, 0.2);
        const parsed = JSON.parse(raw);
        const tasks = (parsed.tasks || [])
            .filter((task: any) => employeeById(String(task.employeeId)))
            .map((task: any) => ({
                job_id: jobId,
                employee_id: String(task.employeeId),
                employee_name: employeeById(String(task.employeeId))!.name,
                title: String(task.title || '').slice(0, 200),
                brief: String(task.brief || '').slice(0, 4000),
                status: 'pending',
            }));
        if (!tasks.length) throw new Error('director returned no valid tasks');
        await db.from('tasks').insert(tasks);
        await db.from('jobs').update({ status: 'planned', note: String(parsed.note || '').slice(0, 500) }).eq('id', jobId);
        return { done: false, step: 'planned' };
    }

    // 2) تنفيذ مهمة واحدة في كل نداء
    const { data: pending } = await db
        .from('tasks')
        .select('*')
        .eq('job_id', jobId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(1);

    if (pending && pending.length) {
        const task = pending[0];
        const employee = employeeById(task.employee_id) || { name: task.employee_name, duty: '' };
        await db.from('tasks').update({ status: 'running' }).eq('id', task.id);
        try {
            const prompt = `إنت ${employee.name} في شركة مستر محمد صلاح التعليمية. شغلتك: ${employee.duty}.
مهمتك من المدير الأكاديمي: ${task.title}
${task.brief}

طلب المالك الأصلي: """${job.request}"""

اكتب الشغل النهائي نفسه جاهز للاستخدام: عربي في الشرح والتعليمات، والمحتوى الإنجليزي إنجليزي.
ماتكتبش كلام عن نفسك. لو المطلوب مش كفاية، اكتب في الآخر سطر: "محتاج من المالك: ..." وقول إيه الناقص.`;
            const content = await model(prompt, false, 0.6);
            const { data: output } = await db
                .from('outputs')
                .insert({ job_id: jobId, task_id: task.id, employee_id: task.employee_id, content })
                .select()
                .single();
            await db.from('tasks').update({ status: 'done', output_id: output?.id ?? null }).eq('id', task.id);
        } catch (problem) {
            await db
                .from('tasks')
                .update({ status: 'failed', error: String((problem as Error)?.message || problem).slice(0, 500) })
                .eq('id', task.id);
            throw problem;
        }
        return { done: false, step: 'task' };
    }

    // 3) المراجعة والتجميع بعد ما كل المهام تخلص
    const { data: results } = await db
        .from('tasks')
        .select('employee_name, status, outputs(content)')
        .eq('job_id', jobId)
        .eq('status', 'done');
    const body = (results || [])
        .map((row: any) => `## ${row.employee_name}\n${row.outputs?.[0]?.content || row.outputs?.content || ''}`)
        .join('\n\n');
    if (!body) throw new Error('every task failed');
    const assembled = await model(
        `إنت المدير الأكاديمي. راجع شغل الموظفين ده واجمعه في ملف واحد مرتب للمالك.
الطلب الأصلي: """${job.request}"""

${body}

اكتب الملف النهائي: عنوان، ثم الأجزاء بترتيب منطقي، من غير تكرار. في الآخر قسم صغير "اللي محتاج قرارك".`,
        false,
        0.3,
    );
    const { data: final } = await db
        .from('outputs')
        .insert({ job_id: jobId, task_id: null, employee_id: 'director', content: assembled, is_final: true })
        .select()
        .single();
    await db.from('approvals').insert({ job_id: jobId, output_id: final?.id ?? null, status: 'pending' });
    await db.from('jobs').update({ status: 'ready_for_approval' }).eq('id', jobId);
    return { done: true, step: 'assembled' };
}

Deno.serve(async (request: Request) => {
    const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
        'access-control-allow-methods': 'POST, OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

    if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'not_configured', missing: ['SUPABASE_URL', 'SERVICE_ROLE'] }, 503);
    if (!GEMINI_API_KEY) return json({ error: 'not_configured', missing: ['GEMINI_API_KEY'] }, 503);

    const authorization = request.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data: userData, error: userError } = await db.auth.getUser(token);
    if (userError || !userData?.user) return json({ error: 'unauthorized' }, 401);

    let payload: { jobId?: string } = {};
    try {
        payload = await request.json();
    } catch (_problem) {
        /* body مش JSON */
    }
    const url = new URL(request.url);
    const jobId = String(payload.jobId || url.searchParams.get('jobId') || '');
    if (!jobId) return json({ error: 'jobId_required' }, 400);

    try {
        const result = await step(jobId);
        if (!result.done) chain(jobId, authorization);
        return json({ jobId, ...result });
    } catch (problem) {
        await failJob(jobId, problem);
        return json({ jobId, error: 'failed', message: String((problem as Error)?.message || problem).slice(0, 500) }, 500);
    }
});
