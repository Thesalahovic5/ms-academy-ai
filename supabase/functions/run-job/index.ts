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
/* نفس قوالب الورق اللي البرنامج بيستخدمها — نسخة من app/src/examdoc.ts (متعدّلش هنا، عدّل الأصل وانسخ). */
import { asTemplate, docHtml, examHtml, parseExam } from './examdoc.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
/* موديل احتياطي (Groq): بيتنادي لو كل موديلات جوجل رجّعت مشغول أو فشلت. */
const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') || '';
const GROQ_MODEL = Deno.env.get('GROQ_MODEL') || 'openai/gpt-oss-120b';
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

/* خطأ مؤقت: الموديل المجاني بيرفض أحيانًا لأن الطلب عليه عالي ("high demand").
   ده مش فشل الشغل، ده ازدحام — بنعيد المحاولة، ولو فضل، بنسيب الشغل في مكانه ونحاول تاني بعد شوية. */
class TransientError extends Error {
    constructor(message: string) {
        super(message);
    }
}

const TRANSIENT = /high demand|overloaded|temporarily|try again|rate limit|unavailable|deadline exceeded|timeout|resource exhausted|quota/i;
const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

class PrivacyError extends Error {
    findings: string[];
    constructor(findings: string[]) {
        super(`privacy_blocked: ${findings.join(', ')}`);
        this.findings = findings;
    }
}

/* الموديل الأساسي، وبعده بدائل لو الخدمة المجانية رفضت بسبب الازدحام.
   الاسم اللي مش موجود بنعديه (404) بدل ما نفشّل الشغل. */
const MODELS = [GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(
    (name, index, all) => Boolean(name) && all.indexOf(name) === index,
);

/* الموديل الاحتياطي: Groq بنفس شكل OpenAI. بيرجّع نص الرد أو يرمي خطأ واضح. */
async function groq(prompt: string, json = false, temperature = 0.4): Promise<string> {
    if (!GROQ_API_KEY) throw new Error('groq_not_configured');
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({
            model: GROQ_MODEL,
            temperature,
            messages: [{ role: 'user', content: prompt }],
            ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`groq: ${data?.error?.message || response.status}`);
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('groq: empty answer');
    return text;
}

async function model(prompt: string, json = false, temperature = 0.4): Promise<string> {
    const findings = privacyFindings(prompt);
    if (findings.length) throw new PrivacyError(findings);
    const waits = [800, 2500, 6000];
    let lastMessage = '';
    for (const modelName of MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelName,
        )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
        for (let attempt = 0; attempt <= waits.length; attempt += 1) {
            if (attempt) await new Promise((resolve) => setTimeout(resolve, waits[attempt - 1]));
            let response: Response;
            try {
                response = await fetch(url, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ role: 'user', parts: [{ text: prompt }] }],
                        generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
                    }),
                });
            } catch (problem) {
                /* الشبكة نفسها اتعثرت: برضه مؤقت */
                lastMessage = String((problem as Error)?.message || problem);
                continue;
            }
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                const message = String(data?.error?.message || response.status);
                lastMessage = `${modelName}: ${message}`;
                if (response.status === 404) break; // الموديل ده مش متاح، نجرب اللي بعده
                if (TRANSIENT_STATUS.has(response.status) || TRANSIENT.test(message)) continue;
                throw new Error(`gemini: ${message}`);
            }
            const text = (data.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || '').join('').trim();
            if (!text) {
                lastMessage = `${modelName}: empty answer`;
                continue;
            }
            return text;
        }
    }
    /* كل موديلات جوجل فشلت: بنجرب الموديل الاحتياطي قبل ما نسيب الشغل يوقف. */
    if (GROQ_API_KEY) {
        for (let attempt = 0; attempt <= waits.length; attempt += 1) {
            if (attempt) await new Promise((resolve) => setTimeout(resolve, waits[attempt - 1]));
            try {
                return await groq(prompt, json, temperature);
            } catch (problem) {
                lastMessage = String((problem as Error)?.message || problem);
            }
        }
    }
    throw new TransientError(lastMessage.slice(0, 200) || 'busy');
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
    const request = fetch(`${FUNCTION_URL}?jobId=${jobId}`, {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ jobId }),
    }).catch(() => undefined);
    /* الخطوة الجاية لازم تخرج قبل ما الدالة تتقفل — من غير كده الشغل بيقف
       لما المتصفح يقفل. EdgeRuntime.waitUntil بيسيب النداء عايش لحد ما يتبعت. */
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(request);
    else void request;
}

const MAX_TRANSIENT_RETRIES = Number(Deno.env.get('MAX_TRANSIENT_RETRIES') || 10);
const DAILY_JOB_CAP = Number(Deno.env.get('DAILY_JOB_CAP') || 20);
const MAX_REQUEST_CHARS = 3000;

class GuardError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

/* التسليم التلقائي: أول ما الشغل يخلص، الملفات بتتكتب في deliveries بحالة requested
   من غير ما صاحب الحساب يفتح البرنامج ولا يوافق. الجسر هو اللي بيقرا الصفوف دي
   ويبعتها على واتسابه، والبرنامج بيعرض الحالة زي ما هي. لو الصفوف موجودة مانكررش. */
async function queueDelivery(jobId: string): Promise<void> {
    const { data: existing } = await db.from('deliveries').select('id').eq('job_id', jobId).limit(1);
    if (existing && existing.length) return;
    const { data: final } = await db
        .from('outputs')
        .select('content')
        .eq('job_id', jobId)
        .eq('is_final', true)
        .order('created_at', { ascending: false })
        .limit(1);
    const text = String((final && final[0] && final[0].content) || '');
    if (!text) return;
    const { data: jobRow } = await db.from('jobs').select('*').eq('id', jobId).limit(1);
    const template = asTemplate(jobRow && jobRow[0] && jobRow[0].template);
    const exam = parseExam(text);
    const files = exam
        ? [
              { file_name: `${exam.title} - Student.html`, mime: 'text/html', content: examHtml(exam, false, template) },
              { file_name: `${exam.title} - Teacher.html`, mime: 'text/html', content: examHtml(exam, true, template) },
          ]
        : [{ file_name: `work-${jobId.slice(0, 8)}.html`, mime: 'text/html', content: docHtml('', text, template) }];
    const { error } = await db.from('deliveries').insert(files.map((file) => ({ job_id: jobId, ...file })));
    if (error) throw new Error(`delivery: ${error.message}`);
    await db.from('jobs').update({ delivery: 'requested' }).eq('id', jobId);
}

/* لو التسليم نفسه اتعثر، الشغل مابيفشلش: الحالة تفضل ready_for_approval
   والبرنامج بيكتب صفوف التسليم وقت الموافقة زي الأول. */
async function deliverQuietly(jobId: string): Promise<void> {
    try {
        await queueDelivery(jobId);
    } catch (problem) {
        console.error('delivery_failed', jobId, String((problem as Error)?.message || problem));
    }
}

async function step(jobId: string, ownerId: string): Promise<{ done: boolean; step: string }> {
    const { data: job, error } = await db.from('jobs').select('*').eq('id', jobId).single();
    if (error || !job) throw new GuardError(404, 'job_not_found', 'job not found');
    /* الدالة شغالة بمفتاح الخدمة، فلازم نتأكد بنفسنا إن الشغل بتاع صاحب التوكن. */
    if (job.owner_id !== ownerId) throw new GuardError(403, 'not_your_job', 'job belongs to another account');
    if (String(job.request || '').length > MAX_REQUEST_CHARS) {
        throw new GuardError(413, 'request_too_long', `الطلب أطول من ${MAX_REQUEST_CHARS} حرف. اختصره شوية وجرّب تاني.`);
    }
    if (job.status === 'queued') {
        /* سقف يومي لحماية الحصة المجانية: بنعد الشغل اللي اتعمل في آخر ٢٤ ساعة. */
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const { count } = await db
            .from('jobs')
            .select('id', { count: 'exact', head: true })
            .eq('owner_id', ownerId)
            .gte('created_at', since);
        if ((count ?? 0) > DAILY_JOB_CAP) {
            throw new GuardError(429, 'daily_cap', `وصلت لحد ${DAILY_JOB_CAP} طلب في اليوم على الخطة المجانية. جرّب تاني بكرة.`);
        }
    }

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
{"tasks":[{"employeeId":"<id من القايمة>","title":"<عنوان قصير>","brief":"<المطلوب بالتفصيل>"}],"note":"<سطر واحد قصير بالعامية المصرية يقول إيه اللي هيحصل، من غير كلمات فصحى غريبة ومن غير أسماء مخترعة>"}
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
ماتكتبش كلام عن نفسك، وماتسألش المالك أي سؤال، وماتحطش ملاحظة عن نسخة جاية ولا عن حاجة ناقصة: الورقة دي نسخة نهائية للطبع، ولو حاجة مش متوفرة اكمل من غيرها. واملا صفحة كاملة زي ملازمه: شرح كافي + أمثلة محلولة + تدريب قصير بالإجابات.`;
            let content = await model(prompt, false, 0.6);
            /* الورقة لازم تملأ صفحة: لو الرد قصير بنطلب منه مرة واحدة يوسّع على نفس الموضوع. */
            if (content.trim().length < 1400) {
                content = await model(
                    prompt +
                        '\n\nالنسخة اللي فاتت قصيرة. اكتبها من الأول وأوسع: أمثلة محلولة أكتر، وتدريبات أكتر على نفس الموضوع، وشرح أوضح لكل نقطة. من غير تكرار ومن غير كلام زيادة.',
                    false,
                    0.5,
                );
            }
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
    const isExam = /امتحان|اختبار|exam|quiz|test/i.test(String(job.request));
    if (isExam) {
        const exam = await buildExam(job.request, body);
        const { data: finalExam, error: examError } = await db
            .from('outputs')
            .insert({ job_id: jobId, task_id: null, employee_id: 'director', content: JSON.stringify(exam), is_final: true })
            .select()
            .single();
        if (examError) throw new Error(`save output: ${examError.message}`);
        const { error: apprError } = await db.from('approvals').insert({ job_id: jobId, output_id: finalExam?.id ?? null, status: 'pending' });
        if (apprError) throw new Error(`save approval: ${apprError.message}`);
        await db.from('jobs').update({ status: 'ready_for_approval' }).eq('id', jobId);
        await deliverQuietly(jobId);
        return { done: true, step: 'assembled' };
    }
    /* طلب بموظف واحد: شغله هو الملف النهائي نفسه — من غير نداء موديل زيادة، أسرع بكتير. */
    const singleTask = (results || []).length === 1;
    let assembled = singleTask
        ? body
        : await model(
        `إنت المدير الأكاديمي. راجع شغل الموظفين ده واجمعه في ملف واحد مرتب للمالك.
الطلب الأصلي: """${job.request}"""

${body}

اكتب الملف النهائي: عنوان، ثم الأجزاء بترتيب منطقي، من غير تكرار.
اكتب بعامية مصرية بسيطة ومباشرة زي ما مدرس بيتكلم مع زميله: جمل قصيرة، وأسماء حقيقية للأشياء (شرح، تدريبات، ملزمة، سكريبت، ورقة امتحان). ماتستخدمش كلمات فصحى غريبة ولا أسماء مخترعة ولا كلام تسويقي.`,
        false,
        0.3,
    );
    if (assembled.trim().length < 1600) {
        assembled = await model(
            `إنت المدير الأكاديمي. الملف ده قصير أوي على ملزمة تتحط قدام الطلبة. وسّعه بنفس المحتوى والموضوع.
الطلب الأصلي: """${job.request}"""

${assembled}

اكتب النسخة الأوسع: نفس الأجزاء، وشرح أوضح، وأمثلة محلولة أكتر، وتدريبات أكتر بالإجابات. من غير كلام عن نفسك ومن غير أي سؤال للمالك.`,
            false,
            0.4,
        );
    }
    const { data: final } = await db
        .from('outputs')
        .insert({ job_id: jobId, task_id: null, employee_id: 'director', content: assembled, is_final: true })
        .select()
        .single();
    const { error: apprError2 } = await db.from('approvals').insert({ job_id: jobId, output_id: final?.id ?? null, status: 'pending' });
    if (apprError2) throw new Error(`save approval: ${apprError2.message}`);
    await db.from('jobs').update({ status: 'ready_for_approval' }).eq('id', jobId);
    await deliverQuietly(jobId);
    return { done: true, step: 'assembled' };
}

/* معيار الامتحان: ٦ أسئلة × ٥ درجات = ٣٠، ومفردات إجبارية.
   الدرجات بتتحسب في الكود، مش بيطلبها الموديل. لو الرد ناقص بنعيد مرة وبعدين بنفشل بصراحة. */
type ExamQuestion = { n: number; type: string; q: string; options?: string[]; answer: string; marks: number };
type ExamDoc = { title: string; grade: string; questions: ExamQuestion[]; vocabulary: { word: string; meaning: string; example: string }[]; total: number };

function validExam(raw: any): ExamDoc | null {
    if (!raw || !Array.isArray(raw.questions) || raw.questions.length < 6) return null;
    const questions = raw.questions.slice(0, 6).map((item: any, index: number) => ({
        n: index + 1,
        type: String(item.type || 'mcq'),
        q: String(item.q || '').trim(),
        options: Array.isArray(item.options) ? item.options.map((o: any) => String(o)) : undefined,
        answer: String(item.answer || '').trim(),
        marks: 5,
    }));
    if (questions.some((item: ExamQuestion) => !item.q || !item.answer)) return null;
    const vocabulary = (Array.isArray(raw.vocabulary) ? raw.vocabulary : [])
        .map((item: any) => ({ word: String(item.word || '').trim(), meaning: String(item.meaning || '').trim(), example: String(item.example || '').trim() }))
        .filter((item: any) => item.word && item.meaning);
    if (vocabulary.length < 6) return null;
    return { title: String(raw.title || 'Exam'), grade: String(raw.grade || ''), questions, vocabulary: vocabulary.slice(0, 12), total: 30 };
}

async function buildExam(request: string, staffWork: string): Promise<ExamDoc> {
    const prompt = `إنت المدير الأكاديمي. اطلب امتحان إنجليزي كامل بناءً على طلب المالك وشغل الموظفين.
الطلب: \"\"\"${request}\"\"\"
شغل الموظفين:
${staffWork.slice(0, 12000)}

رجّع JSON بالشكل ده بالظبط، من غير أي كلام برّاه:
{"title":"<عنوان الامتحان بالإنجليزي>","grade":"<الصف>","questions":[{"type":"mcq|correct|rearrange|short","q":"<السؤال بالإنجليزي>","options":["a","b","c","d"],"answer":"<الإجابة>"}],"vocabulary":[{"word":"","meaning":"<المعنى بالعربي>","example":"<جملة إنجليزي>"}]}
شروط إجبارية: ٦ أسئلة بالظبط، وكل سؤال له إجابة. قسم مفردات فيه ٨ كلمات على الأقل من موضوع الامتحان. options للاختيار من متعدد بس.`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const raw = await model(prompt, true, attempt ? 0.2 : 0.4);
        try {
            const doc = validExam(JSON.parse(raw));
            if (doc) return doc;
        } catch (_problem) {
            /* JSON مش سليم، نعيد */
        }
    }
    throw new Error('exam_incomplete: الموديل ماجابش ٦ أسئلة ومفردات كاملة بعد محاولتين');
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
    if (!GEMINI_API_KEY && !GROQ_API_KEY) return json({ error: 'not_configured', missing: ['GEMINI_API_KEY', 'GROQ_API_KEY'] }, 503);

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
    /* فحص حقيقي للموديل الاحتياطي: بيرجّع رد فعلي من الموديل، مش مجرد «متظبط». */
    /* قائمة الموديلات المتاحة على حساب Groq ده (الفحص بس، من غير أي بيانات). */
    if ((payload as { models?: boolean }).models) {
        const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + GROQ_API_KEY } });
        const d = await r.json().catch(() => ({}));
        return json({ ok: r.ok, status: r.status, ids: (d?.data || []).map((x: { id: string }) => x.id) });
    }

    if ((payload as { probe?: boolean }).probe) {
        const started = Date.now();
        try {
            const text = await groq('اكتب جملة عربية واحدة قصيرة تقول إن الموديل الاحتياطي شغال.');
            return json({ ok: true, provider: 'groq', model: GROQ_MODEL, ms: Date.now() - started, text });
        } catch (problem) {
            return json({ ok: false, provider: 'groq', model: GROQ_MODEL, error: String((problem as Error)?.message || problem) }, 502);
        }
    }

    const url = new URL(request.url);
    const jobId = String(payload.jobId || url.searchParams.get('jobId') || '');
    if (!jobId) return json({ error: 'jobId_required' }, 400);

    try {
        const result = await step(jobId, userData.user.id);
        if (!result.done) chain(jobId, authorization);
        return json({ jobId, ...result });
    } catch (problem) {
        if (problem instanceof TransientError) {
            /* الموديل مشغول: مابنكتبش «فشل». بنسيب الشغل زي ما هو، بنسجل إننا بنحاول، وبنعيد بعد شوية. */
            const { data: current } = await db.from('jobs').select('attempts').eq('id', jobId).single();
            const attempts = Number((current as any)?.attempts || 0) + 1;
            if (attempts > MAX_TRANSIENT_RETRIES) {
                await failJob(
                    jobId,
                    new Error('خدمة الموديل المجانية كانت مشغولة لفترة طويلة. الطلب محفوظ زي ما هو — اضغط «جرّب تاني» بعد شوية.'),
                );
                return json({ jobId, error: 'busy', attempts }, 503);
            }
            await db
                .from('jobs')
                .update({ attempts, note: 'الموديل مشغول دلوقتي، بيحاول تاني…' })
                .eq('id', jobId);
            /* بنستنى شوية جوه نفس النداء وبعدين بننادي نفسنا تاني — مابنعتمدش على إن الدالة
               تفضل عايشة بعد الرد. العميل مش مستني الرد أصلًا. */
            await new Promise((resolve) => setTimeout(resolve, 8000));
            chain(jobId, authorization);
            return json({ jobId, retrying: true, attempts });
        }
        if (problem instanceof GuardError) {
            /* رفض الحماية: مانكتبش فشل على شغل مش بتاع المتصل. */
            if (problem.code === 'daily_cap' || problem.code === 'request_too_long') await failJob(jobId, problem);
            return json({ jobId, error: problem.code, message: problem.message }, problem.status);
        }
        await failJob(jobId, problem);
        return json({ jobId, error: 'failed', message: String((problem as Error)?.message || problem).slice(0, 500) }, 500);
    }
});
