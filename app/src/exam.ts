// مولّد الامتحانات — منقول حرف بحرف من gen.js اللي جوه تصدير المكتبة
// (maktaba-export.json → generator.source). نفس الترتيب، نفس الدرجات،
// نفس لفّ الاختيارات بين النماذج A / B / C، من غير نت ومن غير أي مفتاح.
// الفرق الوحيد: مفيش لمس للـ DOM ولا alert — بيرجّع HTML جاهز للعرض.

import { GRADES, MGrade, MUnit } from './maktabaData';

export type Bank = {
    grade: string;
    label: string;
    units: Record<number, MUnit>;
    lit?: { title?: string; mcq?: any[]; short?: any[] } | null;
    curr?: RegExp | null;
};

export type ExamParams = { type: string; grade: string; units: [number, number]; curr?: string };
export type Paper = { html: string; title: string; total: number };

const L = ['a', 'b', 'c', 'd'];
const MODELS = ['A', 'B', 'C'];

export function bankForGrade(gradeKey: string): Bank | null {
    const grade: MGrade | undefined = GRADES.find((item) => item.key === gradeKey);
    if (!grade) return null;
    const units: Record<number, MUnit> = {};
    grade.units.forEach((unit) => {
        units[unit.n] = unit;
    });
    return { grade: grade.grade, label: grade.label, units, lit: grade.lit || null };
}

export const BANK: Record<string, Bank> = (() => {
    const out: Record<string, Bank> = {};
    GRADES.forEach((grade) => {
        const bank = bankForGrade(grade.key);
        if (bank) out[grade.key] = bank;
    });
    return out;
})();

function e(s: unknown): string {
    return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);
}

function rot<T>(a: T[], k: number): T[] {
    if (!a || !a.length) return a || [];
    k = ((k % a.length) + a.length) % a.length;
    return a.slice(k).concat(a.slice(0, k));
}

function take5<T>(a: T[], off: number): T[] {
    const out: T[] = [];
    const n = a.length;
    if (!n) return out;
    for (let i = 0; i < Math.min(5, n); i++) out.push(a[(off + i) % n]);
    return out;
}

function spin(it: any, r: number): any {
    if (!it || !it.o) return it;
    const o = rot(it.o, r);
    const c = ((it.c - r) % 4 + 4) % 4;
    return { q: it.q, o, c };
}

function bankFor(p: ExamParams): Bank | null {
    if (!p || p.type !== 'امتحان') return null;
    const ids = Object.keys(BANK);
    let fallback: Bank | null = null;
    for (let i = 0; i < ids.length; i++) {
        const b = BANK[ids[i]];
        if (!b || !b.units) continue;
        if (p.grade && b.grade && p.grade !== b.grade) continue;
        if (b.curr) {
            if (b.curr.test && b.curr.test(p.curr || '')) return b;
            if (!p.curr) return b;
            continue;
        }
        if (!fallback) fallback = b;
    }
    return fallback;
}

function unitList(b: Bank): number[] {
    return Object.keys(b.units)
        .map(Number)
        .sort((x, y) => x - y);
}

function unitsFor(p: ExamParams, b: Bank): number[] {
    const all = unitList(b);
    let lo = all[0];
    let hi = all[all.length - 1];
    if (p && p.units) {
        lo = Math.max(all[0], p.units[0]);
        hi = Math.min(all[all.length - 1], p.units[1]);
    }
    if (hi < lo) hi = lo;
    const out: number[] = [];
    for (let u = lo; u <= hi; u++) if (b.units[u]) out.push(u);
    return out.length ? out : [all[0]];
}

function opts(o: string[], c: number, showAns: boolean, wide?: boolean): string {
    let cells = '';
    for (let i = 0; i < o.length; i++) {
        const t = e(o[i]);
        cells +=
            showAns && i === c
                ? `<span class="gok">${L[i]}) ${t} \u2713</span>`
                : `<span>${L[i]}) ${t}</span>`;
    }
    return `<div class="gopts${wide ? ' w' : ''}">${cells}</div>`;
}

function line(): string {
    return '<div class="gline"></div>';
}

/* منهج البنك: عادي ولا هالو بلس. البنك اللي جاي من تصدير المكتبة كله منهج عادي،
   ومفيش بنك بلس متسجل، فالورقة لازم تطبع المسار عشان مايتلبسش على حد. */
export type Track = 'regular' | 'plus';

export const BANK_TRACK: Record<string, Track> = {};

export function trackFor(gradeKey: string): Track {
    return BANK_TRACK[gradeKey] || 'regular';
}

export function trackLabel(bank: Bank): string {
    const key = Object.keys(BANK).find((item) => BANK[item] === bank);
    return trackFor(key || '') === 'plus' ? 'Hello Plus' : 'Regular English';
}

export function hasBank(gradeKey: string): boolean {
    return Boolean(bankForGrade(gradeKey));
}

export function unitNumbers(gradeKey: string): number[] {
    const bank = bankForGrade(gradeKey);
    return bank ? unitList(bank) : [];
}

export function buildExam(p: ExamParams, showAns: boolean, model: number): Paper {
    model = model || 0;
    const b = bankFor(p) as Bank;
    const us = unitsFor(p, b);
    const mLabel = MODELS[model] || 'A';
    const title =
        (/^English/i.test(b.label) ? '' : 'English Exam \u2014 ') +
        b.label +
        ' \u2014 Unit' +
        (us.length > 1 ? 's ' : ' ') +
        us.join(', ') +
        ' \u2014 Model ' +
        mLabel;
    const h: string[] = [];

    h.push(
        `<div class="ginfo"><span>Name: ..............................</span><span>Class: ...........</span><span>Time: 1 hour 15 min</span><span>Model: ${mLabel}</span></div>`,
    );
    h.push(
        `<div class="gnote">Track: <b>${e(trackLabel(b))}</b> &nbsp;|&nbsp; Based on <i>${e(b.label)}</i>${
            (b as any).source ? ` (${e((b as any).source)})` : ''
        }: ${us.map((u) => `Unit ${u} <i>${e(b.units[u].title)}</i>`).join(', ')}. Model ${mLabel}.</div>`,
    );

    /* Q1: خمسة اختيارات من كل وحدة، بنقطة بداية مختلفة لكل نموذج + ترتيب اختيارات مختلف */
    const q1: any[] = [];
    const perU = Math.max(3, Math.min(5, Math.floor(20 / us.length)));
    us.forEach((u, ui) => {
        const arr = b.units[u].mcq;
        const picked = take5(arr, (model * 2 + ui) % arr.length).slice(0, perU);
        picked.forEach((it) => {
            q1.push(spin(it, model));
        });
    });
    const total = q1.length + 35 + (b.lit ? 10 : 0);
    h.push(`<div class="gh"><span>Question 1: Choose the correct answer</span><span>(${q1.length} marks)</span></div>`);
    q1.forEach((it, i) => {
        h.push(`<div class="gq">${i + 1}. ${e(it.q)}${opts(it.o, it.c, showAns)}</div>`);
    });

    /* Q2: صحح الخطأ — بنبدأ من مكان مختلف في كل نموذج */
    const pool: any[] = [];
    let i2 = model;
    const q2: any[] = [];
    us.forEach((u) => {
        pool.push(b.units[u].correct);
    });
    while (q2.length < 5) {
        let added = false;
        for (let k = 0; k < pool.length && q2.length < 5; k++) {
            if (pool[k][i2]) {
                q2.push(pool[k][i2]);
                added = true;
            }
        }
        if (!added) break;
        i2++;
    }
    h.push('<div class="gh"><span>Question 2: Correct the mistake in brackets</span><span>(5 marks)</span></div>');
    q2.forEach((it, i) => {
        h.push(
            `<div class="gq">${i + 1}. ${e(it.q)}${showAns ? `<div class="gans">Answer: ${e(it.a)}</div>` : line()}</div>`,
        );
    });

    /* Q3: رتب — برضه بمكان بداية مختلف */
    const pool3: any[] = [];
    let i3 = model;
    const q3: any[] = [];
    us.forEach((u) => {
        pool3.push(b.units[u].rearr);
    });
    while (q3.length < 4) {
        let added3 = false;
        for (let k3 = 0; k3 < pool3.length && q3.length < 4; k3++) {
            if (pool3[k3][i3]) {
                q3.push(pool3[k3][i3]);
                added3 = true;
            }
        }
        if (!added3) break;
        i3++;
    }
    h.push('<div class="gh"><span>Question 3: Rearrange to make correct sentences</span><span>(4 marks)</span></div>');
    q3.forEach((it, i) => {
        h.push(
            `<div class="gq">${i + 1}. <b><u>${e(it.s)}</u></b> / ${e(it.w)}${
                showAns ? `<div class="gans">Answer: ${e(it.a)}</div>` : line()
            }</div>`,
        );
    });

    /* Q4: القطعة من أعلى وحدة في المدى */
    const rd = b.units[us[us.length - 1]].reading;
    h.push('<div class="gh"><span>Question 4: Read the passage, then answer</span><span>(10 marks)</span></div>');
    h.push(`<div class="gpass"><b>${e(rd.title)}</b>${rd.paras.map((x) => `<p>${e(x)}</p>`).join('')}</div>`);
    h.push('<div class="gq"><b>A. Choose the correct answer (4 marks)</b></div>');
    rd.mcq.forEach((it, i) => {
        const s = spin(it, model);
        h.push(`<div class="gq">${i + 1}. ${e(s.q)}${opts(s.o, s.c, showAns, true)}</div>`);
    });
    h.push('<div class="gq"><b>B. Answer the questions (3 marks)</b></div>');
    rd.short.forEach((it, i) => {
        h.push(
            `<div class="gq">${i + 5}. ${e(it.q)}${showAns ? `<div class="gans">Answer: ${e(it.a)}</div>` : line()}</div>`,
        );
    });
    h.push('<div class="gq"><b>C. Find a word in the passage that means (3 marks)</b></div>');
    rd.voc.forEach((it, i) => {
        h.push(
            `<div class="gq">${i + 8}. ${e(it.q)} ${
                showAns ? `<span class="gans">Answer: ${e(it.a)}</span>` : '.....................................'
            }</div>`,
        );
    });

    /* Q5: مفردات — الصندوق والاختيارات بيتغيروا مع النموذج */
    let box: string[] = [];
    let fill: any[] = [];
    let mean: any[] = [];
    us.forEach((u) => {
        const v = b.units[u].vocab;
        box = box.concat(v.box);
        fill = fill.concat(v.fill);
        mean = mean.concat(v.mean);
    });
    box = rot(box, model * 2).slice(0, 6);
    fill = rot(fill, model).slice(0, 3);
    mean = rot(mean, model).slice(0, 3);
    h.push('<div class="gh"><span>Question 5: Vocabulary in context</span><span>(6 marks)</span></div>');
    h.push(
        `<div class="gq"><b>A. Complete with a word from the box (3 marks)</b><div class="gpass" style="text-align:center;font-weight:700">${box
            .map(e)
            .join(' &nbsp;|&nbsp; ')}</div></div>`,
    );
    fill.forEach((it, i) => {
        h.push(
            `<div class="gq">${i + 1}. ${e(it.q)}${showAns ? `<div class="gans">Answer: ${e(it.a)}</div>` : ''}</div>`,
        );
    });
    h.push('<div class="gq"><b>B. Choose the correct meaning (3 marks)</b></div>');
    mean.forEach((it, i) => {
        const s = spin(it, model);
        h.push(`<div class="gq">${i + 4}. ${e(s.q)}${opts(s.o, s.c, showAns, true)}</div>`);
    });

    /* Q6: كتابة */
    const wEmail = b.units[us[0]].writing.email;
    const wEssay = b.units[us[us.length - 1]].writing.essay;
    h.push('<div class="gh"><span>Question 6: Writing</span><span>(10 marks)</span></div>');
    h.push(
        `<div class="gq"><b>Choose ONE topic (about 100 to 120 words).</b><br>a) ${e(wEmail.prompt)}<br>b) ${e(
            wEssay.prompt,
        )}</div>`,
    );
    if (showAns) {
        h.push(`<div class="gq"><b>Model answer (a)</b><div class="gpass">${wEmail.model}</div></div>`);
        h.push(`<div class="gq"><b>Model answer (b)</b><div class="gpass">${wEssay.model}</div></div>`);
        h.push(
            '<div class="gq"><b>Marking guide (10):</b> content and ideas 3, organisation and linking words 2, grammar 3, vocabulary and spelling 2.</div>',
        );
        let row = '';
        let ans = '';
        q1.forEach((it, i) => {
            row += `<td>${i + 1}</td>`;
            ans += `<td>${L[it.c]}</td>`;
        });
        h.push(`<div class="gh"><span>Answer key at a glance</span><span>Model ${mLabel}</span></div>`);
        h.push(`<table style="border-collapse:collapse"><tr>${row}</tr><tr>${ans}</tr></table>`);
        const dist: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
        q1.forEach((it) => {
            dist[L[it.c]]++;
        });
        h.push(
            `<div class="gq" style="font-size:12px">Question 1 answers are spread: a=${dist.a}, b=${dist.b}, c=${dist.c}, d=${dist.d}.</div>`,
        );
    } else {
        for (let n = 0; n < 14; n++) h.push(line());
        h.push(
            '<div class="gpass" style="font-size:11.5px;margin-top:10px"><b>Checklist before you hand in:</b> Did you use the grammar of the unit? Did you write 100 to 120 words and check your spelling?</div>',
        );
    }
    if (b.lit) {
        h.push('<div class="gh"><span>Question 7: Literature \u2014 <i>The Lost World</i></span><span>(10 marks)</span></div>');
        h.push('<div class="gq"><b>A. Choose the correct answer (6 marks)</b></div>');
        rot(b.lit.mcq || [], model * 2)
            .slice(0, 6)
            .forEach((it, i) => {
                const s = spin(it, model);
                h.push(`<div class="gq">${i + 1}. ${e(s.q)}${opts(s.o, s.c, showAns, true)}</div>`);
            });
        h.push('<div class="gq"><b>B. Answer the questions (4 marks)</b></div>');
        rot(b.lit.short || [], model)
            .slice(0, 4)
            .forEach((it, i) => {
                h.push(
                    `<div class="gq">${i + 4}. ${e(it.q)}${
                        showAns ? `<div class="gans">Answer: ${e(it.a)}</div>` : line()
                    }</div>`,
                );
            });
    }
    h.push(
        `<div style="text-align:center;font-weight:800;margin-top:10px;color:#b3122f">Good luck! &nbsp; \u2014 &nbsp; Total: ${total} marks</div>`,
    );
    return { html: h.join('\n'), title, total };
}

/** كل النماذج التلاتة ورا بعض، كل واحد في صفحته — زي makeAll في المكتبة */
export function buildAll(p: ExamParams): { html: string; title: string } {
    const parts: string[] = [];
    for (let m = 0; m < 3; m++) {
        const out = buildExam(p, false, m);
        parts.push(`<div style="page-break-after:always;break-after:page;margin-bottom:26px">${out.html}</div>`);
    }
    return { html: parts.join(''), title: 'التلات نماذج \u2014 Model A / B / C' };
}
