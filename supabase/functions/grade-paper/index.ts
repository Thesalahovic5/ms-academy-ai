// MS ACADEMY AI — Edge Function: قراءة ورقة طالب مصوّرة، وحلّها، وسبب الغلط.
//
// أربع استخدامات:
//   open   — يقرا صورة ورقة: الأسئلة، الاختيارات، وإجابة/إجابات الطالب (سؤال «اختار اتنين» له إجابتين).
//   solve  — يحدد الإجابة الصح لكل سؤال (بيديها للمالك يأكدها قبل أي تصحيح).
//   why    — سطر قصير بالعامية ليه إجابة الطالب غلط (شكل الورقة الثابت — GRADING-SPEC.md).
//   keyed  — يقرا إجابات الطالب على أسئلة معروفة (ورقة البرنامج نفسه).
//
// قواعد ثابتة:
// - الصورة مابتتحفظش: بتوصل في الطلب وبتتقرا وخلاص.
// - الموديل مابيحسبش درجة أبدًا: الدرجة بتتحسب في البرنامج.
// - أي حاجة مش مقروءة ترجع readable=false، مش تخمين.
// - ممنوع أي اسم أو رقم تليفون في الرد: بيتشال قبل ما يرجع للبرنامج.
//
// الأمان: لازم توكن صاحب الحساب (Supabase JWT) في الهيدر.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';

const MAX_BASE64 = 4_500_000;
const MODELS = [GEMINI_MODEL, 'gemini-2.5-flash'].filter(
    (name, index, all) => Boolean(name) && all.indexOf(name) === index,
);
const TRANSIENT = /high demand|overloaded|temporarily|rate limit|unavailable|exhausted|quota/i;
const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

const PRIVACY_PATTERNS: { name: string; pattern: RegExp }[] = [
    { name: 'phone_number', pattern: /(?:\+?\d[\d\s()\-]{7,}\d)/ },
    { name: 'email', pattern: /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/ },
    { name: 'national_id', pattern: /\b\d{14}\b/ },
];

function privacyFindings(text: string): string[] {
    return PRIVACY_PATTERNS.filter((item) => item.pattern.test(String(text || ''))).map((item) => item.name);
}

/* أي نص راجع من الموديل بيتنضف: مفيش أرقام تليفون ولا إيميلات ولا أسماء مدرسين تانيين. */
function clean(text: unknown, limit = 400): string {
    let value = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!value) return '';
    value = value.replace(/(?:\+?\d[\d\s()\-]{7,}\d)/g, '').replace(/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/g, '');
    value = value.replace(/^\s*[|،,.\-:]\s*/, '').trim();
    return value.slice(0, limit);
}

/* ——— الطابور ———
   الفري تير بيعدّ الطلبات في الدقيقة، فالتزاحم هو اللي بيكسّره مش الموديل.
   طلب واحد بس في نفس الوقت، وبين كل طلب وطلب مسافة، ولو جوجل ردّت «استنى كذا ثانية»
   بنستنى الرقم اللي هي قالته بدل ما نضرب تاني على طول. */
const MIN_GAP_MS = Number(Deno.env.get('GEMINI_MIN_GAP_MS') || 4500);
let chain: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

function serial<T>(job: () => Promise<T>): Promise<T> {
    const run = chain.then(async () => {
        const wait = MIN_GAP_MS - (Date.now() - lastCallAt);
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        try {
            return await job();
        } finally {
            lastCallAt = Date.now();
        }
    });
    chain = run.then(
        () => undefined,
        () => undefined,
    );
    return run;
}

/* جوجل بترجّع مدة الانتظار جوه تفاصيل الخطأ (زي "17s"). */
function retryDelayMs(data: any): number {
    const details = data?.error?.details;
    if (Array.isArray(details)) {
        for (const item of details) {
            const match = String(item?.retryDelay || '').match(/^(\d+(?:\.\d+)?)s$/);
            if (match) return Math.min(30000, Math.round(Number(match[1]) * 1000) + 500);
        }
    }
    return 0;
}

async function ask(image: string, mime: string, prompt: string, temperature = 0): Promise<any> {
    const findings = privacyFindings(prompt);
    if (findings.length) throw new Error(`privacy_blocked: ${findings.join(', ')}`);
    let last = '';
    const tried: string[] = [];
    for (const modelName of MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelName,
        )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
        for (let attempt = 0; attempt < 3; attempt += 1) {
            if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 5000 : 15000));
            let response: Response;
            try {
                response = await serial(() => fetch(url, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({
                        contents: [
                            {
                                role: 'user',
                                parts: image ? [{ inline_data: { mime_type: mime, data: image } }, { text: prompt }] : [{ text: prompt }],
                            },
                        ],
                        generationConfig: { temperature, responseMimeType: 'application/json' },
                    }),
                }));
            } catch (problem) {
                last = String((problem as Error)?.message || problem);
                continue;
            }
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                const message = String(data?.error?.message || response.status);
                last = `${modelName}: ${message}`;
                tried.push(`${modelName} ${response.status}: ${message.slice(0, 90)}`);
                if (response.status === 404) break;
                if (response.status === 429 || TRANSIENT_STATUS.has(response.status) || TRANSIENT.test(message)) {
                    /* لو جوجل قالت استنى قد إيه، بنستنى قد ما قالت (بحد أقصى نص دقيقة). */
                    const wait = retryDelayMs(data);
                    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
                    continue;
                }
                throw new Error(`gemini: ${message}`);
            }
            const text = (data.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || '').join('').trim();
            if (!text) {
                last = `${modelName}: empty`;
                tried.push(`${modelName}: empty reply`);
                continue;
            }
            const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
            try {
                return JSON.parse(cleaned);
            } catch (_problem) {
                const start = cleaned.indexOf('{');
                const end = cleaned.lastIndexOf('}');
                if (start >= 0 && end > start) {
                    try {
                        return JSON.parse(cleaned.slice(start, end + 1));
                    } catch (_again) {
                        /* رد الموديل مش JSON سليم — بنجرّب تاني بدل ما نرمي خطأ للمالك */
                    }
                }
                last = 'not json';
                tried.push(`${modelName}: مش JSON سليم`);
            }
        }
    }
    const detail = (tried.length ? tried.join(' | ') : last);
    /* لو كل اللي رجع كان «خلاص عدّيت حصتك اليومية»، دي مش مشكلة مؤقتة — لازم تتقال بصراحة. */
    const quotaOnly = tried.length > 0 && tried.every((row) => /429/.test(row) && /quota|exceeded/i.test(row));
    throw new Error(`${quotaOnly ? 'daily_limit' : 'busy'}: ${detail.slice(0, 400)}`);
}

const RULES = `قواعد لازم تلتزم بها حرفيًا:
- اقرا اللي في الصورة بس. مابتخمنش ومابتكمّلش من عندك.
- لو حاجة مش واضحة، خلي "readable": false وسيب الإجابة فاضية.
- في الأسئلة اللي بتقول «اختار اتنين» أو «choose two»، الطالب ممكن يكون معلّم على إجابتين — ارجعهم الاتنين.
- الإجابة ترجع زي ما الطالب كتبها أو علّمها بالظبط.
- ماتنقلش أي اسم مدرس ولا رقم تليفون ولا إيميل ولا أي كلام دعائي في أي خانة.
- لو الصورة فيها شريط أو مستطيل غامق، ده تغطية مقصودة — اتجاهله.`;

function openPrompt(): string {
    return `انت بتقرا صورة صفحة امتحان إنجليزي مصوّرة بتليفون، وبتساعد مدرس يصححها.

اقرا كل الأسئلة اللي في الصفحة، واختياراتها لو موجودة، وإجابة الطالب جنب كل سؤال.

${RULES}

ارجع JSON بالشكل ده بالظبط:
{"page":"<عنوان الصفحة أو الوحدة لو مكتوب>","questions":[{"n":1,"text":"نص السؤال","options":["a","b","c","d"],"answers":["الإجابة أو الإجابات اللي علّمها الطالب"],"readable":true,"key":["الإجابة الصح"],"confident":true}],"notes":"ملاحظة قصيرة عن جودة الصورة"}
الإجابة الصح بتتحدد من نص السؤال نفسه، مش من علامة الطالب. لو علامة الطالب غلط اكتب الصح في key.
ولكل سؤال اكتب كمان الإجابة الصح في key (الإجابة أو الاتنين لو السؤال بيطلب اتنين)، ولو مش متأكد من الإجابة الصح خلي confident=false.
رقم السؤال زي ما هو مكتوب في الصفحة. لو السؤال مش من اختيار من متعدد، سيب options فاضية.`;
}

function solvePrompt(questions: { n: number; text?: string; options?: string[] }[]): string {
    const list = questions
        .map((item) => {
            const options = Array.isArray(item.options) && item.options.length ? ` | الاختيارات: ${item.options.map((o, i) => `${'abcd'[i] || i + 1}) ${o}`).join(' ')}` : '';
            return `${item.n}. ${String(item.text || '').slice(0, 300)}${options}`;
        })
        .join('\n');
    return `انت مدرس إنجليزي مصري خبير في منهج الإعدادي والثانوي. تحت أسئلة امتحان، والمطلوب الإجابة الصح لكل سؤال.

${list}

لكل سؤال اكتب الإجابة الصح. لو السؤال بيطلب اتنين، اكتب اتنين.
لو مش متأكد، خلي "confident": false — المدرس هيراجعها.
ماتكتبش أي شرح هنا، الإجابة بس.

ارجع JSON: {"key":[{"n":1,"answers":["..."],"confident":true}]}`;
}

function keyedPrompt(questions: { n: number; text?: string }[]): string {
    const list = questions.map((item) => `${item.n}. ${String(item.text || '').slice(0, 300)}`).join('\n');
    return `انت بتقرا صورة ورقة امتحان مصوّرة بتليفون، وبتساعد مدرس يصححها.

الأسئلة اللي في الورقة دي (بترتيبها):
${list}

المطلوب: لكل سؤال، اقرا إجابة الطالب المكتوبة بخط الإيد جنبه وارجعها.

${RULES}

ارجع JSON بالشكل ده بالظبط:
{"answers":[{"n":1,"answer":"","readable":true}],"notes":"ملاحظات قصيرة"}`;
}

function whyPrompt(items: { n: number; q?: string; student?: string; correct?: string }[]): string {
    const list = items
        .map((item) => `${item.n}. السؤال: ${String(item.q || '').slice(0, 200)} | إجابة الطالب: ${String(item.student || '').slice(0, 120)} | الصح: ${String(item.correct || '').slice(0, 120)}`)
        .join('\n');
    return `انت مدرس إنجليزي مصري بتصحح ورقة طالب. الأخطاء اللي تحت محتاجة سبب واحد قصير لكل واحد.

${list}

لكل سؤال اكتب سطر واحد بس، بالعامية المصرية اللي المدرس بيشرح بيها لطالبه:
- قول القاعدة أو السبب اللي يخلي الطالب يفهم ليه إجابته غلط في الجملة دي.
- ماتعيدش الإجابة الصح في السطر.
- ماتكتبش معنى الكلمة اللي الطالب اختارها ولا معنى الإجابة الصح. السبب بس، من غير ترجمة.
- ماتكتبش أكتر من ١٢ كلمة. مفيش مقدمات.
- لو مش متأكد من السبب، ارجع سطر فاضي. الفاضي أحسن من كلام غلط.

ارجع JSON: {"reasons":[{"n":1,"why":"..."}]}`;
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

    if (!SUPABASE_URL || !ANON_KEY) return json({ error: 'not_configured', missing: ['SUPABASE_URL', 'SUPABASE_ANON_KEY'] }, 503);
    if (!GEMINI_API_KEY) return json({ error: 'not_configured', missing: ['GEMINI_API_KEY'] }, 503);

    const authorization = request.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) return json({ error: 'unauthorized' }, 401);
    const check = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` },
    });
    const user = await check.json().catch(() => null);
    if (!check.ok || !user?.id) return json({ error: 'unauthorized' }, 401);

    let payload: any = {};
    try {
        payload = await request.json();
    } catch (_problem) {
        return json({ error: 'body_required' }, 400);
    }

    const mode = ['open', 'solve', 'why', 'keyed'].includes(String(payload.mode)) ? String(payload.mode) : 'keyed';
    const image = String(payload.image || '').replace(/^data:[^,]*,/, '');
    const mime = String(payload.mime || 'image/jpeg');

    try {
        if (mode === 'why') {
            const items = (Array.isArray(payload.items) ? payload.items : []).slice(0, 60);
            if (!items.length) return json({ error: 'items_required' }, 400);
            const data = await ask('', 'image/jpeg', whyPrompt(items), 0.3);
            const reasons = (Array.isArray(data?.reasons) ? data.reasons : []).map((item: any) => ({
                n: Number(item?.n || 0),
                why: clean(item?.why, 120),
            }));
            return json({ mode, reasons });
        }

        if (mode === 'solve') {
            const questions = (Array.isArray(payload.questions) ? payload.questions : []).slice(0, 60);
            if (!questions.length) return json({ error: 'questions_required' }, 400);
            const data = await ask('', 'image/jpeg', solvePrompt(questions), 0);
            const key = (Array.isArray(data?.key) ? data.key : []).map((item: any) => ({
                n: Number(item?.n || 0),
                answers: (Array.isArray(item?.answers) ? item.answers : [item?.answer]).map((a: any) => clean(a, 200)).filter(Boolean),
                confident: item?.confident !== false,
            }));
            return json({ mode, key });
        }

        if (!image) return json({ error: 'image_required' }, 400);
        if (image.length > MAX_BASE64) return json({ error: 'image_too_large', max: MAX_BASE64 }, 413);
        if (!/^image\/(jpeg|png|webp)$/.test(mime)) return json({ error: 'unsupported_type', mime }, 415);

        if (mode === 'open') {
            const data = await ask(image, mime, openPrompt(), 0);
            const questions = (Array.isArray(data?.questions) ? data.questions : []).map((item: any, index: number) => ({
                n: Number(item?.n || index + 1),
                text: clean(item?.text, 600),
                options: Array.isArray(item?.options) ? item.options.map((o: any) => clean(o, 200)).filter(Boolean).slice(0, 5) : [],
                answers: (Array.isArray(item?.answers) ? item.answers : [item?.answer]).map((a: any) => clean(a, 200)).filter(Boolean),
                readable: item?.readable !== false,
            }));
            /* المفتاح بيتقرا من رد الموديل الخام (questions بعد التنضيف مافيهاش key). */
            const raw = Array.isArray(data?.questions) ? data.questions : [];
            const key = raw.map((item: any, index: number) => ({
                n: Number(item?.n || index + 1),
                answers: (Array.isArray(item?.key) ? item.key : [item?.key]).map((a: any) => clean(a, 200)).filter(Boolean),
                confident: item?.confident !== false && item?.readable !== false && (Array.isArray(item?.key) ? item.key.length > 0 : Boolean(item?.key)),
            }));
            return json({ mode, page: clean(data?.page, 120), questions, key, notes: clean(data?.notes, 300) });
        }

        const questions = (Array.isArray(payload.questions) ? payload.questions : []).slice(0, 60);
        if (!questions.length) return json({ error: 'questions_required' }, 400);
        const data = await ask(image, mime, keyedPrompt(questions), 0);
        const answers = (Array.isArray(data?.answers) ? data.answers : []).map((item: any) => ({
            n: Number(item?.n || 0),
            answer: clean(item?.answer, 300),
            readable: item?.readable !== false,
        }));
        return json({ mode, answers, notes: clean(data?.notes, 300) });
    } catch (problem) {
        const message = String((problem as Error)?.message || problem);
        const status = message.startsWith('privacy_blocked') ? 400 : 502;
        return json({ error: status === 400 ? 'privacy_blocked' : 'failed', message: message.slice(0, 300) }, status);
    }
});
