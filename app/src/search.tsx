/* بحث شامل — بيدوّر في الموظفين، مكتبته، الوحدات، وأسئلة البنك، وأسماء الشاشات.
   كله من بيانات موجودة جوه البرنامج نفسه (نفس بيانات المكتبة والبنك)،
   مفيش نت ولا موديل، ومفيش نتيجة بتتخترع: لو مفيش تطابق بنقول مفيش. */

import React, { useMemo, useState } from 'react';
import { Link } from '@instinct/files';
import { employees } from './employees';
import { DOCS, GRADES } from './maktabaData';
import { sortGrades } from './grades';
import { Lang } from './shell';

const PAGES: { to: string; ar: string; en: string; words: string }[] = [
    { to: '/', ar: 'الرئيسية', en: 'Home', words: 'الرئيسية home dashboard لوحة' },
    { to: '/director', ar: 'المدير الأكاديمي', en: 'Academic director', words: 'المدير الاكاديمي director' },
    { to: '/employees', ar: 'الموظفين', en: 'Team', words: 'الموظفين الفريق team employees' },
    { to: '/approvals', ar: 'مركز الموافقات', en: 'Approval center', words: 'موافقات اعتماد approval' },
    { to: '/library', ar: 'مصنع الامتحانات', en: 'Exam factory', words: 'امتحان امتحانات exams مصنع' },
    { to: '/maktaba', ar: 'مكتبتي', en: 'My library', words: 'مكتبة مذكرات ملفات library' },
    { to: '/tahdir', ar: 'تحضير وكبسولات وبطاقات', en: 'Preparation', words: 'تحضير كبسولة بطاقات preparation cards' },
    { to: '/bank', ar: 'بنك الأسئلة', en: 'Question bank', words: 'اسئلة بنك questions bank' },
    { to: '/students', ar: 'الطلاب والحضور', en: 'Students', words: 'طلاب حضور students attendance' },
    { to: '/finance', ar: 'المالية', en: 'Finance', words: 'مالية فلوس ايراد مصروف finance money' },
    { to: '/schedule', ar: 'الجدول', en: 'Schedule', words: 'جدول مواعيد حصص schedule' },
    { to: '/studio', ar: 'الاستوديو التعليمي', en: 'Education studio', words: 'استوديو تعليم studio' },
];

type Hit = { group: string; title: string; sub: string; to: string };

function normalize(value: string): string {
    return String(value || '')
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[\u064B-\u0652]/g, '');
}

export function SearchScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [query, setQuery] = useState(() => {
        const raw = String(window.location.hash || '');
        const index = raw.indexOf('?');
        if (index < 0) return '';
        const params = new URLSearchParams(raw.slice(index + 1));
        return params.get('q') || '';
    });
    const needle = normalize(query.trim());

    const hits = useMemo<Hit[]>(() => {
        if (needle.length < 2) return [];
        const out: Hit[] = [];

        PAGES.forEach((page) => {
            if (normalize(`${page.ar} ${page.en} ${page.words}`).includes(needle)) {
                out.push({ group: ar ? 'شاشات' : 'Screens', title: ar ? page.ar : page.en, sub: ar ? 'افتح الشاشة' : 'Open', to: page.to });
            }
        });

        employees.forEach((employee) => {
            if (normalize(`${employee.name} ${employee.duty} ${employee.id}`).includes(needle)) {
                out.push({
                    group: ar ? 'الموظفين' : 'Team',
                    title: employee.name,
                    sub: employee.duty,
                    to: `/emp/${employee.id}`,
                });
            }
        });

        DOCS.forEach((doc) => {
            if (normalize(`${doc.name} ${doc.grade} ${doc.cat}`).includes(needle)) {
                out.push({
                    group: ar ? 'مكتبتي' : 'Library',
                    title: doc.name,
                    sub: `${doc.grade} · ${doc.cat}`,
                    to: '/maktaba',
                });
            }
        });

        sortGrades(GRADES).forEach((grade) => {
            grade.units.forEach((unit) => {
                if (normalize(`${unit.title} ${grade.label} unit ${unit.n}`).includes(needle)) {
                    out.push({
                        group: ar ? 'وحدات' : 'Units',
                        title: `${unit.title}`,
                        sub: `${grade.label} · يونت ${unit.n}`,
                        to: '/tahdir',
                    });
                }
            });
        });

        return out.slice(0, 60);
    }, [needle, ar]);

    const grouped = useMemo(() => {
        const map = new Map<string, Hit[]>();
        hits.forEach((hit) => {
            const list = map.get(hit.group) || [];
            list.push(hit);
            map.set(hit.group, list);
        });
        return Array.from(map.entries());
    }, [hits]);

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'بحث شامل' : 'Search'}</h1>
                <p>
                    {ar
                        ? 'دوّر في الموظفين، ملفات مكتبتك، وحدات المنهج، وأسماء الشاشات. البحث جوه البرنامج نفسه، من غير نت.'
                        : 'Search the team, your library files, curriculum units and screen names. All local, no network.'}
                </p>
            </header>

            <section className="ms-card">
                <input
                    className="ms-input"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={ar ? 'اكتب كلمة (حرفين على الأقل)' : 'Type a word (two letters or more)'}
                    autoFocus
                />
                {needle.length < 2 ? (
                    <p className="ms-note">{ar ? 'اكتب حرفين على الأقل.' : 'Type at least two letters.'}</p>
                ) : grouped.length ? (
                    <p className="ms-note">{ar ? `${hits.length} نتيجة` : `${hits.length} results`}</p>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش نتيجة مطابقة. جرّب كلمة تانية من اسم الملف أو الوحدة.' : 'No match. Try another word from the file or unit name.'}</p>
                )}
            </section>

            {grouped.map(([group, list]) => (
                <section className="ms-card" key={group}>
                    <div className="ms-card-head">
                        <h2>{group}</h2>
                        <span className="ms-card-sub">{list.length}</span>
                    </div>
                    <div className="ms-bank-list">
                        {list.map((hit, index) => (
                            <Link to={hit.to} className="ms-bank-item" key={`${group}-${index}`}>
                                <div className="ms-bank-top">
                                    <span className="ms-bank-q">{hit.title}</span>
                                </div>
                                <p className="ms-bank-unit">{hit.sub}</p>
                            </Link>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}
