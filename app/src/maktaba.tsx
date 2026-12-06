/* مكتبته — تصفح حقيقي لملفات مكتبته وبنك أسئلته.
   كل رقم هنا من تصدير مكتبته: مفيش عدد متخيل، واللي مش موجود في التصدير
   بيتكتب "—" مع سبب واضح. المفضلة بتتخزن على الجهاز. */

import React, { useMemo, useState } from 'react';
import { DOCS } from './maktabaData';
import { GRADE_ORDER, gradeRank } from './grades';
import { Lang } from './shell';
import { Link } from '@instinct/files';

type Doc = (typeof DOCS)[number];

const TYPES = ['امتحانات', 'مراجعات', 'ملخصات وأوراق', 'فيديوهات', 'مراجع'];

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

/* الترم من اسم الملف: T1 / ترم أول، T2 / ترم تاني. لو مش مكتوب، بنقول مش معروف. */
function termOf(doc: Doc): string {
    const name = doc.name || '';
    if (/T1|term\s*1|ترم أول|الترم الأول/i.test(name)) return 'الترم الأول';
    if (/T2|term\s*2|ترم تاني|الترم الثاني/i.test(name)) return 'الترم التاني';
    return '';
}

/* التصنيف: منهج بلس لو الملف عليه curr، وإلا "منهج عادي" لو الصف معروف. */
function trackOf(doc: Doc): string {
    if (doc.curr === 'بلس') return 'هالو بلس';
    if (doc.curr) return doc.curr;
    return doc.grade ? 'منهج عادي' : '';
}

export function MaktabaScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [grade, setGrade] = useState('الكل');
    const [type, setType] = useState('الكل');
    const [term, setTerm] = useState('الكل');
    const [query, setQuery] = useState('');
    const [onlyFav, setOnlyFav] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    const [favs, setFavs] = useState<string[]>(() => {
        try {
            const raw = localStorage.getItem('ms-favs.v1');
            return raw ? (JSON.parse(raw) as string[]) : [];
        } catch (problem) {
            return [];
        }
    });

    const toggleFav = (id: string) => {
        const next = favs.includes(id) ? favs.filter((item) => item !== id) : [...favs, id];
        setFavs(next);
        try {
            localStorage.setItem('ms-favs.v1', JSON.stringify(next));
        } catch (problem) {
            /* التخزين ممتلئ أو مقفول */
        }
    };

    const grades = useMemo(() => {
        const seen = new Set(DOCS.map((doc) => doc.grade).filter(Boolean));
        return Array.from(seen).sort((a, b) => gradeRank(a) - gradeRank(b));
    }, []);

    const rows = useMemo(
        () =>
            DOCS.filter((doc) => {
                if (grade !== 'الكل' && doc.grade !== grade) return false;
                if (type !== 'الكل' && doc.cat !== type) return false;
                if (term !== 'الكل' && termOf(doc) !== term) return false;
                if (onlyFav && !favs.includes(doc.id)) return false;
                if (query.trim() && !doc.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
                return true;
            }),
        [grade, type, term, query, onlyFav, favs],
    );

    const exams = rows.filter((doc) => doc.cat === 'امتحانات');
    const opened = rows.find((doc) => doc.id === openId) || DOCS.find((doc) => doc.id === openId) || null;

    const chip = (active: boolean, label: string, onClick: () => void) => (
        <button
            key={label}
            type="button"
            className={`ms-chip${active ? ' is-on' : ''}`}
            onClick={onClick}
            aria-pressed={active}
        >
            {label}
        </button>
    );

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'مكتبتي' : 'My library'}</h1>
                <p>
                    {ar
                        ? `${DOCS.length} ملف في تصدير مكتبتك، بتفلتر بالصف والترم والنوع، وتفتح الملف تشوف صفحاته وتصنيفه وتنزّله.`
                        : `${DOCS.length} files from your own export, filtered by grade, term and type.`}
                </p>
            </header>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'فلتر' : 'Filter'}</h2>
                    <span className="ms-card-sub">
                        {ar ? `${rows.length} ملف مطابق` : `${rows.length} matching files`}
                    </span>
                </div>

                <p className="ms-field-label">{ar ? 'الصف' : 'Grade'}</p>
                <div className="ms-chips">
                    {chip(grade === 'الكل', ar ? 'الكل' : 'All', () => setGrade('الكل'))}
                    {grades.map((item) => chip(grade === item, GRADE_AR[item] || item, () => setGrade(item)))}
                </div>

                <p className="ms-field-label">{ar ? 'النوع' : 'Type'}</p>
                <div className="ms-chips">
                    {chip(type === 'الكل', ar ? 'الكل' : 'All', () => setType('الكل'))}
                    {TYPES.map((item) => chip(type === item, item, () => setType(item)))}
                </div>

                <p className="ms-field-label">{ar ? 'الترم' : 'Term'}</p>
                <div className="ms-chips">
                    {chip(term === 'الكل', ar ? 'الكل' : 'All', () => setTerm('الكل'))}
                    {chip(term === 'الترم الأول', 'الترم الأول', () => setTerm('الترم الأول'))}
                    {chip(term === 'الترم التاني', 'الترم التاني', () => setTerm('الترم التاني'))}
                </div>

                <div className="ms-row-actions">
                    <input
                        className="ms-search-input"
                        value={query}
                        placeholder={ar ? 'دوّر باسم الملف' : 'Search a file name'}
                        onChange={(event) => setQuery(event.target.value)}
                    />
                    {chip(onlyFav, ar ? `المفضلة (${favs.length})` : `Favourites (${favs.length})`, () => setOnlyFav((v) => !v))}
                </div>
                <p className="ms-note">
                    {ar
                        ? 'الترم بيتقرأ من اسم الملف في تصديرك؛ لو مش مكتوب فيه، الملف مابيظهرش تحت ترم معين. الحجم مش موجود في التصدير، فبنكتب — بدل رقم متخيل.'
                        : 'Term is read from the file name in your export; the size is not in the export, so it shows a dash instead of a guess.'}
                </p>
            </section>

            {opened ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{opened.name}</h2>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setOpenId(null)}>
                            {ar ? 'اقفل' : 'Close'}
                        </button>
                    </div>
                    <div className="ms-kv">
                        <span>
                            <b>{ar ? 'الصف' : 'Grade'}</b> {GRADE_AR[opened.grade] || opened.grade || '—'}
                        </span>
                        <span>
                            <b>{ar ? 'النوع' : 'Type'}</b> {opened.cat || '—'}
                        </span>
                        <span>
                            <b>{ar ? 'الترم' : 'Term'}</b> {termOf(opened) || '—'}
                        </span>
                        <span>
                            <b>{ar ? 'التصنيف' : 'Track'}</b> {trackOf(opened) || '—'}
                        </span>
                        <span>
                            <b>{ar ? 'الصفحات' : 'Pages'}</b> {opened.pages ? String(opened.pages) : '—'}
                        </span>
                        <span>
                            <b>{ar ? 'الحجم' : 'Size'}</b> —
                        </span>
                    </div>
                    <div className="ms-row-actions">
                        <a className="ms-btn ms-btn-primary" href={opened.link} target="_blank" rel="noreferrer">
                            {ar ? 'افتح الملف في درايف' : 'Open in Drive'}
                        </a>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => toggleFav(opened.id)}>
                            {favs.includes(opened.id) ? (ar ? 'شيله من المفضلة' : 'Unpin') : ar ? 'ثبّته في المفضلة' : 'Pin'}
                        </button>
                    </div>
                    <p className="ms-note">
                        {ar
                            ? 'التنزيل والمعاينة بيحصلوا من درايف بتاعك، لأن الملف نفسه هناك مش هنا. مفيش نسخة مكررة بنحتفظ بيها.'
                            : 'Download and preview happen on your Drive, where the file actually lives.'}
                    </p>
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الملفات' : 'Files'}</h2>
                    <span className="ms-card-sub">{ar ? 'من تصدير مكتبتك' : 'from your export'}</span>
                </div>
                {rows.length === 0 ? (
                    <p className="ms-note">
                        {ar ? 'مفيش ملف مطابق للفلتر ده في مكتبتك.' : 'No file matches this filter in your library.'}
                    </p>
                ) : (
                    <div className="ms-doclist">
                        {rows.map((doc) => (
                            <button type="button" className="ms-docrow" key={doc.id} onClick={() => setOpenId(doc.id)}>
                                <span className="ms-docrow-main">
                                    <span className="ms-docrow-name">{doc.name}</span>
                                    <span className="ms-docrow-meta">
                                        {[GRADE_AR[doc.grade] || doc.grade || '—', doc.cat, termOf(doc) || '—', doc.pages ? `${doc.pages} صفحة` : 'صفحات —']
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </span>
                                <span
                                    className="ms-docrow-star"
                                    role="button"
                                    tabIndex={0}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        toggleFav(doc.id);
                                    }}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                            event.stopPropagation();
                                            toggleFav(doc.id);
                                        }
                                    }}
                                >
                                    {favs.includes(doc.id) ? '★' : '☆'}
                                </span>
                            </button>
                        ))}
                    </div>
                )}
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'مستودع الامتحانات' : 'Exam repository'}</h2>
                    <span className="ms-card-sub">
                        {ar ? `${exams.length} امتحان في الفلتر الحالي` : `${exams.length} exams in this filter`}
                    </span>
                </div>
                {exams.length === 0 ? (
                    <p className="ms-note">
                        {ar ? 'مفيش امتحانات مطابقة للفلتر ده.' : 'No exams match this filter.'}
                    </p>
                ) : (
                    <div className="ms-ledger">
                        {exams.map((doc) => (
                            <div className="ms-ledger-row" key={doc.id}>
                                <span className="ms-ledger-kind is-in">{GRADE_AR[doc.grade] || doc.grade}</span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{doc.name}</span>
                                    <span className="ms-ledger-meta">
                                        {[termOf(doc) || '—', doc.pages ? `${doc.pages} صفحة` : 'صفحات —'].join(' · ')}
                                    </span>
                                </span>
                                <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setOpenId(doc.id)}>
                                    {ar ? 'افتح' : 'Open'}
                                </button>
                            </div>
                        ))}
                    </div>
                )}
                <p className="ms-note">
                    {ar
                        ? 'ورقة جديدة من بنك أسئلتك بتتعمل من مصنع الامتحانات: '
                        : 'A new paper from your own bank is built in the exam factory: '}
                    <Link to="/library" className="ms-link">
                        {ar ? 'افتح المصنع' : 'open the factory'}
                    </Link>
                </p>
            </section>

            <p className="ms-note">
                {ar
                    ? `ترتيب الصفوف هنا زي المنهج: ${GRADE_ORDER.length} صفوف من ابتدائي لثانوي.`
                    : `${GRADE_ORDER.length} grades in curriculum order.`}
            </p>
        </div>
    );
}
