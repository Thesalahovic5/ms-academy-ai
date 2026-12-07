// MS ACADEMY AI — Edge Function: قراءة ورقة طالب من صورة.
//
// المستخدم بيصوّر الورقة بتليفونه، البرنامج بيغطي مكان الاسم (خصوصية) ويبعت
// الصورة هنا، والدالة بتقراها بالموديل وترجّع إجابات الطالب زي ما هي.
//
// قواعد ثابتة:
// - الصورة مابتتحفظش في أي مكان: بتوصل في الطلب وبتتقرا وخلاص.
// - الموديل مابيسألش عن إجابة صح ومابيحسبش درجة: الدرجة بتتحسب في البرنامج.
// - أي حاجة مش مقروءة بترجع readable=false وإجابة فاضية، مش تخمين.
// - قبل أي نداء للموديل: نفس فحص الخصوصية اللي في run-job (مفيش أرقام/إيميلات).
//
// الأمان: لازم توكن صاحب الحساب (Supabase JWT) في الهيدر.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';

const MAX_BASE64 = 4_500_000; // ~3.4 ميجا صورة مضغوطة

const PRIVACY_PATTERNS: { name: string; pattern: RegExp }[] = [
    { name: 'phone_number', pattern: /(?:\+?\d[\d\s()\-]{7,}\d)/ },
    { name: 'email', pattern: /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/ },
    { name: 'national_id', pattern: /\b\d{14}\b/ },
];

function privacyFindings(text: string): string[] {
    return PRIVACY_PATTERNS.filter((item) => item.pattern.test(String(text || ''))).map((item) => item.name);
}

type KeyedQuestion = { n: number; text?: string };

async function ask(image: string, mime: string, prompt: string): Promise<any> {
    const findings = privacyFindings(prompt);
    if (findings.length) throw new Error(`privacy_blocked: ${findings.join(', ')}`);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        GEMINI_MODEL,
    )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            contents: [
                {
                    role: 'user',
                    parts: image ? [{ inline_data: { mime_type: mime, data: image } }, { text: prompt }] : [{ text: prompt }],
                },
            ],
            generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`gemini: ${data?.error?.message || response.status}`);
    const text = (data.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || '').join('').trim();
    if (!text) throw new Error('gemini: empty answer');
    const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try {
        return JSON.parse(cleaned);
    } catch (_problem) {
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
        throw new Error('gemini: not json');
    }
}

const RULES = `قواعد لازم تلتزم بها حرفيًا:
- اقرا اللي مكتوب في الصورة بس. مابتخمنش ومابتكمّلش من عندك.
- لو خط الطالب مش مقروء في سؤال، ارجع "readable": false و "answer": "".
- لو في الصورة شريط أسود أو مستطيل غامق، ده تغطية مقصودة — اتجاهله.
- ماتنقلش أي اسم شخص ولا رقم تليفون ولا إيميل في أي خانة.
- الإجابة ترجع زي ما الطالب كتبها بالظبط (نفس اللغة، من غير تصحيح إملائي).`;

function keyedPrompt(questions: KeyedQuestion[]): string {
    const list = questions.map((item) => `${item.n}. ${String(item.text || '').slice(0, 300)}`).join('\n');
    return `انت بتقرا صورة ورقة امتحان مصورة بتليفون، وبتساعد مدرس يصححها.

الأسئلة اللي في الورقة دي (بترتيبها):
${list}

المطلوب: لكل سؤال في القائمة، اقرا إجابة الطالب المكتوبة بخط الإيد جنبه وارجعها.

${RULES}

ارجع JSON بالشكل ده بالظبط:
{"answers":[{"n":1,"answer":"","readable":true}],"notes":"ملاحظات قصيرة عن جودة الصورة أو أي حاجة مش واضحة"}`;
}

function openPrompt(): string {
    return `انت بتقرا صورة ورقة امتحان مصورة بتليفون، وبتساعد مدرس يصححها.

اقرا الأسئلة اللي في الورقة وإجابة الطالب جنب كل سؤال.

${RULES}

ارجع JSON بالشكل ده بالظبط:
{"questions":[{"n":1,"text":"نص السؤال زي ما هو مكتوب","answer":"إجابة الطالب","readable":true}],"notes":"ملاحظات قصيرة عن جودة الصورة"}`;
}

/* سبب الغلط: سطر واحد قصير بالعامية المصرية يقول القاعدة أو المعنى اللي الطالب هيتعلمه،
   مش إعادة صياغة للإجابة الصح. (شكل الورقة الثابت — GRADING-SPEC.md) */
function whyPrompt(items: { n: number; q?: string; student?: string; correct?: string }[]): string {
    const list = items
        .map((item) => `${item.n}. السؤال: ${String(item.q || '').slice(0, 200)} | إجابة الطالب: ${String(item.student || '').slice(0, 120)} | الصح: ${String(item.correct || '').slice(0, 120)}`)
        .join('\n');
    return `انت مدرس إنجليزي مصري بتصحح ورقة طالب. الأخطاء اللي تحت محتاجة سبب واحد قصير لكل واحد.

${list}

لكل سؤال اكتب سطر واحد بس، بالعامية المصرية اللي المدرس بيشرح بيها لطالبه:
- قول القاعدة أو المعنى اللي يخلي الطالب يفهم ليه إجابته غلط.
- ماتعيدش الإجابة الصح في السطر.
- ماتكتبش أكتر من ١٢ كلمة. مفيش مقدمات ولا كلام عن نفسك.
- لو مش واضح ليه الطالب غلط، ارجع سطر فاضي.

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

    let payload: { image?: string; mime?: string; mode?: string; questions?: KeyedQuestion[] } = {};
    try {
        payload = await request.json();
    } catch (_problem) {
        return json({ error: 'body_required' }, 400);
    }

    const image = String(payload.image || '').replace(/^data:[^,]*,/, '');
    const mime = String(payload.mime || 'image/jpeg');
    if (!image) return json({ error: 'image_required' }, 400);
    if (image.length > MAX_BASE64) return json({ error: 'image_too_large', max: MAX_BASE64 }, 413);
    if (!/^image\/(jpeg|png|webp)$/.test(mime)) return json({ error: 'unsupported_type', mime }, 415);

    const mode = payload.mode === 'why' ? 'why' : payload.mode === 'open' ? 'open' : 'keyed';
    const questions = Array.isArray(payload.questions) ? payload.questions.slice(0, 60) : [];

    if (mode === 'why') {
        const items = (Array.isArray((payload as any).items) ? (payload as any).items : []).slice(0, 60);
        if (!items.length) return json({ error: 'items_required' }, 400);
        try {
            const data = await ask('', 'image/jpeg', whyPrompt(items), false);
            const reasons = (Array.isArray(data?.reasons) ? data.reasons : []).map((item: any) => ({
                n: Number(item?.n || 0),
                why: typeof item?.why === 'string' ? item.why.slice(0, 140) : '',
            }));
            return json({ mode, reasons, model: GEMINI_MODEL });
        } catch (problem) {
            return json({ error: 'failed', message: String((problem as Error)?.message || problem).slice(0, 300) }, 502);
        }
    }

    try {
        if (mode === 'keyed') {
            if (!questions.length) return json({ error: 'questions_required' }, 400);
            const data = await ask(image, mime, keyedPrompt(questions));
            const answers = (Array.isArray(data?.answers) ? data.answers : []).map((item: any) => ({
                n: Number(item?.n || 0),
                answer: typeof item?.answer === 'string' ? item.answer.slice(0, 400) : '',
                readable: item?.readable !== false,
            }));
            return json({ mode, answers, notes: String(data?.notes || '').slice(0, 400), model: GEMINI_MODEL });
        }
        const data = await ask(image, mime, openPrompt());
        const rows = (Array.isArray(data?.questions) ? data.questions : []).map((item: any, index: number) => ({
            n: Number(item?.n || index + 1),
            text: typeof item?.text === 'string' ? item.text.slice(0, 600) : '',
            answer: typeof item?.answer === 'string' ? item.answer.slice(0, 400) : '',
            readable: item?.readable !== false,
        }));
        return json({ mode, questions: rows, notes: String(data?.notes || '').slice(0, 400), model: GEMINI_MODEL });
    } catch (problem) {
        const message = String((problem as Error)?.message || problem);
        const status = message.startsWith('privacy_blocked') ? 400 : 502;
        return json({ error: status === 400 ? 'privacy_blocked' : 'failed', message: message.slice(0, 300) }, status);
    }
});
