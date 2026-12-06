/* بيحوّل امتحان الموظف (JSON حقيقي جاي من القاعدة) لنسختين A4 بهوية مستر محمد صلاح:
   نسخة الطالب من غير إجابات، ونسخة المدرس بالإجابات. الدرجات والترقيم من الكود.
   التنزيل HTML جاهز للطباعة؛ حفظه PDF بيتم من الطباعة في المتصفح (حفظ كـPDF). */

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

const CSS = `@page{size:A4;margin:14mm 12mm}body{font-family:"Cairo","Segoe UI",Arial,sans-serif;font-size:17px;color:#14203a;margin:0}
.brand{display:flex;justify-content:space-between;align-items:baseline;border-bottom:3px solid #b3122f;padding-bottom:6px;margin-bottom:10px;direction:rtl}
.brand b{color:#b3122f;font-size:20px}h1{font-size:22px;margin:0 0 4px}.meta{display:flex;justify-content:space-between;font-size:14px;margin:6px 0 12px}
.q{margin:0 0 14px;line-height:1.7}.o{margin:2px 18px;font-size:16px}.a{color:#0a7a4b;font-weight:700}
h2{font-size:18px;border-bottom:2px solid #1d3f8f;color:#1d3f8f;padding-bottom:3px;margin:18px 0 8px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #c8d3e8;padding:5px 8px;text-align:left;font-size:15px}
.tag{display:inline-block;background:#b3122f;color:#fff;border-radius:6px;padding:1px 10px;font-size:13px}`;

export function examHtml(exam: ExamData, teacher: boolean): string {
    const qs = exam.questions
        .map((item) => {
            const opts = item.options && item.options.length ? item.options.map((o, i) => `<div class="o">${'abcd'[i] || i + 1}) ${esc(o)}</div>`).join('') : '';
            return `<div class="q"><b>${item.n}.</b> ${esc(item.q)} <i>(${item.marks} marks)</i>${opts}${teacher ? `<div class="a">Answer: ${esc(item.answer)}</div>` : '<div>.....................................................</div>'}</div>`;
        })
        .join('');
    const vocab = `<table><tr><th>Word</th><th>Meaning</th><th>Example</th></tr>${exam.vocabulary
        .map((v) => `<tr><td>${esc(v.word)}</td><td dir="rtl">${esc(v.meaning)}</td><td>${esc(v.example)}</td></tr>`)
        .join('')}</table>`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(exam.title)}${teacher ? ' - Teacher' : ' - Student'}</title><style>${CSS}</style></head><body>
<div class="brand"><b>مستر محمد صلاح</b><span>01555537241</span></div>
<h1>${esc(exam.title)} ${teacher ? '<span class="tag">Teacher copy</span>' : ''}</h1>
<div class="meta"><span>Name: ..............................</span><span>Class: ...........</span><span>Total: ${exam.total} marks</span></div>
${qs}<h2>Vocabulary</h2>${vocab}</body></html>`;
}
