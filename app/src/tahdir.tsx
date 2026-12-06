/* تحضير الدروس، كبسولة الوحدة، وبطاقات الكلمات — كلها من بيانات وحدته الحقيقية.
   مفيش محتوى متخيل: الكلمات والأسئلة والقطع كلها من تصدير مكتبته.
   التحضير بيتولّد بقواعد في الكود، مش بنداء موديل، وعشان كده مكتوب عليه كده. */

import React, { useMemo, useState } from 'react';
import { GRADES, MUnit } from './maktabaData';
import { sortGrades } from './grades';
import { Lang } from './shell';

type Mode = 'plan' | 'capsule' | 'cards';

const GRADE_AR: Record<string, string> = {
    'Prim 3': 'تالتة ابتدائي',
    'Prim 4': 'رابعة ابتدائي',
    'Prim 5': 'خامسة ابتدائي',
    'Prim 6': 'سادسة ابتدائي',
    'Prep 1': 'أولى إعدادي',
    'Prep 2': 'تانية إعدادي',
    'Prep 3': 'تالتة إعدادي',
    'Sec 1': 'أولى ثانوي',
    'Sec 2': 'تانية ثانوي',
    'Sec 3': 'تالتة ثانوي',
};

const A4 = `@page { size: A4; margin: 14mm 12mm; }
body { font-family: "Cairo", "Segoe UI", Arial, sans-serif; color: #14203a; margin: 0; direction: rtl; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 15px; margin: 16px 0 6px; color: #1d3f8f; border-bottom: 2px solid #1d3f8f; padding-bottom: 3px; }
.meta { font-size: 12px; color: #4a5a7a; margin-bottom: 10px; }
.brand { display:flex; justify-content:space-between; align-items:baseline; border-bottom:3px solid #b3122f; padding-bottom:6px; margin-bottom:10px; }
.brand b { color:#b3122f; font-size:17px; }
.brand span { font-size:11px; color:#333; }
ul { margin: 4px 18px 8px 0; padding: 0; }
li { font-size: 12.5px; line-height: 1.6; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
td, th { border: 1px solid #c8d3e8; padding: 5px 7px; text-align: right; }
.box { border: 1px solid #c8d3e8; border-radius: 8px; padding: 8px 10px; margin: 6px 0; font-size: 12.5px; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cards.four { grid-template-columns: 1fr; }
.card { border: 2px dashed #1d3f8f; border-radius: 10px; padding: 10px; min-height: 46mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
.card .w { font-size: 20px; font-weight: 800; color: #14203a; }
.card .m { font-size: 15px; color: #1d3f8f; margin-top: 6px; }
.note { font-size: 11px; color: #7a4b00; background: #fff8e6; border: 1px solid #f0d79a; border-radius: 8px; padding: 6px 9px; margin-top: 10px; }
`;

function esc(value: string): string {
    return String(value == null ? '' : value).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
}

function brandBar(title: string, sub: string): string {
    return `<div class="brand"><b>مستر محمد صلاح</b><span>01555537241</span></div><h1>${esc(title)}</h1><p class="meta">${esc(sub)}</p>`;
}

function vocabRows(unit: MUnit): { word: string; meaning: string }[] {
    const rows: { word: string; meaning: string }[] = [];
    (unit.vocab?.mean || []).forEach((item) => {
        const correct = item.o && item.o[item.c] ? item.o[item.c] : '';
        if (item.q && correct) rows.push({ word: item.q, meaning: correct });
    });
    (unit.vocab?.fill || []).forEach((item) => {
        if (item.q && item.a) rows.push({ word: item.a, meaning: item.q });
    });
    (unit.vocab?.box || []).forEach((word) => {
        if (!rows.some((row) => row.word.toLowerCase() === word.toLowerCase())) rows.push({ word, meaning: '—' });
    });
    return rows;
}

function buildPlan(gradeName: string, unit: MUnit): string {
    const vocab = vocabRows(unit).slice(0, 10);
    const mcq = (unit.mcq || []).slice(0, 6);
    const reading = unit.reading;
    const writing = unit.writing?.essay?.prompt || unit.writing?.email?.prompt || '';
    const objectives = [
        `يتعرّف الطلبة على ${vocab.length} كلمة جديدة من الوحدة ويستخدموها في جمل.`,
        `يقرأ الطلبة نص «${reading?.title || unit.title}» ويجاوبوا على أسئلة الفهم.`,
        `يكتب الطلبة ${writing ? 'فقرة قصيرة عن المطلوب في الوحدة' : 'جمل صحيحة بالقواعد الجديدة'}.`,
    ];
    const strategies = ['Think–Pair–Share', 'Brainstorming', 'Guided practice', 'Peer correction', 'Quick formative check'];
    const warm = vocab.slice(0, 3).map((row) => `<li>${esc(row.word)}${row.meaning !== '—' ? ` — ${esc(row.meaning)}` : ''}</li>`).join('');
    const present = vocab.slice(0, 8).map((row) => `<li><b>${esc(row.word)}</b>${row.meaning !== '—' ? ` — ${esc(row.meaning)}` : ''}</li>`).join('');
    const practice = mcq.map((item, index) => `<li>${index + 1}. ${esc(item.q)}</li>`).join('');
    const assessment = (unit.vocab?.mean || []).slice(0, 3).map((item, index) => `<li>${index + 1}. ${esc(item.q)}</li>`).join('');
    return `<h2>الأهداف</h2><ul>${objectives.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
<h2>الاستراتيجيات</h2><div class="box">${strategies.join(' · ')}</div>
<h2>تهيئة (٥ دقائق)</h2><ul>${warm}</ul>
<h2>العرض (١٥ دقيقة)</h2><ul>${present}</ul>
<h2>تدريب موجّه (١٥ دقيقة)</h2><ul>${practice || '<li>الوحدة مافيهاش أسئلة اختيار في تصديرك.</li>'}</ul>
<h2>القراءة</h2><div class="box">${esc(reading?.title || 'مفيش قطعة قراءة متسجلة للوحدة دي في تصديرك')}</div>
<h2>الفروق الفردية</h2><ul><li>الطلبة الأسرع: يكتبوا جمل إضافية بالكلمات الجديدة.</li><li>الطلبة اللي محتاجين دعم: بطاقات الكلمات + مراجعة مع الزميل.</li></ul>
<h2>تقييم سريع (٥ دقائق)</h2><ul>${assessment || '<li>مفيش أسئلة مفردات متسجلة للوحدة دي.</li>'}</ul>
<h2>الواجب</h2><div class="box">${esc(writing || 'مفيش نموذج كتابة متسجل للوحدة دي في تصديرك.')}</div>
<p class="note">التحضير ده متولّد بقواعد من بيانات وحدتك في مكتبتك (الكلمات والأسئلة والقطعة)، مش من موديل ذكاء اصطناعي، ومفيش فيه أي بيانات طالب.</p>`;
}

function buildCapsule(gradeName: string, unit: MUnit): string {
    const vocab = vocabRows(unit);
    const rows = vocab.slice(0, 18).map((row) => `<tr><td>${esc(row.word)}</td><td>${esc(row.meaning)}</td></tr>`).join('');
    const mcq = (unit.mcq || []).slice(0, 6).map((item, index) => `<li>${index + 1}. ${esc(item.q)}</li>`).join('');
    const ideas = (unit.reading?.short || []).slice(0, 4).map((item) => `<li>${esc(item.q)}</li>`).join('');
    return `<h2>مفردات الوحدة (${vocab.length})</h2><table><tr><th>الكلمة</th><th>المعنى</th></tr>${rows || '<tr><td colspan="2">مفيش مفردات متسجلة</td></tr>'}</table>
<h2>قواعد الوحدة</h2><p class="box">القواعد مش متسجلة كنص منفصل في تصدير مكتبتك. اللي متسجل هو الأسئلة اللي بتقيسها، وهي تحت.</p>
<h2>أفكار امتحان</h2><ul>${ideas || '<li>مفيش أسئلة قراءة قصيرة متسجلة للوحدة دي.</li>'}</ul>
<h2>نموذج امتحان سريع</h2><ul>${mcq || '<li>مفيش أسئلة اختيار متسجلة للوحدة دي.</li>'}</ul>
<p class="note">كل اللي فوق من بيانات وحدتك في تصدير مكتبتك.</p>`;
}

function buildCards(gradeName: string, unit: MUnit, perPage: number): string {
    const vocab = vocabRows(unit);
    const cards = vocab.map((row) => `<div class="card"><span class="w">${esc(row.word)}</span><span class="m">${esc(row.meaning)}</span></div>`).join('');
    return `<h2>بطاقات كلمات الوحدة (${vocab.length}) — ${perPage} في الصفحة</h2><div class="cards${perPage === 4 ? ' four' : ''}">${cards || '<p>مفيش مفردات متسجلة للوحدة دي.</p>'}</div>`;
}

export function TahdirScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const ordered = useMemo(() => sortGrades(GRADES), []);
    const [gradeKey, setGradeKey] = useState(ordered[0]?.key || '');
    const grade = ordered.find((item) => item.key === gradeKey) || ordered[0];
    const [unitNumber, setUnitNumber] = useState(grade?.units[0]?.n || 1);
    const unit = grade?.units.find((item) => item.n === unitNumber) || grade?.units[0];
    const [mode, setMode] = useState<Mode>('plan');
    const [perPage, setPerPage] = useState(8);

    if (!grade || !unit) {
        return (
            <div className="ms-page">
                <p className="ms-note">{ar ? 'مفيش وحدات في تصدير مكتبتك.' : 'No units in your library export.'}</p>
            </div>
        );
    }

    const title =
        mode === 'plan' ? 'تحضير درس' : mode === 'capsule' ? 'كبسولة الوحدة' : 'بطاقات المفردات';
    const sub = `${GRADE_AR[grade.grade] || grade.grade} · يونت ${unit.n}: ${unit.title}`;
    const body =
        mode === 'plan' ? buildPlan(grade.grade, unit) : mode === 'capsule' ? buildCapsule(grade.grade, unit) : buildCards(grade.grade, unit, perPage);
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)} — ${esc(sub)}</title><style>${A4}</style></head><body>${brandBar(title, sub)}${body}</body></html>`;

    const download = () => {
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${title} - ${GRADE_AR[grade.grade] || grade.grade} - يونت ${unit.n}.html`;
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'تحضير وكبسولات وبطاقات' : 'Preparation, capsules, cards'}</h1>
                <p>
                    {ar
                        ? 'بتختار الصف والوحدة، والبرنامج يجهّز التحضير أو كبسولة الوحدة أو بطاقات الكلمات من بيانات وحدتك نفسها، وتنزّلها A4.'
                        : 'Pick a grade and unit; the app builds the plan, the unit capsule or the word cards from that unit’s own data, ready for A4.'}
                </p>
            </header>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'اختار' : 'Choose'}</h2>
                    <span className="ms-card-sub">{sub}</span>
                </div>
                <p className="ms-field-label">{ar ? 'الصف' : 'Grade'}</p>
                <div className="ms-chips">
                    {ordered.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            className={`ms-chip${item.key === gradeKey ? ' is-on' : ''}`}
                            onClick={() => {
                                setGradeKey(item.key);
                                setUnitNumber(item.units[0]?.n || 1);
                            }}
                        >
                            {GRADE_AR[item.grade] || item.grade}
                        </button>
                    ))}
                </div>
                <p className="ms-field-label">{ar ? 'الوحدة' : 'Unit'}</p>
                <div className="ms-chips">
                    {grade.units.map((item) => (
                        <button
                            key={item.n}
                            type="button"
                            className={`ms-chip${item.n === unitNumber ? ' is-on' : ''}`}
                            onClick={() => setUnitNumber(item.n)}
                        >
                            {`يونت ${item.n}`}
                        </button>
                    ))}
                </div>
                <p className="ms-field-label">{ar ? 'المطلوب' : 'Output'}</p>
                <div className="ms-chips">
                    <button type="button" className={`ms-chip${mode === 'plan' ? ' is-on' : ''}`} onClick={() => setMode('plan')}>
                        {ar ? 'تحضير الدرس' : 'Lesson plan'}
                    </button>
                    <button type="button" className={`ms-chip${mode === 'capsule' ? ' is-on' : ''}`} onClick={() => setMode('capsule')}>
                        {ar ? 'كبسولة الوحدة' : 'Unit capsule'}
                    </button>
                    <button type="button" className={`ms-chip${mode === 'cards' ? ' is-on' : ''}`} onClick={() => setMode('cards')}>
                        {ar ? 'بطاقات الكلمات' : 'Word cards'}
                    </button>
                    {mode === 'cards' ? (
                        <>
                            <button type="button" className={`ms-chip${perPage === 8 ? ' is-on' : ''}`} onClick={() => setPerPage(8)}>
                                ٨ في الصفحة
                            </button>
                            <button type="button" className={`ms-chip${perPage === 4 ? ' is-on' : ''}`} onClick={() => setPerPage(4)}>
                                ٤ في الصفحة
                            </button>
                        </>
                    ) : null}
                </div>
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={download}>
                        {ar ? 'نزّل A4' : 'Download A4'}
                    </button>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => window.open(URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })), '_blank')}>
                        {ar ? 'افتح للمعاينة والطبع' : 'Open to preview and print'}
                    </button>
                </div>
                <p className="ms-note">
                    {ar
                        ? 'التحضير والكبسولة والبطاقات بتتولد بقواعد من بيانات وحدتك (كلمات، أسئلة، قطعة، كتابة)، مش من موديل. لو حاجة مش متسجلة في تصديرك، بنكتبها بصراحة بدل ما نخترعها.'
                        : 'Generated by rules from your unit data, not by a model. Anything missing from your export is stated plainly instead of invented.'}
                </p>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'اللي هيتنزّل' : 'What you get'}</h2>
                    <span className="ms-card-sub">{title}</span>
                </div>
                <div
                    className="ms-a4"
                    dir="rtl"
                    dangerouslySetInnerHTML={{
                        __html: `<style>${A4.replace(/@page[^}]*\}/, '')}</style>` + brandBar(title, sub) + body,
                    }}
                />
            </section>
        </div>
    );
}
