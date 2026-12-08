/* قوالب الملفات اللي الموظفين بينتجوها، بنفس ستايل الامتحانات اللي بنعملها له:
   هيدر باسمه ورقمه بالأحمر، إطار بيانات الطالب، أشرطة أسئلة حمرا، اختيارات في عمودين،
   خطوط منقطة للإجابة، خط كبير، ومفيش سؤال بيتقسم على صفحتين.
   نسخة الطالب من غير إجابات، ونسخة المدرس بالإجابات بالأخضر. الدرجات من الكود. */

export type ExamQ = { n: number; type: string; q: string; options?: string[]; answer: string; marks: number };
export type ExamData = { title: string; grade: string; questions: ExamQ[]; vocabulary: { word: string; meaning: string; example: string }[]; total: number };

export function parseExam(text: string): ExamData | null {
    try {
        const value = JSON.parse(text);
        if (value && Array.isArray(value.questions) && value.questions.length && Array.isArray(value.vocabulary)) return value as ExamData;
    } catch (problem) {
        /* مش امتحان منظم */
    }
    return null;
}

const esc = (v: unknown) => String(v == null ? '' : v).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));

/* الموظف ساعات بيكتب HTML entities بنفسه (&gt; و &amp;gt;) أو بيسيب ماركداون مش مقفول.
   بنفك الـentities الأول (مرتين، عشان &amp;gt; تبقى >)، وبعدين بنهرّب مرة واحدة بس. */
const ENTITY: Record<string, string> = { '&amp;': '&', '&gt;': '>', '&lt;': '<', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };
const decodeEntities = (text: string) => {
    let out = String(text || '');
    for (let pass = 0; pass < 2; pass += 1) out = out.replace(/&(amp|gt|lt|quot|#39|apos|nbsp);/g, (whole) => ENTITY[whole] || whole);
    return out;
};

/* نفس CSS مصنع الامتحانات (النسخة بالخط الكبير). */
export const PAPER_CSS = `
@page { size: A4; margin: 12mm 11mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", Arial, Helvetica, "Cairo", sans-serif; font-size: 14.5px; line-height: 1.45; color:#111; margin:0; }
.head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2.5px solid #b3122f; padding-bottom:6px; margin-bottom:8px; }
.head .brand { font-weight:800; font-size:18px; color:#b3122f; }
.head .brand small { display:block; font-weight:700; font-size:12px; color:#333; direction:ltr; }
.head .ttl { text-align:right; font-weight:700; font-size:13px; }
.head .co { font-weight:800; font-size:14px; color:#111; }
.docttl { text-align:right; font-weight:800; font-size:15px; margin:7px 0 3px; }
.gthin { border:0; border-top:1px solid #e2b3bc; margin:3px 0 10px; }
.ginfo { display:flex; flex-wrap:wrap; justify-content:space-between; gap:6px; border:1.5px solid #b3122f; border-radius:8px; padding:6px 10px; margin:8px 0; font-weight:700; font-size:14px; }
.gnote { font-size:13px; border:1px solid #b3122f; border-radius:8px; padding:6px 10px; margin-bottom:10px; }
.gh { background:#b3122f; color:#fff; border-radius:6px; padding:5px 10px; font-weight:800; font-size:14px; line-height:1.4; margin:14px 0 8px; display:flex; justify-content:space-between; gap:8px; }
.gq { margin:4px 0 7px; }
.gopts { display:grid; grid-template-columns: 1fr 1fr; column-gap:10px; }
.gline { border-bottom:1px dotted #666; height:20px; }
.gans { color:#0a7a2f; font-weight:800; }
.gpass { border:1px solid #e2b3bc; background:#fff7f8; border-radius:8px; padding:9px 11px; margin:8px 0; }
.gpass p { margin:0 0 7px; }
.gvoc { width:100%; border-collapse:collapse; margin:6px 0; }
.gvoc th { background:#fff7f8; border:1px solid #e2b3bc; padding:4px 8px; text-align:start; }
.gvoc td { text-align:start; }
.gvoc td { border:1px solid #e2b3bc; padding:4px 8px; vertical-align:top; }
.gdoc h3 { color:#b3122f; margin:12px 0 4px; font-size:16px; }
.gdoc h4 { margin:10px 0 3px; font-size:15px; }
.gdoc p { margin:4px 0; }
.gdoc .gsub { margin:2px 0 0; padding-inline-start:18px; }
.gdoc .gblank { display:inline-block; width:72px; border-bottom:1px solid #333; height:1em; vertical-align:-2px; margin:0 2px; }
.gdoc .gsubopts { margin:2px 0 0; padding-inline-start:18px; }
.grule { border:0; border-top:1px solid #e2b3bc; margin:10px 0; }
.gpre { background:#fafafa; border:1px solid #e2e2e2; border-radius:6px; padding:6px 9px; font-size:13px; white-space:pre-wrap; margin:6px 0; } .gdoc ul, .gdoc ol { margin:4px 0 8px; padding-inline-start:22px; break-inside:avoid; page-break-inside:avoid; }
.gq, .gpass, .gvoc tr, .gdoc p, .gdoc li, .gdoc .gpre, .gdoc table { break-inside: avoid; page-break-inside: avoid; }
.gh, .gdoc h3, .gdoc h4 { break-after: avoid; page-break-after: avoid; }
.pagebreak { break-before: page; page-break-before: always; }
`;

/* القوالب اللي مستر محمد اختارها: أربعة أشكال بنفس الهيدر الثابت ونفس المحتوى،
   والفرق في الستايل بس (لون الأشرطة، صندوق الملخص، شكل جدول الكلمات).
   الافتراضي ورقة الامتحان الكلاسيك، والموظف/الشاشة هي اللي بتختار. */
export type TemplateId = 'classic' | 'lesson' | 'vocab' | 'bars';
export const DEFAULT_TEMPLATE: TemplateId = 'classic';
export const PAPER_TEMPLATES: { id: TemplateId; name: string; note: string }[] = [
    { id: 'classic', name: 'ورقة امتحان كلاسيك', note: 'إطار بيانات وأشرطة أسئلة حمرا — الافتراضي' },
    { id: 'lesson', name: 'مذكرة درس', note: 'صندوق ملخص كريمي وجداول تركواز' },
    { id: 'vocab', name: 'قائمة كلمات', note: 'جدول كلمات بصفوف مخططة' },
    { id: 'bars', name: 'مراجعة بأشرطة', note: 'أشرطة ملوّنة وكلمات في شيبس' },
];
export const isTemplate = (v: unknown): v is TemplateId => PAPER_TEMPLATES.some((t) => t.id === v);
export const asTemplate = (v: unknown): TemplateId => (isTemplate(v) ? v : DEFAULT_TEMPLATE);

export function themeCss(id: TemplateId): string {
    if (id === 'lesson')
        return `
body { color:#14213d; }
.head { border-bottom-color:#14306b; } .head .brand { color:#14306b; }
.docttl { color:#14306b; } .gthin { border-top-color:#c9d6ee; }
.ginfo { border-color:#14306b; background:#f7f2e5; }
.gnote { border-color:#14306b; background:#fbf7ec; }
.gh { background:#14306b; }
.gdoc h3 { color:#14306b; border-bottom:2px solid #e8dcbe; padding-bottom:2px; }
.gdoc h3:first-of-type + * { background:#fbf7ec; border:1px solid #e2d3ab; border-inline-start:5px solid #14306b; border-radius:8px; padding:8px 12px; }
.gdoc h4 { color:#0f6f6a; }
.gpass { background:#fbf7ec; border-color:#e2d3ab; border-inline-start:5px solid #14306b; }
.gvoc th { background:#eaf4f2; border-color:#bfe0da; color:#0f6f6a; }
.gvoc td { border-color:#cfe3df; }
.gvoc tbody tr:nth-child(even) td { background:#f7fbfa; }
.grule { border-top-color:#e2d3ab; }
`;
    if (id === 'vocab')
        return `
.head { border-bottom-color:#14306b; } .head .brand { color:#14306b; }
.docttl { color:#14306b; } .gthin { border-top-color:#c9d6ee; }
.ginfo { border-color:#14306b; }
.gh { background:#14306b; }
.gdoc h3 { color:#fff; background:#14306b; border-radius:6px; padding:3px 10px; display:inline-block; margin:10px 0 5px; }
.gvoc th { background:#14306b; color:#fff; border-color:#14306b; }
.gvoc td { border-color:#dcd2bb; }
.gvoc tbody tr:nth-child(even) td { background:#faf4e6; }
`;
    if (id === 'bars')
        return `
.head { border-bottom-color:#14306b; } .head .brand { color:#14306b; }
.docttl { color:#b3122f; } .gthin { border-top-color:#c9d6ee; }
.ginfo { border-color:#0f6f6a; } .gnote { border-color:#0f6f6a; }
.gh { background:#0f6f6a; }
.gdoc h3 { background:#14306b; color:#fff; border-radius:5px; padding:3px 10px; margin:11px 0 5px; }
.gdoc h3:nth-of-type(3n+2) { background:#0f6f6a; }
.gdoc h3:nth-of-type(3n+3) { background:#b3122f; }
.gvoc th { background:#eaf4f2; color:#0f6f6a; border-color:#bfe0da; }
.gvoc td { border-color:#cfe3df; }
.gdoc li::marker { color:#14306b; font-weight:800; }
`;
    return '';
}

/* هيدر الورقة ثابت من عندنا: اسم المالك ورقمه يمين، سطر الشركة شمال، وخط أحمر تقيل،
   وبعده عنوان الورقة بسطر عريض على اليمين، وخط رفيع. مفيش نص من الموظف بيدخل الهيدر. */
export const OWNER_NAME = 'مستر محمد صلاح';
export const OWNER_PHONE = '01555537241';
export const OWNER_BRAND = 'شركة مستر محمد صلاح التعليمية';

const head = (title: string) =>
    `<div class="head"><div class="brand">${OWNER_NAME}<small>${OWNER_PHONE}</small></div><div class="co">${OWNER_BRAND}</div></div>` +
    (title ? `<div class="docttl">${esc(title)}</div>` : '') +
    '<hr class="gthin" />';

const GROUP_TITLE: Record<string, string> = {
    mcq: 'Choose the correct answer',
    correct: 'Correct the mistake',
    rearrange: 'Rearrange the words to make a sentence',
    short: 'Answer the questions',
};

export function examHtml(exam: ExamData, teacher: boolean, template: TemplateId = DEFAULT_TEMPLATE): string {
    const groups: { type: string; items: ExamQ[] }[] = [];
    exam.questions.forEach((item) => {
        const last = groups[groups.length - 1];
        if (last && last.type === item.type) last.items.push(item);
        else groups.push({ type: item.type, items: [item] });
    });
    const body = groups
        .map((group, gi) => {
            const marks = group.items.reduce((n, item) => n + item.marks, 0);
            const rows = group.items
                .map((item, i) => {
                    const opts = item.options && item.options.length
                        ? `<div class="gopts">${item.options.map((o, k) => `<span>${'abcdef'[k] || k + 1}) ${esc(o)}</span>`).join('')}</div>`
                        : '';
                    const tail = teacher ? `<div class="gans">Answer: ${esc(item.answer)}</div>` : opts ? '' : '<div class="gline"></div>';
                    return `<div class="gq">${i + 1}. ${esc(item.q)}${opts}${tail}</div>`;
                })
                .join('');
            return `<div class="gh"><span>Section ${gi + 1}: ${esc(GROUP_TITLE[group.type] || 'Answer')}</span><span>(${marks} marks)</span></div>${rows}`;
        })
        .join('');
    const vocab = `<div class="gh"><span>Vocabulary list</span><span>(study words)</span></div><table class="gvoc"><tr><th>Word</th><th>Meaning</th><th>Example</th></tr>${exam.vocabulary
        .map((v) => `<tr><td>${esc(v.word)}</td><td dir="rtl">${esc(v.meaning)}</td><td>${esc(v.example)}</td></tr>`)
        .join('')}</table>`;
    const title = `${exam.title}${teacher ? ' — Teacher copy' : ''}`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PAPER_CSS}${themeCss(template)}</style></head><body>${head(title)}<div class="ginfo"><span>Name: ..............................</span><span>Class: ...........</span><span>Time: 1 hour 15 min</span><span>Total: ${exam.total} marks</span></div>${exam.grade ? `<div class="gnote">${esc(exam.grade)}</div>` : ''}${body}${vocab}</body></html>`;
}

/* ملفات الشرح والمذكرات (نص ماركداون من الموظف) بنفس ستايل الورقة.
   بيشيل مقدمة الموظف اللي بيكلم بيها المالك، وبيحوّل الجداول والخطوط والأسهم والخط المايل. */

const ARROW: Record<string, string> = {
    rightarrow: '→', to: '→', longrightarrow: '⟶', leftarrow: '←', gets: '←',
    Rightarrow: '⇒', Longrightarrow: '⟹', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔',
    uparrow: '↑', downarrow: '↓',
};

/* آخر الملف: الموظف بيسأل المالك أسئلة اعتماد. الورقة بتخلص عند أول سؤال منهم. */
const OWNER_TALK = /(صيغة التسليم|هل نكتفي|هل نقوم|جاهز للطباعة|توزيعه على الطلاب|هل نعتمد|يا فندم|ما يحتاج قرارك|قرارك|هل تفضل|هل تود|هل ترغب|هل تريد|هل تحب|الاعتماد النهائي|العلامة التجارية|Branding|للنشر|قبل الطباعة|هل يتم اعتماد)/;

/* مكان الفراغ بيتحول لعلامة مؤقتة الأول عشان قواعد التقيل والمايل مياكلوهوش. */
/* أي بلوك بيسأل المالك (تصحيح؟ تصميم؟ تسليم؟ لوجو؟) بيتقطع عنده الورقة. */
const ASK = /(هل\s|نعتمد|نتركها|التصحيح|التصميم والهوية|Branding|صيغة التسليم|جاهز للطباعة|شعار الشركة|لوجو)/;

const BLANK = '\u0001';

/* عناوين الموظف الإدارية: مالهاش لازمة على الورقة، لا في النص ولا كعنوان للملف. */
/* سطر البراند اللي الموظف بيكتبه في النص: الهيدر ثابت عندنا فالسطر ده بيتشال من الجسم. */
const MODEL_BRAND = /(?:مؤسسة|مؤسسه|شركة|شركه|مدرسة|مدرسه|مركز|أكاديمية|اكاديمية|اكاديميه)[^\n]{0,40}(?:التعليمية|التعليميه|التعليمى)/;

const ADMIN_HEAD =
    /^(إدارة|الإدارة|ادارة|الادارة)\s+(التطوير\s+)?(الأكاديمي|الاكاديمي|الأكاديمية|الاكاديمية|التعليمي|التعليمية)|^(Academic (Development|Administration|Department)|Management Office)\b/i;

/* كلام الموظف للمالك: مبيطلعش على الورقة، الورقة فيها الدرس بس. */
const PREAMBLE = /(سيادة المالك|يا مالك|يا فندم|إليك الملف|الملف النهائي|الملف المجمع|تفضل الملف|أهلاً بك|مرحبا بك|مرحباً بك|كما طلبت|بناء على طلبك|بناءً على طلبك|بناءا على طلبك|نتمنى لك|أتمنى لك|لا تتردد|تحت أمرك|هل تريد أن|هل تحب أن|قم بنسخ|انسخ هذا|هذا هو الملف|ما يحتاج قرارك|قرارك|الاعتماد النهائي|هل يتم اعتماد|المذكرة القادمة|لإدراجه في|اعتماد هذا الشكل|ملاحظة للمالك|للعلم فقط)/;

export function docHtml(title: string, markdown: string, template: TemplateId = DEFAULT_TEMPLATE): string {
    const lines = decodeEntities(String(markdown || ''))
        .replace(/\r/g, '')
        /* الموظف بيكتب رقم البند جوه نجمة تقيل: **1. السؤال** — بنفكها عشان البند يترقم ويتظبط. */
        .replace(/^\s*\*\*\s*(\d+[.)])\s*([^\n]*?)\s*\*\*\s*$/gm, '$1 **$2**')
        /* أو الرقم لوحده تقيل: **1.** السؤال */
        .replace(/^\s*\*\*\s*(\d+[.)])\s*\*\*\s*/gm, '$1 ')
        .split('\n');

    const arrows = (t: string) => {
        let out = t;
        Object.keys(ARROW).forEach((name) => {
            out = out.split('\\' + name).join(ARROW[name]);
        });
        return out.replace(/\$([^$]*)\$/g, (_m, inner: string) => inner);
    };
    const inline = (t: string) =>
        arrows(esc(t))
            /* مكان الفراغ: **_** أو خطوط تحت بعض بتطلع خط واحد نضيف، مش تقيل. */
            .replace(/\*\*\s*_+\s*\*\*_*/g, BLANK)
            .replace(/_{3,}/g, BLANK)
            .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/__(.+?)__/g, '<b>$1</b>')
            /* المايل بيتقفل قبل أي علامة ترقيم، عربي أو إنجليزي، مش قبل المسافة بس. */
            .replace(/(^|[\s(،؛:])\*(?!\s)([^*\n]+?)\*(?=[\s).,;:!?،؛؟»«\]}]|$)/g, '$1<i>$2</i>')
            .replace(/`([^`]+)`/g, '<i>$1</i>')
            .replace(/_{2,}/g, BLANK)
            .replace(/\u0001/g, '<span class="gblank"></span>');

    /* اتجاه السطر من لغته: عربي أكتر من إنجليزي يبقى RTL، والعكس LTR. */
    /* الاتجاه بيتبع أول حرف حقيقي في السطر، مش أكتر حروف: جملة تبدأ عربي
       تفضل يمين حتى لو فيها كلمات إنجليزي، وسطر إنجليزي بحت يفضل شمال. */
    const dirOf = (text: string) => {
        const first = /[A-Za-z\u0600-\u06FF]/.exec(String(text || ''));
        if (!first) return 'rtl';
        return /[\u0600-\u06FF]/.test(first[0]) ? 'rtl' : 'ltr';
    };

    /* اختيارات مكتوبة على نفس سطر السؤال: a) go b) goes c) going d) gone */
    const splitOptions = (text: string): { main: string; opts: string[] } | null => {
        const marks = [...text.matchAll(/(^|\s)(\(?)([a-eA-E])[).]\s/g)];
        if (marks.length < 2) return null;
        const at = marks.map((m) => (m.index || 0) + m[1].length);
        const letters = marks.map((m) => m[3].toLowerCase());
        if (letters[0] !== 'a' && letters[0] !== 'b') return null;
        for (let i = 1; i < letters.length; i += 1)
            if (letters[i].charCodeAt(0) !== letters[i - 1].charCodeAt(0) + 1) return null;
        const main = text.slice(0, at[0]).trim();
        if (!main) return null;
        const opts = at.map((pos, i) =>
            text
                .slice(pos, i + 1 < at.length ? at[i + 1] : text.length)
                .trim()
                .replace(/^\(([a-eA-E])\)\s*/, '$1) ')
        );
        return { main, opts };
    };

    const cells = (row: string) =>
        row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const isTableRow = (line: string) => /\|/.test(line) && /^\s*\|?[^|]*\|/.test(line);
    const isTableRule = (line: string) => /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(line) && line.includes('-');

    type Item = { n: number | null; lines: string[] };
    type Block =
        | { kind: 'h' | 'p' | 'table' | 'hr' | 'pre'; text: string }
        | { kind: 'list'; text: string; listKind: 'ul' | 'ol'; items: Item[] };
    const blocks: Block[] = [];
    let open: { listKind: 'ul' | 'ol'; items: Item[] } | null = null;
    let para: string[] = [];
    let pre: string[] | null = null;
    const flushPara = () => {
        if (para.length) {
            blocks.push({ kind: 'p', text: para.join(' ') });
            para = [];
        }
    };
    const closeList = () => {
        if (open) {
            blocks.push({ kind: 'list', text: '', listKind: open.listKind, items: open.items });
            open = null;
        }
    };
    const nextReal = (from: number) => {
        for (let j = from + 1; j < lines.length; j += 1) if (lines[j].trim()) return lines[j];
        return '';
    };
    const indentOf = (raw: string) => raw.length - raw.replace(/^[ \t]+/, '').length;
    const isBullet = (t: string) => /^[-*•]\s+/.test(t);
    const isNumbered = (t: string) => /^\d+[.)]\s+/.test(t);
    /* سطر اختيارات زي "a) read" أو "b) goes" — تابع للبند اللي فوقه مش بند جديد. */
    const isOptionLine = (t: string) => /^[a-eA-E][).]\s+/.test(t) || /^\([a-eA-E]\)\s*/.test(t);

    for (let i = 0; i < lines.length; i += 1) {
        const raw = lines[i];
        /* "> نص" علامة اقتباس في الماركداون، مش جزء من الكلام. */
        const line = raw.trim().replace(/^>\s?/, '');
        if (pre) {
            if (/^```/.test(line)) {
                blocks.push({ kind: 'pre', text: esc(pre.join('\n')) });
                pre = null;
            } else pre.push(raw);
            continue;
        }
        if (/^```/.test(line)) {
            flushPara();
            closeList();
            pre = [];
            continue;
        }
        if (!line) {
            flushPara();
            /* سطر فاضي جوه قائمة مش بيقفلها: بند وراه بند، أو سطر متزوق، أو اختيارات. */
            const next = nextReal(i);
            const keepsList = open && next && (isBullet(next) || isNumbered(next) || isOptionLine(next) || indentOf(next) >= 2);
            if (!keepsList) closeList();
            continue;
        }
        const h = /^(#{1,6})\s+(.*)$/.exec(line);
        if (h) {
            flushPara();
            closeList();
            blocks.push({ kind: 'h', text: `${h[1].length <= 2 ? 'h3' : 'h4'}|${h[2]}` });
            continue;
        }
        if (/^([-*_])\1{2,}$/.test(line)) {
            flushPara();
            closeList();
            blocks.push({ kind: 'hr', text: '' });
            continue;
        }
        if (isTableRow(line) && i + 1 < lines.length && isTableRule(lines[i + 1])) {
            flushPara();
            closeList();
            const rows: string[][] = [cells(line)];
            i += 2;
            while (i < lines.length && isTableRow(lines[i].trim()) && !isTableRule(lines[i].trim())) {
                rows.push(cells(lines[i].trim()));
                i += 1;
            }
            i -= 1;
            const head = rows[0];
            const rest = rows.slice(1);
            const html =
                `<table class="gvoc" dir="${dirOf(rows.flat().join(' '))}"><thead><tr>` +
                head.map((c) => `<th>${inline(c)}</th>`).join('') +
                '</tr></thead><tbody>' +
                rest.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') +
                '</tbody></table>';
            blocks.push({ kind: 'table', text: html });
            continue;
        }
        const numbered = isNumbered(line);
        const bullet = isBullet(line);
        if (numbered || bullet) {
            flushPara();
            const listKind: 'ul' | 'ol' = numbered ? 'ol' : 'ul';
            const n = numbered ? parseInt(line, 10) : null;
            const body = numbered ? line.replace(/^\d+[.)]\s*/, '') : line.replace(/^[-*•]\s+/, '');
            const split = splitOptions(body);
            const itemLines = split ? [split.main, ...split.opts] : [body];
            if (open && open.listKind === listKind) {
                open.items.push({ n, lines: itemLines });
            } else {
                closeList();
                open = { listKind, items: [{ n, lines: itemLines }] };
            }
            continue;
        }
        /* سطر متزوق أو اختيارات تحت بند: بيفضل جوه البند. */
        if (open && (indentOf(raw) >= 2 || isOptionLine(line))) {
            open.items[open.items.length - 1].lines.push(line);
            continue;
        }
        if (open && !isBullet(line) && !isNumbered(line)) closeList();
        para.push(line);
    }
    if (pre) blocks.push({ kind: 'pre', text: esc(pre.join('\n')) });
    flushPara();
    closeList();

    /* اسم الملف: أول عنوان حقيقي، مش عنوان إداري ومش عنوان فاضي. */
    const headings = [...String(markdown || '').matchAll(/^#{1,6}\s+(.*)$/gm)]
        .map((m) => m[1].replace(/[*_`$]/g, '').trim())
        .filter(
            (t) =>
                t &&
                !ADMIN_HEAD.test(t) &&
                !MODEL_BRAND.test(t) &&
                !OWNER_TALK.test(t) &&
                !ASK.test(t) &&
                !/^(Exercise|Unit|Lesson|تمرين|تدريب|وحدة)\b/i.test(t),
        );
    const docTitle = (title || headings[0] || '').replace(/\s+/g, ' ').trim();
    const name = docTitle || 'Document';
    /* مقدمة الموظف للمالك: بنشيلها قبل أي حاجة. */
    const kept = blocks
        .map((b) => {
            /* بنشيل كلام الموظف للمالك من جوه البنود كمان، مش من الفقرات بس. */
            if (b.kind !== 'list') return b;
            return { ...b, items: b.items.filter((it) => !PREAMBLE.test(it.lines[0]) && !(it.lines[0].length < 90 && MODEL_BRAND.test(it.lines[0]))) };
        })
        .filter((b) => (b.kind === 'list' ? b.items.length > 0 : b.kind === 'table' || b.kind === 'hr' || (!PREAMBLE.test(b.text) && !(b.text.length < 90 && MODEL_BRAND.test(b.text)))));
    /* بنقطع الورقة عند أول سؤال للمالك، سواء كان فقرة أو بند في قائمة. */
    const talkAt = kept.findIndex((b) => (b.kind === 'list' ? OWNER_TALK.test(b.items[0].lines.join(' ')) : b.kind !== 'table' && b.kind !== 'hr' && OWNER_TALK.test(b.text)));
    const content = talkAt >= 0 ? kept.slice(0, talkAt) : kept;
    const textOf = (b: Block) =>
        b.kind === 'list' ? b.items.map((it) => it.lines.join(' ')).join(' ') : b.kind === 'table' || b.kind === 'hr' ? '' : b.text;
    /* سؤال للمالك = كلمة من ASK ومعاها علامة استفهام، عشان عنوان زي "التصحيح" ميتقطعش. */
    const askAt = content.findIndex((b, idx) => {
        if (idx === 0 || b.kind === 'table' || b.kind === 'hr') return false;
        const t = textOf(b);
        return ASK.test(t) && /[؟?]/.test(t);
    });
    const trimmed = askAt > 0 ? content.slice(0, askAt) : content;
    const firstHead = trimmed.findIndex((b) => b.kind === 'h');
    const body = firstHead > 0 ? trimmed.filter((b, idx) => idx >= firstHead || b.kind === 'h' || b.kind === 'table') : trimmed;

    const plainName = name.replace(/\s+/g, ' ').toLowerCase();
    const bodyHead = body.findIndex((b) => b.kind === 'h');
    const shown = body.filter((b, idx) => {
        if (idx !== bodyHead || b.kind !== 'h') return true;
        const text = b.text.split('|')[1].replace(/[*_`$]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
        return text !== plainName;
    });

    /* عناوين الموظف الإدارية وأي قسم فاضي بيتشالوا: الورقة فيها هيدر المالك وعناوين التدريبات والأسئلة بس. */
    const emptyHead = (i: number) => {
        for (let j = i + 1; j < shown.length; j += 1) {
            if (shown[j].kind === 'hr') continue;
            return shown[j].kind === 'h';
        }
        return true;
    };
    const tidy = shown.filter((b, i) => !(b.kind === 'h' && (ADMIN_HEAD.test(b.text.split('|')[1].trim()) || emptyHead(i))));
    /* خطوط فاضية ورا بعض أو في الأول أو في الآخر مش بتتطبع. */
    const clean: Block[] = [];
    tidy.forEach((b) => {
        if (b.kind === 'hr' && (!clean.length || clean[clean.length - 1].kind === 'hr')) return;
        clean.push(b);
    });
    while (clean.length && clean[clean.length - 1].kind === 'hr') clean.pop();

    const render = clean
        .map((b) => {
            if (b.kind === 'h') {
                const [tag, text] = b.text.split('|');
                return `<${tag} dir="${dirOf(text)}">${inline(text)}</${tag}>`;
            }
            if (b.kind === 'p') return `<p dir="${dirOf(b.text)}">${inline(b.text)}</p>`;
            if (b.kind === 'hr') return '<hr class="grule" />';
            if (b.kind === 'list') {
                const first = b.items.find((it) => it.n != null);
                const dir = dirOf(b.items.map((it) => it.lines.join(' ')).join(' '));
                const openTag =
                    b.listKind === 'ol' ? `<ol start="${first && first.n ? first.n : 1}" dir="${dir}">` : `<ul dir="${dir}">`;
                const items = b.items
                    .map((it) => {
                        const attr = b.listKind === 'ol' && it.n != null ? ` value="${it.n}"` : '';
                        const main = `<span dir="${dirOf(it.lines[0])}">${inline(it.lines[0])}</span>`;
                        const tail = it.lines.slice(1);
                        /* اختيارات a) b) c) بتطلع في عمودين زي ورقة الامتحان. */
                        const allOpts = tail.length >= 2 && tail.every((t) => /^[a-eA-E][).]\s+/.test(t) || /^\([a-eA-E]\)\s*/.test(t));
                        const sub = allOpts
                            ? `<div class="gopts gsubopts" dir="ltr">${tail
                                  .map((t) => `<span>${inline(t.replace(/^\(([a-eA-E])\)\s*/, '$1) '))}</span>`)
                                  .join('')}</div>`
                            : tail
                                  .map((t) => `<div class="gsub" dir="${dirOf(t)}">${inline(t)}</div>`)
                                  .join('');
                        return `<li${attr}>${main}${sub}</li>`;
                    })
                    .join('');
                return `${openTag}${items}</${b.listKind}>`;
            }
            if (b.kind === 'pre') return `<pre class="gpre" dir="ltr">${b.text}</pre>`;
            return b.text;
        })
        .join('');

    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${PAPER_CSS}${themeCss(template)}</style></head><body dir="rtl">${head(docTitle)}<div class="gdoc">${render}</div></body></html>`;
}

/* ——— الورقة المصححة: علامة بالأحمر جنب كل سؤال، إجابة الطالب، والدرجة مكتوبة على الورقة.
   نفس تصميم الورقة الأصلية، والدرجة بتتحسب في الكود قبل ما تتبني هنا. ——— */
export type GradeMark = { n: number; correct: boolean; marks: number; answer: string; why?: string };
export type GradeData = { studentName: string; marks: GradeMark[]; score: number; note?: string };

const GRADE_CSS = `
.gmark { position: relative; padding-inline-start: 20px; }
.gmark-sign { position: absolute; inset-inline-start: 0; top: 0; font-weight: 900; font-size: 15px; color: #b3122f; }
.gstud { font-size: 13px; margin-top: 3px; color: #222; }
.gstud b { font-weight: 800; }
.gstud.is-bad b { color: #b3122f; }
.gwhy { font-size: 12.5px; color: #b3122f; font-weight: 700; margin-top: 2px; }
.gpts { color: #b3122f; font-weight: 800; margin-inline-start: 6px; }
.gscore { color: #b3122f; font-weight: 900; font-size: 15px; }
.gscorebig { border: 2px solid #b3122f; border-radius: 8px; padding: 6px 10px; margin: 8px 0; font-weight: 900; color: #b3122f; display: flex; justify-content: space-between; }
.gnote-teacher { border: 1px dashed #b3122f; border-radius: 8px; padding: 7px 10px; margin-top: 10px; font-size: 13px; }
`;

export function gradedHtml(exam: ExamData, grade: GradeData): string {
    const byN = new Map(grade.marks.map((mark) => [mark.n, mark]));
    const groups: { type: string; items: ExamQ[] }[] = [];
    exam.questions.forEach((item) => {
        const last = groups[groups.length - 1];
        if (last && last.type === item.type) last.items.push(item);
        else groups.push({ type: item.type, items: [item] });
    });
    const body = groups
        .map((group, gi) => {
            const marks = group.items.reduce((n, item) => n + item.marks, 0);
            const rows = group.items
                .map((item, i) => {
                    const mark = byN.get(item.n);
                    const ok = Boolean(mark && mark.correct);
                    const given = mark && mark.answer ? mark.answer : '—';
                    const opts = item.options && item.options.length
                        ? `<div class="gopts">${item.options.map((o, k) => `<span>${'abcdef'[k] || k + 1}) ${esc(o)}</span>`).join('')}</div>`
                        : '';
                    const gained = ok ? item.marks : 0;
                    return `<div class="gq gmark"><span class="gmark-sign">${ok ? '✓' : '✗'}</span>${i + 1}. ${esc(item.q)}${opts}<div class="gstud${ok ? '' : ' is-bad'}" dir="rtl"><span dir="rtl">إجابة الطالب:</span> <b>${esc(given)}</b><span class="gpts" dir="ltr">(${gained}/${item.marks})</span></div>${ok ? '' : `<div class="gans">Answer: ${esc(item.answer)}</div>`}${!ok && mark && mark.why ? `<div class="gwhy" dir="rtl">${esc(mark.why)}</div>` : ''}</div>`;
                })
                .join('');
            return `<div class="gh"><span>Section ${gi + 1}: ${esc(GROUP_TITLE[group.type] || 'Answer')}</span><span>(${marks} marks)</span></div>${rows}`;
        })
        .join('');
    const title = `${exam.title} — ورقة مصححة`;
    const info = `<div class="ginfo"><span>Name: ${esc(grade.studentName || '—')}</span><span>Class: ...........</span></div>`;
    const note = grade.note ? `<div class="gnote-teacher"><span dir="rtl">ملاحظة المدرس:</span> <span dir="rtl">${esc(grade.note)}</span></div>` : '';
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PAPER_CSS}${GRADE_CSS}</style></head><body>${head(title)}${info}<div class="gscorebig"><span dir="rtl">الدرجة النهائية</span><span dir="ltr">${grade.score} / ${exam.total}</span></div>${exam.grade ? `<div class="gnote">${esc(exam.grade)}</div>` : ''}${body}${note}</body></html>`;
}
