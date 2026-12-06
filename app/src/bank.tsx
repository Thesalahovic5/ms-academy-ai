/* بنك الأسئلة الشامل — كل أسئلة وحداته الحقيقية في مكان واحد.
   كل سؤال هنا من تصدير مكتبته نفسه (maktabaData)، مفيش سؤال واحد مكتوب بالإيد.
   الفلترة بالصف والوحدة والنوع والبحث، والتنزيل بيطلع ورقة A4 بنفس الفلتر. */

import React, { useMemo, useState } from 'react';
import { GRADES, MUnit } from './maktabaData';
import { sortGrades } from './grades';
import { Lang } from './shell';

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

type Kind = 'mcq' | 'correct' | 'rearr' | 'reading' | 'vocab' | 'writing';

const KIND_AR: Record<Kind, string> = {
    mcq: 'اختيار من متعدد',
    correct: 'صحح الخطأ',
    rearr: 'رتّب الكلمات',
    reading: 'قراءة',
    vocab: 'مفردات',
    writing: 'كتابة',
};

type Item = { kind: Kind; unit: number; unitTitle: string; q: string; a: string; options?: string[] };

const A4 = `@page { size: A4; margin: 14mm 12mm; }
body { font-family: "Cairo", "Segoe UI", Arial, sans-serif; color: #14203a; margin: 0; direction: rtl; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 15px; margin: 16px 0 6px; color: #1d3f8f; border-bottom: 2px solid #1d3f8f; padding-bottom: 3px; }
.meta { font-size: 12px; color: #4a5a7a; margin-bottom: 10px; }
.brand { display:flex; justify-content:space-between; align-items:baseline; border-bottom:3px solid #b3122f; padding-bottom:6px; margin-bottom:10px; }
.brand b { color:#b3122f; font-size:17px; }
.brand span { font-size:11px; color:#333; }
.q { font-size: 12.5px; line-height: 1.7; margin: 0 0 6px; }
.q b { color: #1d3f8f; }
.o { font-size: 12px; color: #33415e; margin: 0 0 8px; }
.note { font-size: 11px; color: #7a4b00; background: #fff8e6; border: 1px solid #f0d79a; border-radius: 8px; padding: 6px 9px; margin-top: 10px; }
`;

function esc(value: string): string {
    return String(value == null ? '' : value).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
}

function itemsFor(unit: MUnit): Item[] {
    const out: Item[] = [];
    (unit.mcq || []).forEach((item) => {
        const answer = item.o && item.o[item.c] ? item.o[item.c] : '';
        out.push({ kind: 'mcq', unit: unit.n, unitTitle: unit.title, q: item.q, a: answer, options: item.o });
    });
    (unit.correct || []).forEach((item) => out.push({ kind: 'correct', unit: unit.n, unitTitle: unit.title, q: item.q, a: item.a }));
    (unit.rearr || []).forEach((item) => out.push({ kind: 'rearr', unit: unit.n, unitTitle: unit.title, q: item.w, a: item.a }));
    (unit.reading?.mcq || []).forEach((item) => {
        const answer = item.o && item.o[item.c] ? item.o[item.c] : '';
        out.push({ kind: 'reading', unit: unit.n, unitTitle: unit.title, q: item.q, a: answer, options: item.o });
    });
    (unit.reading?.short || []).forEach((item) => out.push({ kind: 'reading', unit: unit.n, unitTitle: unit.title, q: item.q, a: item.a }));
    (unit.vocab?.fill || []).forEach((item) => out.push({ kind: 'vocab', unit: unit.n, unitTitle: unit.title, q: item.q, a: item.a }));
    (unit.vocab?.mean || []).forEach((item) => {
        const answer = item.o && item.o[item.c] ? item.o[item.c] : '';
        out.push({ kind: 'vocab', unit: unit.n, unitTitle: unit.title, q: item.q, a: answer, options: item.o });
    });
    (unit.writing?.email?.prompt ? [{ q: unit.writing.email.prompt, a: unit.writing.email.model }] : []).forEach((item) =>
        out.push({ kind: 'writing', unit: unit.n, unitTitle: unit.title, q: item.q, a: item.a }),
    );
    (unit.writing?.essay?.prompt ? [{ q: unit.writing.essay.prompt, a: unit.writing.essay.model }] : []).forEach((item) =>
        out.push({ kind: 'writing', unit: unit.n, unitTitle: unit.title, q: item.q, a: item.a }),
    );
    return out;
}

export function BankScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const ordered = useMemo(() => sortGrades(GRADES), []);
    const [gradeKey, setGradeKey] = useState(ordered[0]?.key || '');
    const grade = ordered.find((item) => item.key === gradeKey) || ordered[0];
    const [unitFilter, setUnitFilter] = useState<number | 0>(0);
    const [kindFilter, setKindFilter] = useState<Kind | 'all'>('all');
    const [search, setSearch] = useState('');
    const [showAnswers, setShowAnswers] = useState(true);

    const all = useMemo(() => (grade ? grade.units.flatMap((unit) => itemsFor(unit)) : []), [grade]);

    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return all.filter((item) => {
            if (unitFilter && item.unit !== unitFilter) return false;
            if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
            if (needle && !`${item.q} ${item.a}`.toLowerCase().includes(needle)) return false;
            return true;
        });
    }, [all, unitFilter, kindFilter, search]);

    const counts = useMemo(() => {
        const out: Record<string, number> = { all: all.length };
        (['mcq', 'correct', 'rearr', 'reading', 'vocab', 'writing'] as Kind[]).forEach((kind) => {
            out[kind] = all.filter((item) => item.kind === kind).length;
        });
        return out;
    }, [all]);

    if (!grade) {
        return (
            <div className="ms-page">
                <p className="ms-note">{ar ? 'مفيش وحدات في تصدير مكتبتك.' : 'No units in your library export.'}</p>
            </div>
        );
    }

    const sub = `${GRADE_AR[grade.grade] || grade.grade}${unitFilter ? ` · يونت ${unitFilter}` : ' · كل الوحدات'}`;

    const buildHtml = () => {
        const groups = new Map<string, Item[]>();
        filtered.forEach((item) => {
            const key = `${KIND_AR[item.kind]} — يونت ${item.unit}`;
            const list = groups.get(key) || [];
            list.push(item);
            groups.set(key, list);
        });
        const body = Array.from(groups.entries())
            .map(([title, list]) => {
                const rows = list
                    .map(
                        (item, index) =>
                            `<p class="q">${index + 1}. ${esc(item.q)}${
                                showAnswers ? ` <b>(${esc(item.a)})</b>` : ''
                            }</p>${item.options ? `<p class="o">${item.options.map(esc).join(' / ')}</p>` : ''}`,
                    )
                    .join('');
                return `<h2>${esc(title)} (${list.length})</h2>${rows}`;
            })
            .join('');
        return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بنك الأسئلة — ${esc(sub)}</title><style>${A4}</style></head><body>
<div class="brand"><b>مستر محمد صلاح</b><span>01555537241</span></div>
<h1>بنك الأسئلة الشامل</h1><p class="meta">${esc(sub)} · ${filtered.length} سؤال${showAnswers ? ' · بالإجابات' : ''}</p>
${body || '<p class="q">مفيش أسئلة مطابقة للفلتر ده.</p>'}
<p class="note">كل الأسئلة من تصدير مكتبتك نفسه، مفيش سؤال مكتوب بالإيد.</p>
</body></html>`;
    };

    const download = () => {
        const blob = new Blob([buildHtml()], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `بنك الأسئلة - ${GRADE_AR[grade.grade] || grade.grade}${unitFilter ? ` - يونت ${unitFilter}` : ''}.html`;
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'بنك الأسئلة الشامل' : 'Question bank'}</h1>
                <p>
                    {ar
                        ? 'كل أسئلة وحداتك في مكان واحد: اختيار من متعدد، صحح الخطأ، ترتيب، قراءة، مفردات وكتابة. تفلتر بالوحدة والنوع، تدوّر بكلمة، وتنزّل ورقة A4.'
                        : 'Every question in your units in one place: MCQ, correct the error, ordering, reading, vocabulary and writing. Filter by unit and type, search, and download an A4 sheet.'}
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
                                setUnitFilter(0);
                                setKindFilter('all');
                                setSearch('');
                            }}
                        >
                            {GRADE_AR[item.grade] || item.grade}
                        </button>
                    ))}
                </div>
                <p className="ms-field-label">{ar ? 'الوحدة' : 'Unit'}</p>
                <div className="ms-chips">
                    <button type="button" className={`ms-chip${unitFilter === 0 ? ' is-on' : ''}`} onClick={() => setUnitFilter(0)}>
                        {ar ? 'كل الوحدات' : 'All units'}
                    </button>
                    {grade.units.map((item) => (
                        <button
                            key={item.n}
                            type="button"
                            className={`ms-chip${unitFilter === item.n ? ' is-on' : ''}`}
                            onClick={() => setUnitFilter(item.n)}
                        >
                            {`يونت ${item.n}`}
                        </button>
                    ))}
                </div>
                <p className="ms-field-label">{ar ? 'النوع' : 'Type'}</p>
                <div className="ms-chips">
                    <button type="button" className={`ms-chip${kindFilter === 'all' ? ' is-on' : ''}`} onClick={() => setKindFilter('all')}>
                        {`الكل (${counts.all})`}
                    </button>
                    {(['mcq', 'correct', 'rearr', 'reading', 'vocab', 'writing'] as Kind[]).map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            className={`ms-chip${kindFilter === kind ? ' is-on' : ''}`}
                            onClick={() => setKindFilter(kind)}
                            disabled={!counts[kind]}
                        >
                            {`${KIND_AR[kind]} (${counts[kind]})`}
                        </button>
                    ))}
                </div>
                <p className="ms-field-label">{ar ? 'دوّر' : 'Search'}</p>
                <input
                    className="ms-input"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={ar ? 'كلمة من السؤال أو الإجابة' : 'A word from the question or answer'}
                />
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={download} disabled={!filtered.length}>
                        {ar ? `نزّل A4 (${filtered.length})` : `Download A4 (${filtered.length})`}
                    </button>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setShowAnswers((value) => !value)}>
                        {showAnswers ? (ar ? 'إخفاء الإجابات' : 'Hide answers') : ar ? 'إظهار الإجابات' : 'Show answers'}
                    </button>
                </div>
                <p className="ms-note">
                    {ar
                        ? 'كل سؤال هنا من تصدير مكتبتك نفسه. الصفوف اللي ملهاش بنك في تصديرك (زي محتوى Hello Plus) مش هتلاقي فيها أسئلة، ومش بنخترع مكانها.'
                        : 'Every question comes from your own export. Grades without a bank in your export (such as Hello Plus content) show no questions rather than invented ones.'}
                </p>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? `الأسئلة (${filtered.length})` : `Questions (${filtered.length})`}</h2>
                    <span className="ms-card-sub">{showAnswers ? (ar ? 'بالإجابات' : 'with answers') : ar ? 'من غير إجابات' : 'without answers'}</span>
                </div>
                {filtered.length ? (
                    <div className="ms-bank-list">
                        {filtered.slice(0, 120).map((item, index) => (
                            <article className="ms-bank-item" key={`${item.kind}-${item.unit}-${index}`}>
                                <div className="ms-bank-top">
                                    <span className="ms-kind">{KIND_AR[item.kind]}</span>
                                    <span className="ms-bank-unit">{`يونت ${item.unit} · ${item.unitTitle}`}</span>
                                </div>
                                <p className="ms-bank-q">{item.q}</p>
                                {item.options ? <p className="ms-bank-o">{item.options.join(' / ')}</p> : null}
                                {showAnswers ? <p className="ms-bank-a">{item.a || (ar ? '— مفيش إجابة مسجلة' : '— no recorded answer')}</p> : null}
                            </article>
                        ))}
                        {filtered.length > 120 ? (
                            <p className="ms-note">
                                {ar ? `بيتعرض أول ١٢٠ سؤال، والتنزيل بيشمل كل ${filtered.length}.` : `Showing the first 120; the download includes all ${filtered.length}.`}
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش أسئلة مطابقة للفلتر ده.' : 'No questions match this filter.'}</p>
                )}
            </section>
        </div>
    );
}
