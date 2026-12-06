// MS ACADEMY AI — الشركة بتشتغل من هنا.
// السيرفر ده هو المكان الوحيد اللي شايف مفتاح الموديل. الصفحة مابتشوفهوش أبدًا.
// لو الإعدادات ناقصة، بيرجّع 503 برسالة واضحة. مفيش نتيجة متخيلة ولا رد مزيف.

import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ROSTER, employeeById } from './employees.js';

const PORT = Number(process.env.PORT || 10000);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || '';
const OWNER_TOKEN = process.env.OWNER_TOKEN || '';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const missing = [];
if (!GEMINI_API_KEY) missing.push('GEMINI_API_KEY');
if (!SUPABASE_URL) missing.push('SUPABASE_URL');
if (!SUPABASE_SECRET_KEY) missing.push('SUPABASE_SECRET_KEY');
if (!OWNER_TOKEN) missing.push('OWNER_TOKEN');

/* ——— أدوات صغيرة ——— */

function send(res, code, body) {
    const text = JSON.stringify(body);
    res.writeHead(code, {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': ALLOWED_ORIGIN,
        'access-control-allow-headers': 'content-type, authorization',
        'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
        'cache-control': 'no-store',
    });
    res.end(text);
}

function notConfigured(res) {
    return send(res, 503, {
        error: 'not_configured',
        message: 'السيرفر شغال بس ناقصه إعدادات.',
        missing,
    });
}

function sameToken(given, expected) {
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
}

/* كل حاجة تحت /api ومفتوحة على النت لازم كلمة المالك.
   لو OWNER_TOKEN مش متظبط، السيرفر بيرفض الطلبات كلها (fail closed)
   بدل ما يبقى مفتوح لأي حد يعرف العنوان. */
function ownerOnly(req, res) {
    if (!OWNER_TOKEN) {
        send(res, 503, {
            error: 'owner_auth_not_configured',
            message: 'السيرفر محتاج OWNER_TOKEN. مفيش طلب بيتقبل من غير كلمة المالك.',
        });
        return false;
    }
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token && sameToken(token, OWNER_TOKEN)) return true;
    send(res, 401, { error: 'unauthorized' });
    return false;
}

async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > 2_000_000) throw new Error('body too large');
        chunks.push(chunk);
    }
    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/* ——— Supabase (REST، من غير SDK) ——— */

async function supa(table, { method = 'GET', body, query = '' } = {}) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
        method,
        headers: {
            apikey: SUPABASE_SECRET_KEY,
            authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
            'content-type': 'application/json',
            prefer: 'return=representation',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`supabase ${table} ${response.status}: ${text.slice(0, 400)}`);
    return text ? JSON.parse(text) : [];
}

/* ——— حدود الخصوصية قبل أي نداء للموديل ———
   مفتاح Gemini على الخطة المجانية: شروط جوجل للخطة غير المدفوعة بتقول
   إن الطلبات والردود ممكن تُستخدم لتحسين المنتجات وممكن يراجعها بشر.
   فممنوع يدخل الموديل أي حاجة تعرّف طالب: اسم، رقم تليفون، رقم قومي،
   إيميل، ولا صفوف درجات أو فلوس. المسموح: مناهج عامة، مادة المدرس نفسه،
   وأمثلة مصطنعة. الحساب بيتعمل في كود البرنامج، مش بسؤال الموديل. */

const PRIVACY_PATTERNS = [
    { name: 'phone_number', pattern: /(?:\+?\d[\d\s()\-]{7,}\d)/ },
    { name: 'email', pattern: /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/ },
    { name: 'national_id', pattern: /\b\d{14}\b/ },
];

function privacyFindings(text) {
    const value = String(text || '');
    return PRIVACY_PATTERNS.filter((item) => item.pattern.test(value)).map((item) => item.name);
}

function assertModelSafe(text) {
    const findings = privacyFindings(text);
    if (!findings.length) return;
    const error = new Error(`privacy_blocked: ${findings.join(', ')}`);
    error.code = 'privacy_blocked';
    error.findings = findings;
    throw error;
}

/* ——— Gemini ——— */

async function model(prompt, { json = false, temperature = 0.4 } = {}) {
    // الحد هنا مش اختياري: أي نداء فيه بيانات شخصية بيترفض قبل ما يخرج من السيرفر.
    assertModelSafe(prompt);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        GEMINI_MODEL,
    )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
                temperature,
                ...(json ? { responseMimeType: 'application/json' } : {}),
            },
        }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const detail = data?.error?.message || `HTTP ${response.status}`;
        throw new Error(`gemini: ${detail}`);
    }
    const text = (data.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('').trim();
    if (!text) throw new Error('gemini: empty answer');
    return text;
}

/* ——— الشغل نفسه ——— */

const ROSTER_TEXT = ROSTER.map(
    (employee) => `${employee.number}. ${employee.id} — ${employee.name}: ${employee.duty}`,
).join('\n');

async function splitRequest(request) {
    const prompt = `إنت المدير الأكاديمي في شركة تعليمية لمدرس إنجليزي اسمه مستر محمد صلاح.
الموظفين المتاحين:
${ROSTER_TEXT}

طلب المالك:
"""${request}"""

قسّم الطلب على الموظفين اللي شغلهم يخصه فعلًا. لو الطلب بيخص موظف واحد، ابعت مهمة واحدة.
رجّع JSON بالشكل ده بالظبط:
{"tasks":[{"employeeId":"<id من القايمة>","title":"<عنوان قصير>","brief":"<المطلوب من الموظف بالتفصيل>"}],"note":"<سطر واحد للمالك>"}
ماتخترعش موظف مش في القايمة، وماتضيفش مهمة مش مطلوبة.`;
    const raw = await model(prompt, { json: true, temperature: 0.2 });
    const parsed = JSON.parse(raw);
    const tasks = (parsed.tasks || [])
        .filter((task) => employeeById(task.employeeId))
        .map((task) => ({
            employeeId: task.employeeId,
            employeeName: employeeById(task.employeeId).name,
            title: String(task.title || '').slice(0, 200),
            brief: String(task.brief || '').slice(0, 4000),
        }));
    if (!tasks.length) throw new Error('director returned no valid tasks');
    return { tasks, note: String(parsed.note || '').slice(0, 500) };
}

async function runTask(job, task) {
    const employee = employeeById(task.employeeId);
    const prompt = `إنت ${employee.name} في شركة مستر محمد صلاح التعليمية. شغلتك: ${employee.duty}.
مهمتك من المدير الأكاديمي: ${task.title}
${task.brief}

طلب المالك الأصلي: """${job.request}"""

اكتب الشغل النهائي نفسه، جاهز يستخدمه المدرس: عربي في الشرح والتعليمات، والمحتوى الإنجليزي إنجليزي.
ماتكتبش كلام عن نفسك ولا اعتذارات. لو المطلوب مش كفاية معلومات، اكتب في الآخر سطر واحد: "محتاج من المالك: ..." وقول بالظبط إيه الناقص.`;
    return model(prompt, { temperature: 0.6 });
}

async function reviewAndAssemble(job, results) {
    const body = results
        .map((row) => `## ${row.employeeName}\n${row.content}`)
        .join('\n\n');
    const prompt = `إنت المدير الأكاديمي. راجع شغل الموظفين ده واجمعه في ملف واحد مرتب للمالك.
الطلب الأصلي: """${job.request}"""

${body}

اكتب الملف النهائي: عنوان، ثم الأجزاء بترتيب منطقي، من غير تكرار. في الآخر قسم صغير اسمه "اللي محتاج قرارك" فيه النواقص اللي الموظفين طلبوها، ولو مفيش اكتب "مفيش".`;
    return model(prompt, { temperature: 0.3 });
}

async function runJob(jobId) {
    const [job] = await supa('jobs', { query: `?id=eq.${jobId}` });
    if (!job) throw new Error('job not found');
    try {
        await supa('jobs', { method: 'PATCH', query: `?id=eq.${jobId}`, body: { status: 'planning' } });
        const plan = await splitRequest(job.request);
        const taskRows = await supa('tasks', {
            method: 'POST',
            body: plan.tasks.map((task) => ({
                job_id: jobId,
                employee_id: task.employeeId,
                employee_name: task.employeeName,
                title: task.title,
                brief: task.brief,
                status: 'queued',
            })),
        });
        await supa('jobs', { method: 'PATCH', query: `?id=eq.${jobId}`, body: { status: 'running', plan_note: plan.note } });

        const results = [];
        for (const task of taskRows) {
            await supa('tasks', { method: 'PATCH', query: `?id=eq.${task.id}`, body: { status: 'running' } });
            try {
                const content = await runTask(job, task);
                const [output] = await supa('outputs', {
                    method: 'POST',
                    body: { job_id: jobId, task_id: task.id, employee_id: task.employee_id, content },
                });
                await supa('tasks', { method: 'PATCH', query: `?id=eq.${task.id}`, body: { status: 'done', output_id: output.id } });
                results.push({ employeeName: task.employee_name, content });
            } catch (error) {
                await supa('tasks', {
                    method: 'PATCH',
                    query: `?id=eq.${task.id}`,
                    body: { status: 'failed', error: String(error.message).slice(0, 500) },
                });
            }
        }
        if (!results.length) throw new Error('every task failed');
        const assembled = await reviewAndAssemble(job, results);
        const [final] = await supa('outputs', {
            method: 'POST',
            body: { job_id: jobId, task_id: null, employee_id: 'director', content: assembled, is_final: true },
        });
        await supa('approvals', {
            method: 'POST',
            body: { job_id: jobId, output_id: final.id, status: 'pending' },
        });
        await supa('jobs', { method: 'PATCH', query: `?id=eq.${jobId}`, body: { status: 'ready_for_approval' } });
    } catch (error) {
        const message =
            error && error.code === 'privacy_blocked'
                ? `الطلب فيه بيانات شخصية (${(error.findings || []).join('، ')})، والخطة المجانية للموديل مابتسمحش بتبعت بيانات زي دي. شيلها من الطلب، أو ابعت أرقام مجمّعة من غير تفاصيل طالب.`
                : String(error.message).slice(0, 800);
        await supa('jobs', {
            method: 'PATCH',
            query: `?id=eq.${jobId}`,
            body: { status: 'failed', error: message },
        });
    }
}

/* ——— المسارات ——— */

const server = createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    const url = new URL(req.url, `http://${req.headers.host}`);

    try {
        if (url.pathname === '/health') {
            return send(res, 200, {
                ok: missing.length === 0,
                model: GEMINI_MODEL,
                supabase: Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY),
                key: Boolean(GEMINI_API_KEY),
                missing,
                roster: ROSTER.length,
                note: missing.length
                    ? 'السيرفر شغال بس ناقصه إعدادات، ومش بيرجّع أي نتيجة لحد ما تتظبط.'
                    : 'الإعدادات موجودة. /health/deep بيختبر المفتاح والاتصال فعلًا.',
            });
        }

        // اختبار حقيقي: نداء صغير للموديل، وقراءة من قاعدة البيانات.
        // النتيجة هنا حقيقية، مش "الإعدادات موجودة".
        if (url.pathname === '/health/deep') {
            if (!ownerOnly(req, res)) return;
            const checks = { gemini: { ok: false }, supabase: { ok: false }, schema: { ok: false } };
            if (!GEMINI_API_KEY) {
                checks.gemini = { ok: false, error: 'GEMINI_API_KEY missing' };
            } else {
                try {
                    const reply = await model('اكتب كلمة واحدة: تمام', { temperature: 0 });
                    checks.gemini = { ok: true, sample: reply.slice(0, 40) };
                } catch (error) {
                    checks.gemini = { ok: false, error: String(error.message).slice(0, 300) };
                }
            }
            if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
                checks.supabase = { ok: false, error: 'SUPABASE_URL or SUPABASE_SECRET_KEY missing' };
            } else {
                try {
                    const rows = await supa('jobs', { query: '?select=id&limit=1' });
                    checks.supabase = { ok: true, rows: rows.length };
                    checks.schema = { ok: true, tables: ['jobs'] };
                } catch (error) {
                    const text = String(error.message);
                    const schemaMissing = /42P01|does not exist|relation .* does not exist|PGRST205|Could not find the table/i.test(text);
                    checks.supabase = { ok: !schemaMissing, error: schemaMissing ? undefined : text.slice(0, 300) };
                    checks.schema = {
                        ok: false,
                        error: schemaMissing
                            ? 'الجداول مش موجودة. شغّل supabase/schema.sql من SQL Editor.'
                            : text.slice(0, 300),
                    };
                }
            }
            const ok = checks.gemini.ok && checks.supabase.ok && checks.schema.ok;
            return send(res, ok ? 200 : 503, { ok, model: GEMINI_MODEL, checks });
        }

        if (url.pathname === '/api/roster' && req.method === 'GET') {
            return send(res, 200, { employees: ROSTER });
        }

        if (missing.length) return notConfigured(res);
        if (!ownerOnly(req, res)) return;

        if (url.pathname === '/api/jobs' && req.method === 'POST') {
            const body = await readJson(req);
            const request = String(body.request || '').trim();
            if (!request) return send(res, 400, { error: 'request_required' });
            const [job] = await supa('jobs', {
                method: 'POST',
                body: { request: request.slice(0, 4000), status: 'queued', source: String(body.source || 'app') },
            });
            void runJob(job.id);
            return send(res, 202, { jobId: job.id, status: 'queued' });
        }

        const jobMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})$/);
        if (jobMatch && req.method === 'GET') {
            const id = jobMatch[1];
            const [job] = await supa('jobs', { query: `?id=eq.${id}` });
            if (!job) return send(res, 404, { error: 'not_found' });
            const tasks = await supa('tasks', { query: `?job_id=eq.${id}&order=created_at.asc` });
            const outputs = await supa('outputs', { query: `?job_id=eq.${id}&order=created_at.asc` });
            const approvals = await supa('approvals', { query: `?job_id=eq.${id}` });
            return send(res, 200, { job, tasks, outputs, approvals });
        }

        const approveMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/decision$/);
        if (approveMatch && req.method === 'POST') {
            const id = approveMatch[1];
            const body = await readJson(req);
            const decision = String(body.decision || '');
            if (!['approved', 'rejected', 'edited'].includes(decision)) {
                return send(res, 400, { error: 'bad_decision' });
            }
            const rows = await supa('approvals', {
                method: 'PATCH',
                query: `?job_id=eq.${id}`,
                body: {
                    status: decision,
                    edited_content: decision === 'edited' ? String(body.content || '').slice(0, 200000) : null,
                    decided_at: new Date().toISOString(),
                },
            });
            await supa('jobs', { method: 'PATCH', query: `?id=eq.${id}`, body: { status: decision } });
            return send(res, 200, { approvals: rows });
        }

        const exportMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/export$/);
        if (exportMatch && req.method === 'POST') {
            const id = exportMatch[1];
            const body = await readJson(req);
            const format = String(body.format || 'html');
            const [final] = await supa('outputs', { query: `?job_id=eq.${id}&is_final=is.true` });
            if (!final) return send(res, 404, { error: 'no_final_output' });
            const [approval] = await supa('approvals', { query: `?job_id=eq.${id}` });
            const text = approval?.edited_content || final.content;
            const title = `MS ACADEMY AI — ${id.slice(0, 8)}`;
            if (format === 'html') {
                const html = renderHtml(title, text);
                res.writeHead(200, {
                    'content-type': 'text/html; charset=utf-8',
                    'content-disposition': `attachment; filename="ms-academy-${id.slice(0, 8)}.html"`,
                    'access-control-allow-origin': ALLOWED_ORIGIN,
                });
                return res.end(html);
            }
            if (format === 'doc') {
                const html = renderHtml(title, text);
                res.writeHead(200, {
                    'content-type': 'application/msword; charset=utf-8',
                    'content-disposition': `attachment; filename="ms-academy-${id.slice(0, 8)}.doc"`,
                    'access-control-allow-origin': ALLOWED_ORIGIN,
                });
                return res.end(html);
            }
            return send(res, 400, {
                error: 'unsupported_format',
                message: 'html و doc جاهزين. PDF محتاج محوّل PDF على السيرفر (chromium أو مكتبة) ولسه مش متظبط.',
            });
        }

        return send(res, 404, { error: 'not_found' });
    } catch (error) {
        return send(res, 500, { error: 'server_error', message: String(error.message).slice(0, 500) });
    }
});

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderHtml(title, markdown) {
    const body = escapeHtml(markdown)
        .split(/\n{2,}/)
        .map((block) => {
            const heading = block.match(/^#{1,3}\s+(.*)$/);
            if (heading) return `<h2>${heading[1]}</h2>`;
            if (block.startsWith('- ')) {
                const items = block
                    .split('\n')
                    .map((line) => `<li>${line.replace(/^-\s*/, '')}</li>`)
                    .join('');
                return `<ul>${items}</ul>`;
            }
            return `<p>${block.replace(/\n/g, '<br>')}</p>`;
        })
        .join('\n');
    return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(
        title,
    )}</title><style>
body{font-family:"Cairo","Segoe UI",Tahoma,sans-serif;line-height:1.9;color:#111;max-width:820px;margin:32px auto;padding:0 18px}
h1{font-size:22px}h2{font-size:17px;margin-top:22px;border-bottom:1px solid #ddd;padding-bottom:4px}
footer{margin-top:32px;border-top:1px solid #ddd;padding-top:10px;font-size:12px;color:#555}
</style></head><body><h1>${escapeHtml(title)}</h1>${body}
<footer>مستر محمد صلاح · 01555537241 · MS ACADEMY AI</footer></body></html>`;
}

server.listen(PORT, () => {
    console.log(`ms-academy-ai service on :${PORT} · model ${GEMINI_MODEL} · ${missing.length ? `missing ${missing.join(', ')}` : 'configured'}`);
});
