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

/* نفس CSS مصنع الامتحانات (النسخة بالخط الكبير). */
export const PAPER_CSS = `
@page { size: A4; margin: 12mm 11mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", Arial, Helvetica, "Cairo", sans-serif; font-size: 14.5px; line-height: 1.45; color:#111; margin:0; }
.head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2.5px solid #b3122f; padding-bottom:6px; margin-bottom:8px; }
.head .brand { font-weight:800; font-size:18px; color:#b3122f; }
.head .brand small { display:block; font-weight:700; font-size:12px; color:#333; direction:ltr; }
.head .ttl { text-align:right; font-weight:700; font-size:13px; }
.ginfo { display:flex; flex-wrap:wrap; justify-content:space-between; gap:6px; border:1.5px solid #b3122f; border-radius:8px; padding:6px 10px; margin:8px 0; font-weight:700; font-size:14px; }
.gnote { font-size:13px; border:1px solid #b3122f; border-radius:8px; padding:6px 10px; margin-bottom:10px; }
.gh { background:#b3122f; color:#fff; border-radius:6px; padding:5px 10px; font-weight:800; font-size:14px; line-height:1.4; margin:14px 0 8px; display:flex; justify-content:space-between; gap:8px; }
.gq { margin:6px 0 8px; }
.gopts { display:grid; grid-template-columns: 1fr 1fr; column-gap:10px; }
.gline { border-bottom:1px dotted #666; height:23px; }
.gans { color:#0a7a2f; font-weight:800; }
.gpass { border:1px solid #e2b3bc; background:#fff7f8; border-radius:8px; padding:9px 11px; margin:8px 0; }
.gpass p { margin:0 0 7px; }
.gvoc { width:100%; border-collapse:collapse; margin:6px 0; }
.gvoc th { background:#fff7f8; border:1px solid #e2b3bc; padding:4px 8px; text-align:left; }
.gvoc td { border:1px solid #e2b3bc; padding:4px 8px; vertical-align:top; }
.gdoc h3 { color:#b3122f; margin:12px 0 4px; font-size:16px; }
.gdoc h4 { margin:10px 0 3px; font-size:15px; }
.gdoc p { margin:5px 0; } .gdoc ul, .gdoc ol { margin:4px 0 8px; padding-inline-start:22px; }
.gq, .gpass, .gvoc tr, .gdoc p, .gdoc li { break-inside: avoid; page-break-inside: avoid; }
.gh, .gdoc h3, .gdoc h4 { break-after: avoid; page-break-after: avoid; }
.pagebreak { break-before: page; page-break-before: always; }
`;

const head = (title: string) =>
    `<div class="head"><div class="brand">مستر محمد صلاح<small>01555537241</small></div><div class="ttl">${esc(title)}</div></div>`;

const GROUP_TITLE: Record<string, string> = {
    mcq: 'Choose the correct answer',
    correct: 'Correct the mistake',
    rearrange: 'Rearrange the words to make a sentence',
    short: 'Answer the questions',
};

export function examHtml(exam: ExamData, teacher: boolean): string {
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
                        ? `<div class="gopts">${item.options.map((o, k) => `<span>${'abcd'[k] || k + 1}) ${esc(o)}</span>`).join('')}</div>`
                        : '';
                    const tail = teacher ? `<div class="gans">Answer: ${esc(item.answer)}</div>` : opts ? '' : '<div class="gline"></div>';
                    return `<div class="gq">${i + 1}. ${esc(item.q)}${opts}${tail}</div>`;
                })
                .join('');
            return `<div class="gh"><span>Question ${gi + 1}: ${esc(GROUP_TITLE[group.type] || 'Answer')}</span><span>(${marks} marks)</span></div>${rows}`;
        })
        .join('');
    const vocab = `<div class="gh"><span>Vocabulary list</span><span>(study words)</span></div><table class="gvoc"><tr><th>Word</th><th>Meaning</th><th>Example</th></tr>${exam.vocabulary
        .map((v) => `<tr><td>${esc(v.word)}</td><td dir="rtl">${esc(v.meaning)}</td><td>${esc(v.example)}</td></tr>`)
        .join('')}</table>`;
    const title = `${exam.title}${teacher ? ' — Teacher copy' : ''}`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PAPER_CSS}</style></head><body>${head(title)}<div class="ginfo"><span>Name: ..............................</span><span>Class: ...........</span><span>Time: 1 hour 15 min</span><span>Total: ${exam.total} marks</span></div>${exam.grade ? `<div class="gnote">${esc(exam.grade)}</div>` : ''}${body}${vocab}</body></html>`;
}

/* ملفات الشرح والمذكرات (نص ماركداون من الموظف) بنفس الستايل. */
export function docHtml(title: string, markdown: string): string {
    const lines = String(markdown || '').replace(/\r/g, '').split('\n');
    const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<i>$1</i>');
    const out: string[] = [];
    let list: 'ul' | 'ol' | null = null;
    const close = () => {
        if (list) {
            out.push(`</${list}>`);
            list = null;
        }
    };
    lines.forEach((raw) => {
        const line = raw.trim();
        if (!line) return close();
        const h = /^(#{1,4})\s+(.*)$/.exec(line);
        if (h) {
            close();
            out.push(h[1].length <= 2 ? `<h3 dir="auto">${inline(h[2])}</h3>` : `<h4 dir="auto">${inline(h[2])}</h4>`);
            return;
        }
        const bullet = /^[-*•]\s+(.*)$/.exec(line);
        const num = /^\d+[.)]\s+(.*)$/.exec(line);
        if (bullet || num) {
            const kind = bullet ? 'ul' : 'ol';
            if (list !== kind) {
                close();
                out.push(`<${kind} dir="auto">`);
                list = kind;
            }
            out.push(`<li dir="auto">${inline((bullet || num)![1])}</li>`);
            return;
        }
        close();
        out.push(`<p dir="auto">${inline(line)}</p>`);
    });
    close();
    const first = /^#{1,2}\s+(.*)$/m.exec(markdown || '');
    const name = title || (first ? first[1] : 'Document');
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${PAPER_CSS}</style></head><body dir="rtl">${head(name)}<div class="gdoc">${out.join('')}</div></body></html>`;
}
