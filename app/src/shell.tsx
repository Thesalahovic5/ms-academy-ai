import React, { useEffect, useMemo, useState } from 'react';
import { FileButton, Link, useFileContext, useLocalState, useWakeAgent } from '@instinct/files';
import { ASK_KIND_AR, Employee, employeeById, employees, waitingOn } from './employees';
import { Avatar } from './avatar';
import { PRIVACY_NOTE_AR, privacyBlockedReason } from './privacy';
import { countJobsWaiting, listJobTasks, listRecentJobs, listRecentTasks, readSession, RecentJob, TaskRow } from './db';
import { DocSheet, JobFile, jobFiles, jobTitleOf } from './docsheet';
import { SignInCard } from './signin';
import { WordBank } from './wordbank';
import { UpdateCard } from './updatecheck';
import { VOICE } from './voice';
import { DOCS } from './maktabaData';
import ownerPhoto from './photos/owner.jpg';
import logoBadge from './photos/logo-badge.png';
import { asTemplate, docHtml, examHtml, PAPER_TEMPLATES, parseExam, TemplateId } from './examdoc';
import { DbError, FUNCTIONS_URL, createJob, finalOutput, readJob, retryJob, startJob } from './db';

/* ——— اللغة ——— */
export type Lang = 'ar' | 'en';

const T: Record<string, { ar: string; en: string }> = {
    brand: { ar: 'إم إس أكاديمي', en: 'MS ACADEMY' },
    brandSub: { ar: 'شركة تعليمية بالذكاء الاصطناعي', en: 'The AI education company' },
    slogan: { ar: 'علّم أحسن. اصنع أذكى. اوصل أبعد.', en: 'Teach better. Create smarter. Lead further.' },
    owner: { ar: 'مستر محمد صلاح', en: 'Mr Mohamed Salah' },
    ownerRole: { ar: 'المالك والمدير التنفيذي', en: 'Owner & CEO' },
    dashboard: { ar: 'الرئيسية', en: 'Dashboard' },
    team: { ar: 'الموظفين', en: 'AI Employees' },
    library: { ar: 'المكتبة', en: 'Knowledge Library' },
    exams: { ar: 'مصنع الامتحانات', en: 'Exam Factory' },
    approvals: { ar: 'مركز الموافقات', en: 'Approval Center' },
    search: { ar: 'دوّر على موظف أو شاشة', en: 'Search an employee or a screen' },
    welcome: { ar: 'أهلاً يا مستر محمد', en: 'Welcome back, Mr Mohamed' },
    welcomeSub: {
        ar: 'شركتك شغالة على شغلك. اختار موظف، اكتب طلبه، وهو بيوصلك على واتساب.',
        en: 'Your company is working on your work. Pick an employee, write the request, it reaches you on WhatsApp.',
    },
    statsEmployees: { ar: 'موظفين', en: 'Employees' },
    statsWaiting: { ar: 'مستنيين حاجة منك', en: 'Waiting on you' },
    statsDocs: { ar: 'ملف في المكتبة', en: 'Library files' },
    statsSent: { ar: 'طلبات بعتها', en: 'Requests sent' },
    teamTitle: { ar: 'فريق الشركة', en: 'Our team' },
    teamSub: { ar: '12 موظف متخصص شغالين معاك', en: '12 specialists working with you' },
    viewAll: { ar: 'شوف الكل', en: 'View all' },
    quickAccess: { ar: 'دخول سريع', en: 'Quick access' },
    quickSub: { ar: 'الشاشات اللي جاهزة دلوقتي', en: 'The screens that are live now' },
    activity: { ar: 'آخر اللي حصل', en: 'Recent activity' },
    activityEmpty: { ar: 'لسه مفيش طلبات من الجهاز ده.', en: 'No requests from this device yet.' },
    assistant: { ar: 'المساعد', en: 'AI Assistant' },
    assistantHello: {
        ar: 'اكتب طلبك هنا وهيوصلني على واتساب، وأنا أرجّعلك الشغل.',
        en: 'Write your request here and it reaches me on WhatsApp; I send the work back.',
    },
    assistantPlaceholder: { ar: 'اكتب طلبك…', en: 'Type your request…' },
    assistantSend: { ar: 'ابعت', en: 'Send' },
    assistantSent: { ar: 'الطلب وصل.', en: 'Request received.' },
    approvalTitle: { ar: 'مركز الموافقات', en: 'Approval center' },
    approvalEmpty: { ar: 'مفيش حاجة مستنية موافقة.', en: 'Nothing waiting for approval.' },
    review: { ar: 'راجع', en: 'Review' },
    reject: { ar: 'ارفض', en: 'Reject' },
    statusWaiting: { ar: 'مستني حاجة منك', en: 'Waiting on you' },
    statusReady: { ar: 'جاهز يشتغل', en: 'Ready' },
    chartTitle: { ar: 'حالة الشغل النهاردة', en: 'Work status today' },
    chartNote: {
        ar: 'الأرقام دي من شغل الموظفين الحقيقي، مش رسوم بيانية فاضية.',
        en: 'These numbers come from real employee work, not an empty chart.',
    },
    upcoming: { ar: 'مستني منك', en: 'Waiting on you' },
    trophy: { ar: 'التميز في التعليم', en: 'Excellence in education' },
    soon: { ar: 'الشاشة دي في الخطة', en: 'This screen is planned' },
    soonBody: {
        ar: 'المشروع بيتبني مرحلة مرحلة. الشاشة دي هتتبني في مرحلة جاية، ومش هتلاقي فيها أرقام ولا شغل وهمي قبل كده.',
        en: 'The platform is built phase by phase. This screen comes in a later phase, and it will never show invented numbers before it exists.',
    },
    back: { ar: 'رجوع', en: 'Back' },
    truth: {
        ar: 'الشغل اللي الموظفين بيخلصوه بيتحفظ هنا. افتح أي ملف من «آخر اللي الشركة عملته» أو من مركز المستندات.',
        en: 'Finished work is saved here. Open any file from "Latest from the company" or the document centre.',
    },
};

export function t(lang: Lang, key: keyof typeof T | string): string {
    const row = T[key as string];
    return row ? row[lang] : String(key);
}

type NavItem = { to: string; key: string; icon: string; badge?: number; soon?: boolean };

function navItems(lang: Lang, pending: number): NavItem[] {
    return [
        { to: '/', key: 'dashboard', icon: 'grid' },
        { to: '/director', key: 'director', icon: 'star' },
        { to: '/employees', key: 'team', icon: 'users', badge: employees.length },
        { to: '/approvals', key: 'approvals', icon: 'check', badge: pending },
        { to: '/grading', key: 'grading', icon: 'check' },
        { to: '/library', key: 'exams', icon: 'file' },
        { to: '/maktaba', key: 'maktaba', icon: 'book' },
        { to: '/tahdir', key: 'tahdir', icon: 'check' },
        { to: '/bank', key: 'bank', icon: 'abc' },
        { to: '/search', key: 'searchPage', icon: 'search' },
        { to: '/groups', key: 'groups', icon: 'users' },
        { to: '/materials', key: 'materials', icon: 'upload' },
        { to: '/documents', key: 'documents', icon: 'file' },
        { to: '/analytics', key: 'analyticsPage', icon: 'chart' },
        { to: '/automation', key: 'automation', icon: 'bell' },
        { to: '/whatsapp', key: 'whatsapp', icon: 'chat' },
        { to: '/finance', key: 'finance', icon: 'chart' },
        { to: '/schedule', key: 'schedulePage', icon: 'calendar' },
        { to: '/studio', key: 'education', icon: 'book' },
        { to: '/emp/grammar', key: 'grammar', icon: 'lab' },
        { to: '/emp/vocab', key: 'vocab', icon: 'abc' },
        { to: '/emp/video', key: 'video', icon: 'play' },
        { to: '/students', key: 'students', icon: 'user' },
        { to: '/emp/marketing', key: 'marketing', icon: 'mega' },
    ];
}

const EXTRA: Record<string, { ar: string; en: string }> = {
    director: { ar: 'المدير الأكاديمي', en: 'Academic Director' },
    education: { ar: 'استوديو التعليم', en: 'Education Studio' },
    maktaba: { ar: 'مكتبتي', en: 'My library' },
    tahdir: { ar: 'تحضير وبطاقات', en: 'Preparation' },
    bank: { ar: 'بنك الأسئلة', en: 'Question bank' },
    searchPage: { ar: 'بحث شامل', en: 'Search' },
    groups: { ar: 'المجموعات', en: 'Groups' },
    materials: { ar: 'موادي', en: 'My materials' },
    documents: { ar: 'المستندات', en: 'Documents' },
    grading: { ar: 'تصحيح الأوراق', en: 'Paper grading' },
    analyticsPage: { ar: 'التحليلات', en: 'Analytics' },
    automation: { ar: 'الأتمتة والتذكيرات', en: 'Automation' },
    whatsapp: { ar: 'خط الواتساب', en: 'WhatsApp line' },
    grammar: { ar: 'مختبر القواعد', en: 'Grammar Laboratory' },
    vocab: { ar: 'مركز المفردات', en: 'Vocabulary Center' },
    creative: { ar: 'استوديو التصميم', en: 'Creative Studio' },
    video: { ar: 'استوديو الفيديو', en: 'Video Studio' },
    students: { ar: 'إدارة الطلاب', en: 'Student Management' },
    analytics: { ar: 'تحليلات الأداء', en: 'Performance Analytics' },
    marketing: { ar: 'التسويق', en: 'Marketing' },
    finance: { ar: 'مالية الشركة', en: 'Company finance' },
    schedulePage: { ar: 'جدول الشركة', en: 'Company schedule' },
};

function label(lang: Lang, key: string): string {
    const row = T[key] || EXTRA[key];
    return row ? row[lang] : key;
}

/* ——— أيقونات بسيطة بالـ SVG ——— */
function Icon({ name }: { name: string }) {
    const paths: Record<string, string> = {
        grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
        users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87',
        check: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
        file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
        book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
        lab: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3',
        abc: 'M3 18l4-10 4 10M4.5 14h5M15 18V8h3a3 3 0 0 1 0 6h-3',
        palette: 'M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4 6 6 0 0 0-6-6z',
        play: 'M23 7l-7 5 7 5zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
        user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
        chart: 'M3 3v18h18M7 15l4-4 3 3 5-6',
        mega: 'M3 11l18-8v18l-18-8zM7 12v7a2 2 0 0 0 4 0',
        bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
        star: 'M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9z',
        send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
        calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
        globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z',
        search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20.5 20.5 16 16',
        upload: 'M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
        chat: 'M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.9 8.9 0 0 1-4-.9L3 21l1.9-5a8.4 8.4 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z',
    };
    return (
        <svg className="ms-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={paths[name] || paths.grid} />
        </svg>
    );
}

function Logo() {
    /* اللوجو الحقيقي: صورته هو وابنه عمر، نفس اللي على أغلفة المذكرات. */
    return <img className="ms-logo" src={logoBadge} alt="إم إس أكاديمي" />;
}

/* ——— البيانات الحقيقية ——— */
export function pendingApprovals() {
    return employees
        .map((employee) => {
            const message = employee.messages[employee.messages.length - 1];
            return message && message.ask && message.ask.kind === 'approval' ? { employee, message } : null;
        })
        .filter(Boolean) as { employee: Employee; message: any }[];
}

export function useLang() {
    const [stored, setStored] = useLocalState('ms-lang.v1', 'ar' as Lang);
    const lang: Lang = stored === 'en' ? 'en' : 'ar';
    const ready = Boolean(stored);
    return { lang, setLang: (next: Lang) => ready && setStored(next) };
}

export function Shell({ children, lang, setLang, pending }: { children: React.ReactNode; lang: Lang; setLang: (next: Lang) => void; pending: number }) {
    const items = navItems(lang, pending);
    const [more, setMore] = useState(false);
    const [query, setQuery] = useState('');
    const hits = useMemo(() => {
        const q = query.trim();
        if (!q) return [];
        return employees
            .filter((employee) => `${employee.name} ${employee.duty}`.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 5);
    }, [query]);

    return (
        <div className={`ms-app${lang === 'en' ? ' ms-ltr' : ''}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <aside className="ms-side">
                <Link to="/" className="ms-brand">
                    <Logo />
                    <span className="ms-brand-text">
                        <span className="ms-brand-name">{t(lang, 'brand')}</span>
                        <span className="ms-brand-sub">{t(lang, 'brandSub')}</span>
                    </span>
                </Link>
                <nav className="ms-nav">
                    {items.map((item) => (
                        <Link key={item.to} to={item.to} className={`ms-nav-item${item.soon ? ' is-soon' : ''}`}>
                            <Icon name={item.icon} />
                            <span className="ms-nav-label">{label(lang, item.key)}</span>
                            {item.badge ? <span className="ms-badge">{item.badge}</span> : null}
                            {item.soon ? <span className="ms-soon">قريب</span> : null}
                        </Link>
                    ))}
                </nav>
                <div className="ms-owner">
                    <img className="ms-owner-photo" src={ownerPhoto} alt={t(lang, 'owner')} />
                    <span className="ms-owner-text">
                        <span className="ms-owner-name">{t(lang, 'owner')}</span>
                        <span className="ms-owner-role">{t(lang, 'ownerRole')}</span>
                    </span>
                </div>
            </aside>

            <div className="ms-main">
                <header className="ms-top">
                    <div className="ms-search">
                        <input
                            className="ms-search-input"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={t(lang, 'search')}
                            aria-label={t(lang, 'search')}
                        />
                        {hits.length ? (
                            <ul className="ms-hits">
                                {hits.map((employee) => (
                                    <li key={employee.id}>
                                        <Link to={`/emp/${employee.id}`} onClick={() => setQuery('')}>
                                            <b>{employee.name}</b>
                                            <span>{employee.duty}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                    </div>
                    <div className="ms-top-actions">
                        <a className="ms-tel" href="tel:+201555537241" dir="ltr">
                            01555537241
                        </a>
                        <button type="button" className="ms-icon-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="language">
                            <Icon name="globe" />
                            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
                        </button>
                        <Link to="/search" className="ms-icon-btn" aria-label={t(lang, 'searchPage')}>
                            <span aria-hidden="true">⌕</span>
                        </Link>
                        <Link to="/approvals" className="ms-icon-btn" aria-label={t(lang, 'approvals')}>
                            <Icon name="bell" />
                            {pending ? <span className="ms-badge ms-badge-top">{pending}</span> : null}
                        </Link>
                    </div>
                </header>
                <nav className="ms-mobile-nav">
                    {items.filter((item) => ['/', '/employees', '/approvals', '/library'].includes(item.to)).map((item) => (
                        <Link key={item.to} to={item.to} className="ms-mobile-item" onClick={() => setMore(false)}>
                            <Icon name={item.icon} />
                            <span>{label(lang, item.key)}</span>
                        </Link>
                    ))}
                    <button type="button" className="ms-mobile-item" aria-expanded={more} onClick={() => setMore((value) => !value)}>
                        <Icon name="grid" />
                        <span>{lang === 'ar' ? 'كل الشاشات' : 'All screens'}</span>
                    </button>
                </nav>
                {more ? (
                    <div className="ms-mobile-more">
                        {items.filter((item) => !item.soon).map((item) => (
                            <Link key={item.to} to={item.to} className="ms-mobile-more-item" onClick={() => setMore(false)}>
                                <Icon name={item.icon} />
                                <span>{label(lang, item.key)}</span>
                            </Link>
                        ))}
                        <div className="ms-mobile-version">
                            <UpdateCard lang={lang} />
                        </div>
                    </div>
                ) : null}
                <main className="ms-content">{children}</main>
                <footer className="ms-foot">
                    <span>{t(lang, 'truth')}</span>
                    <span className="ms-foot-brand">
                        {t(lang, 'owner')} · <bdi>01555537241</bdi>
                    </span>
                </footer>
            </div>
        </div>
    );
}

function Stat({ value, labelText, tone }: { value: string; labelText: string; tone: string }) {
    return (
        <div className={`ms-stat ms-tone-${tone}`}>
            <span className="ms-stat-value">{value}</span>
            <span className="ms-stat-label">{labelText}</span>
        </div>
    );
}

function taskStatusText(status: TaskRow['status'], lang: Lang): string {
    const ar: Record<TaskRow['status'], string> = { pending: 'مستني', running: 'شغال', done: 'خلص', failed: 'فشل' };
    const en: Record<TaskRow['status'], string> = { pending: 'waiting', running: 'running', done: 'done', failed: 'failed' };
    return lang === 'ar' ? ar[status] : en[status];
}

function taskTimeText(iso: string, lang: Lang): string {
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return '';
    const time = when.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
    const today = new Date();
    const sameDay = when.getFullYear() === today.getFullYear() && when.getMonth() === today.getMonth() && when.getDate() === today.getDate();
    return sameDay ? time : `${when.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: '2-digit' })} ${time}`;
}

export function Dashboard({ lang, log }: { lang: Lang; log: Record<string, { text: string; at: string }[]> }) {
    const ar = lang === 'ar';
    /* أرقام حقيقية من القاعدة بس: آخر شغل، وعدد اللي مستني موافقة. */
    const signedIn = Boolean(readSession());
    const [recent, setRecent] = useState<RecentJob[] | null>(null);
    const [waitingJobs, setWaitingJobs] = useState<number | null>(null);
    const [tick, setTick] = useState(0);
    const [hintSeen, setHintSeen] = useLocalState('ms-hint.v1', false);
    /* الورقة المفتوحة: أي شغلانة بملفها، والامتحان بنسختيه. */
    const [openJob, setOpenJob] = useState<{ title: string; files: JobFile[] } | null>(null);

    useEffect(() => {
        let alive = true;
        if (!signedIn) {
            setRecent(null);
            setWaitingJobs(null);
            return () => { alive = false; };
        }
        listRecentJobs(3).then((rows) => { if (alive) setRecent(rows); }).catch(() => { if (alive) setRecent([]); });
        countJobsWaiting().then((n) => { if (alive) setWaitingJobs(n); }).catch(() => { if (alive) setWaitingJobs(null); });
        return () => { alive = false; };
    }, [tick, signedIn]);

    /* الموظفين اللي بيستخدمهم أكتر، والباقي من شاشة الموظفين. */
    const quickIds = ['exams', 'notes', 'vocab', 'grammar'];
    const strip = quickIds
        .map((id) => employees.find((employee) => employee.id === id))
        .filter(Boolean)
        .slice(0, 4) as typeof employees;

    return (
        <div className="ms-page ms-home">
            <SignInCard lang={lang} />

            <header className="ms-home-head">
                <div className="ms-home-id">
                    <p className="ms-home-hi">{ar ? 'أهلاً يا مستر محمد' : 'Welcome, Mr Mohamed'}</p>
                    <p className="ms-home-brand">{t(lang, 'brand')} · {t(lang, 'brandSub')}</p>
                </div>
                <img className="ms-home-photo" src={ownerPhoto} alt={t(lang, 'owner')} />
            </header>

            {!hintSeen ? (
                <div className="ms-hint">
                    <p>{ar ? 'اكتب اللي عايزه في الخانة اللي تحت واضغط ابعت.' : 'Type what you want in the box below and press send.'}</p>
                    <p>{ar ? 'الشركة بتقسم الشغل على موظفينها لوحدها، والملف بيرجعلك هنا.' : 'The company splits the work on its own and the file comes back here.'}</p>
                    <button type="button" className="ms-hint-ok" onClick={() => setHintSeen(true)}>
                        {ar ? 'تمام' : 'Got it'}
                    </button>
                </div>
            ) : null}

            <section className="ms-ask">
                <HomeAsk lang={lang} onSent={() => { setHintSeen(true); setTick((n) => n + 1); }} />
            </section>

            <section className="ms-strip">
                <div className="ms-strip-row">
                    {strip.map((employee) => (
                        <Link key={employee.id} to={`/emp/${employee.id}`} className="ms-strip-person">
                            <Avatar employee={employee} waiting={waitingOn(employee)} />
                            <span>{employee.name}</span>
                        </Link>
                    ))}
                </div>
                <Link to="/employees" className="ms-strip-more">
                    {ar ? 'اختار موظف' : 'Pick an employee'}
                </Link>
            </section>

            <section className="ms-home-recent">
                <div className="ms-home-recent-head">
                    <h2>{ar ? 'آخر اللي الشركة عملته' : 'Latest from the company'}</h2>
                    <Link to="/documents" className="ms-link">{ar ? 'الكل' : 'All'}</Link>
                </div>
                {!signedIn ? (
                    <p className="ms-note ms-note-signin">
                        {ar ? 'سجّل الدخول عشان تشوف شغلك.' : 'Sign in to see your work.'}
                    </p>
                ) : recent === null ? (
                    <p className="ms-note">{ar ? 'بيحمّل…' : 'Loading…'}</p>
                ) : !recent.length ? (
                    <p className="ms-note">{ar ? 'لسه مفيش شغل. اكتب أول طلب فوق.' : 'Nothing yet. Write your first request above.'}</p>
                ) : (
                    <ul className="ms-activity">
                        {recent.map((row) => {
                            const files = jobFiles(row.content, row.template, row.request, row.id);
                            const title = jobTitleOf(row.content, row.request);
                            const who = row.employees.length > 2
                                ? `${row.employees[0]} و${row.employees.length - 1} كمان`
                                : row.employees.join('، ');
                            const meta = [who, taskTimeText(row.created_at, lang)].filter(Boolean).join(' · ');
                            const body = (
                                <>
                                    <span className="ms-activity-title">{title}</span>
                                    <span className="ms-activity-meta">{meta}</span>
                                </>
                            );
                            return (
                                <li key={row.id}>
                                    {files.length ? (
                                        <button type="button" className="ms-activity-row" onClick={() => setOpenJob({ title, files })}>
                                            <span className="ms-activity-dot" />
                                            <span className="ms-activity-text">{body}</span>
                                            <span className="ms-activity-open">{ar ? 'افتح' : 'Open'}</span>
                                        </button>
                                    ) : (
                                        <span className="ms-activity-row is-static">
                                            <span className="ms-activity-dot" />
                                            <span className="ms-activity-text">{body}</span>
                                            <span className="ms-activity-open">{ar ? 'بيتجهّز' : 'Preparing'}</span>
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {waitingJobs !== null && waitingJobs > 0 ? (
                <Link to="/approvals" className="ms-home-waiting">
                    {ar ? `${waitingJobs} مستنيين موافقتك ←` : `${waitingJobs} waiting for your approval →`}
                </Link>
            ) : null}

            {openJob ? <DocSheet title={openJob.title} files={openJob.files} onClose={() => setOpenJob(null)} /> : null}
        </div>
    );
}

/* خانة الطلب: هي كل المنتج. بتعمل شغل حقيقي على السيرفر وبتعرض حالته،
   ولما الملف يخلص بيبقى زر واحد لتنزيله. */
function HomeAsk({ lang, onSent }: { lang: Lang; onSent: () => void }) {
    const ar = lang === 'ar';
    const [text, setText] = useState('');
    const [phase, setPhase] = useState<'idle' | 'working' | 'done' | 'failed'>('idle');
    const [note, setNote] = useState('');
    const [file, setFile] = useState<{ name: string; text: string; format: string } | null>(null);
    const [jobId, setJobId] = useState('');
    const [who, setWho] = useState('');
    const [pickOpen, setPickOpen] = useState(false);
    const [sent, setSent] = useState('');
    const examples = ar
        ? ['اعمل امتحان أولى ثانوي من يونت 1 لـ 3', 'اكتب بوست عن Present Perfect', 'جهّزلي خطة مراجعة نصف المنهج']
        : ['Make a Sec 1 exam, units 1 to 3', 'Write a Present Perfect post', 'Plan a mid-term revision'];

    /* مين الموظف اللي أخد الطلب: بنقرا مهام الشغل نفسه، مش تخمين. */
    useEffect(() => {
        if (!jobId || phase !== 'working') return;
        let alive = true;
        const look = () => {
            listJobTasks(jobId)
                .then((rows) => {
                    if (!alive || !rows.length) return;
                    setWho(rows[0].employee_name);
                })
                .catch(() => undefined);
        };
        look();
        const timer = window.setInterval(look, 4000);
        return () => {
            alive = false;
            window.clearInterval(timer);
        };
    }, [jobId, phase]);

    const send = (toEmployee?: { id: string; name: string }) => {
        const request = text.trim();
        if (!request || phase === 'working') return;
        setPhase('working');
        setFile(null);
        setWho(toEmployee ? toEmployee.name : '');
        setSent(request);
        setNote(ar ? 'الطلب راح للموظف…' : 'Sent to the employee…');
        onSent();
        void submitJobLive(FUNCTIONS_URL, request, handle, undefined, 'classic', toEmployee ? { id: toEmployee.id, name: toEmployee.name } : undefined);
        function handle(patch: { status?: string; reason?: string; output?: { name: string; text: string; format: string }; remoteId?: string }) {
            if (patch.remoteId) setJobId(String(patch.remoteId));
            if (patch.status === 'done') {
                setPhase('done');
                setText('');
                setNote(ar ? 'الملف جاهز' : 'Ready');
                setFile(patch.output ? { name: patch.output.name, text: patch.output.text, format: patch.output.format } : null);
                return;
            }
            if (patch.status === 'failed') {
                setPhase('failed');
                setNote(patch.reason || (ar ? 'الطلب وقف. جرّب تاني.' : 'It stopped. Try again.'));
                return;
            }
            if (patch.status === 'queued') setNote(ar ? 'في الطابور…' : 'Queued…');
            else if (patch.status === 'running') setNote(patch.reason || (ar ? 'بيشتغل…' : 'Working…'));
        }
    };

    const save = () => {
        if (!file) return;
        const type = file.format === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
        const blob = new Blob([file.text], { type });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = file.name;
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="ms-ask-box">
            <textarea
                className="ms-ask-input"
                value={text}
                rows={3}
                maxLength={3000}
                placeholder={ar ? 'اكتب اللي عايزه… امتحان، مذكرة، بوست، خطة' : 'Write what you want: an exam, a note, a post, a plan'}
                onChange={(event) => setText(event.target.value)}
            />
            <div className="ms-ask-chips">
                {examples.map((example) => (
                    <button key={example} type="button" className="ms-chip" onClick={() => setText(example)}>
                        {example}
                    </button>
                ))}
            </div>
            <button type="button" className="ms-ask-send" onClick={() => send()} disabled={!text.trim() || phase === 'working'}>
                {phase === 'working' ? (ar ? 'شغال…' : 'Working…') : ar ? 'ابعت' : 'Send'}
            </button>
            {who ? (
                <p className="ms-ask-who">
                    {ar ? `الموظف: ${who}` : `Employee: ${who}`}
                    <button type="button" className="ms-ask-change" onClick={() => setPickOpen((open) => !open)}>
                        {ar ? 'غيّر' : 'Change'}
                    </button>
                </p>
            ) : null}
            {pickOpen ? (
                <div className="ms-ask-picker">
                    {employees.slice(0, 8).map((employee) => (
                        <button
                            key={employee.id}
                            type="button"
                            className="ms-chip"
                            onClick={() => {
                                setPickOpen(false);
                                send({ id: employee.id, name: employee.name });
                            }}
                        >
                            {employee.name}
                        </button>
                    ))}
                    <p className="ms-note">{ar ? 'هيبعت نفس الطلب للموظف اللي تختاره.' : 'Sends the same request to the employee you pick.'}</p>
                </div>
            ) : null}
            {note ? <p className={`ms-ask-note${phase === 'failed' ? ' is-bad' : ''}`}>{note}</p> : null}
            {file ? (
                <button type="button" className="ms-btn ms-btn-primary ms-ask-file" onClick={save}>
                    {ar ? `نزّل ${file.name}` : `Download ${file.name}`}
                </button>
            ) : null}
            {sent && phase !== 'idle' ? null : null}
        </div>
    );
}

function Activity({ lang, log }: { lang: Lang; log: Record<string, { text: string; at: string }[]> }) {
    const rows = Object.entries(log || {})
        .flatMap(([id, entries]) => (entries || []).map((entry) => ({ id, ...entry })))
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 5);
    if (!rows.length) return <p className="ms-note">{t(lang, 'activityEmpty')}</p>;
    return (
        <ul className="ms-activity">
            {rows.map((row) => {
                const employee = employeeById(row.id);
                return (
                    <li key={`${row.id}-${row.at}`}>
                        <span className="ms-activity-dot" />
                        <span className="ms-activity-text">
                            <b>{employee ? employee.name : row.id}</b> · {row.text}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

function AssistantBox({ lang }: { lang: Lang }) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const [text, setText] = useState('');
    const examples =
        lang === 'ar'
            ? ['اعمل امتحان أولى ثانوي من يونت 1 لـ 3', 'اكتب بوست عن Present Perfect', 'جهّزلي خطة مراجعة نصف المنهج']
            : ['Make a Sec 1 exam, units 1 to 3', 'Write a Present Perfect post', 'Plan a mid-term revision'];

    const send = () => {
        const request = text.trim();
        if (!request) return;
        void wake.wakeAgent({
            content: {
                type: 'owner.request',
                employee: { id: 'owner', name: 'المالك' },
                request,
                summary: `المالك: ${request}`,
                reply: 'whatsapp',
                sentAt: new Date().toISOString(),
            },
        });
    };

    return (
        <div className="ms-assistant">
            <div className="ms-examples">
                {examples.map((example) => (
                    <button key={example} type="button" className="ms-chip" onClick={() => setText(example)}>
                        {example}
                    </button>
                ))}
            </div>
            <div className="ms-assistant-input">
                <input
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder={t(lang, 'assistantPlaceholder')}
                    aria-label={t(lang, 'assistantPlaceholder')}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && isOwnerUser) send();
                    }}
                />
                {isOwnerUser ? (
                    <FileButton
                        variant="primary"
                        compact
                        states={{
                            idle: { label: t(lang, 'assistantSend') },
                            sending: { label: '...' },
                            sent: { label: t(lang, 'assistantSent'), variant: 'active' },
                        }}
                        state={wake.busy ? 'sending' : wake.status === 'accepted' ? 'sent' : 'idle'}
                        onClick={() => {
                            if (!wake.busy && wake.status !== 'accepted') send();
                        }}
                    />
                ) : null}
            </div>
            {wake.status === 'accepted' ? <p className="ms-note">{t(lang, 'assistantSent')}</p> : null}
        </div>
    );
}

export function EmployeesScreen({ lang }: { lang: Lang }) {
    const waiting = employees.filter((employee) => waitingOn(employee)).length;
    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{t(lang, 'teamTitle')}</h1>
                <p>{lang === 'ar' ? `${employees.length} موظفين، ${waiting} مستنيين حاجة منك` : `${employees.length} employees, ${waiting} waiting on you`}</p>
            </header>
            <div className="ms-team ms-team-full">
                {employees.map((employee) => {
                    const latest = employee.messages[employee.messages.length - 1];
                    if (!latest) {
                        return (
                            <Link key={employee.id} to={`/emp/${employee.id}`} className="ms-person ms-person-full">
                                <Avatar employee={employee} waiting={waitingOn(employee)} />
                                <span className="ms-person-body">
                                    <span className="ms-person-name">{employee.name}</span>
                                    <span className="ms-person-duty">{employee.duty}</span>
                                    <span className="ms-person-says">{employee.needs}</span>
                                </span>
                            </Link>
                        );
                    }
                    return (
                        <Link key={employee.id} to={`/emp/${employee.id}`} className="ms-person ms-person-full">
                            <Avatar employee={employee} waiting={waitingOn(employee)} />
                            <span className="ms-person-body">
                                <span className="ms-person-name">{employee.name}</span>
                                <span className="ms-person-duty">{employee.duty}</span>
                                <span className="ms-person-says">{latest.text}</span>
                            </span>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
}

export function ApprovalsScreen({ lang }: { lang: Lang }) {
    const [dismissed, setDismissed] = useLocalState('ms-rejected.v1', [] as string[]);
    const rejected = Array.isArray(dismissed) ? dismissed : [];
    const rows = pendingApprovals().filter(({ employee }) => !rejected.includes(employee.id));
    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{t(lang, 'approvalTitle')}</h1>
                <p>{rows.length ? (lang === 'ar' ? `${rows.length} مستنية موافقتك` : `${rows.length} waiting for you`) : t(lang, 'approvalEmpty')}</p>
            </header>
            {rows.map(({ employee, message }) => (
                <div className="ms-approval ms-approval-full" key={employee.id}>
                    <span className="ms-approval-who">{employee.name}</span>
                    <span className="ms-approval-what">{message.ask.need}</span>
                    <span className="ms-approval-detail">{message.ask.detail}</span>
                    <span className="ms-approval-actions">
                        <Link to={`/emp/${employee.id}`} className="ms-btn ms-btn-primary">{t(lang, 'review')}</Link>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setDismissed([...rejected, employee.id])}>
                            {t(lang, 'reject')}
                        </button>
                    </span>
                </div>
            ))}
            {rows.length === 0 ? <p className="ms-note">{t(lang, 'approvalEmpty')}</p> : null}
        </div>
    );
}

export function Soon({ lang, titleKey }: { lang: Lang; titleKey: string }) {
    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{label(lang, titleKey)}</h1>
                <p>{t(lang, 'soon')}</p>
            </header>
            <div className="ms-card">
                <p className="ms-note">{t(lang, 'soonBody')}</p>
            </div>
        </div>
    );
}

/* ——— مكاتب الموظفين (المرحلة 2) ——— */

export type LogEntry = { text: string; at: string };
export type LogMap = Record<string, LogEntry[]>;

function Voice({ messageId, text, lang }: { messageId: string; text: string; lang: Lang }) {
    const [state, setState] = useState<'idle' | 'playing' | 'none'>('idle');
    const audio = React.useRef<HTMLAudioElement | null>(null);

    const stop = () => {
        if (audio.current) {
            audio.current.pause();
            audio.current = null;
        }
        try {
            window.speechSynthesis?.cancel();
        } catch (error) {
            /* nothing playing */
        }
        setState('idle');
    };

    const speak = () => {
        try {
            const synth = window.speechSynthesis;
            if (!synth) {
                setState('none');
                return;
            }
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'ar-EG';
            utter.rate = 0.98;
            utter.onend = () => setState('idle');
            utter.onerror = () => setState('none');
            setState('playing');
            synth.speak(utter);
        } catch (error) {
            setState('none');
        }
    };

    const play = () => {
        if (state === 'playing') {
            stop();
            return;
        }
        const src = VOICE[messageId];
        if (!src) {
            speak();
            return;
        }
        try {
            const element = new Audio(src);
            audio.current = element;
            element.onended = () => setState('idle');
            element.onerror = () => {
                audio.current = null;
                speak();
            };
            const started = element.play();
            if (started && typeof started.then === 'function') {
                started.then(() => setState('playing')).catch(() => {
                    audio.current = null;
                    speak();
                });
            } else {
                setState('playing');
            }
        } catch (error) {
            speak();
        }
    };

    return (
        <span className="ms-voice">
            <button type="button" className="ms-btn ms-btn-ghost" onClick={play}>
                {state === 'playing' ? (lang === 'ar' ? 'وقف الصوت' : 'Stop') : lang === 'ar' ? 'اسمع الرسالة' : 'Play message'}
            </button>
            {state === 'none' ? <span className="ms-note">{lang === 'ar' ? 'الصوت مش متاح على الجهاز ده، والكلام مكتوب.' : 'Audio is not available on this device; the text stays.'}</span> : null}
        </span>
    );
}

function Relay({ employee, script, lang }: { employee: Employee; script: string; lang: Lang }) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const done = wake.status === 'accepted';
    if (!isOwnerUser) {
        return (
            <a className="ms-btn ms-btn-ghost" href={`https://wa.me/201276485386?text=${encodeURIComponent(script)}`} target="_blank" rel="noreferrer">
                {lang === 'ar' ? 'ابعتها على واتساب' : 'Send on WhatsApp'}
            </a>
        );
    }
    return (
        <button
            type="button"
            className="ms-btn ms-btn-ghost"
            onClick={() => {
                if (wake.busy || done) return;
                void wake.wakeAgent({
                    content: {
                        type: 'employee.message',
                        employee: { number: employee.number, id: employee.id, name: employee.name },
                        message: { id: employee.messages[0].id, script },
                        reply: 'whatsapp',
                        sentAt: new Date().toISOString(),
                    },
                });
            }}
        >
            {done ? (lang === 'ar' ? 'وصلت' : 'Sent') : wake.busy ? '...' : lang === 'ar' ? 'وصّل الرسالة' : 'Relay'}
        </button>
    );
}

export function Office({ employee, lang, log, add }: { employee: Employee; lang: Lang; log: LogMap; add: (id: string, entry: LogEntry) => void }) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const [storedQueue, setStoredQueue] = useLocalState('ms-queue.v1', {} as Record<string, JobRow[]>);
    const [queue, setQueue] = useState<Record<string, JobRow[]>>(
        storedQueue && typeof storedQueue === 'object' ? (storedQueue as Record<string, JobRow[]>) : {},
    );
    useEffect(() => {
        setStoredQueue(queue);
    }, [queue]);
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState(false);
    const entries = (log && log[employee.id]) || [];
    const waiting = waitingOn(employee);

    const send = () => {
        const request = draft.trim();
        if (!request) return;
        const blocked = privacyBlockedReason(request);
        if (blocked) {
            setQueue((prev) => {
                const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
                const row: JobRow = {
                    id: `job-${Date.now()}`,
                    title: request,
                    at: new Date().toISOString(),
                    status: 'blocked',
                    reason: blocked,
                    delivery: 'none',
                };
                return { ...prev, [employee.id]: [row, ...list].slice(0, 40) };
            });
            setSent(true);
            setDraft('');
            return;
        }
        const row: JobRow = {
            id: `job-${Date.now()}`,
            title: request,
            at: new Date().toISOString(),
            status: 'queued',
            delivery: 'none',
        };
        setQueue((prev) => {
            const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
            return { ...prev, [employee.id]: [row, ...list].slice(0, 40) };
        });
        /* مسار واحد: القاعدة + دالة التنفيذ. أي رابط سيرفر قديم محفوظ في المتصفح بيتجاهل خلاص. */
        void submitJobLive(FUNCTIONS_URL, request, (next) =>
            setQueue((prev) => {
                const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
                return { ...prev, [employee.id]: list.map((item) => (item.id === row.id ? { ...item, ...next } : item)) };
            }),
        );
        setSent(true);
        add(employee.id, { text: request, at: new Date().toISOString() });
        setDraft('');
    };

    return (
        <div className="ms-page">
            <header className="ms-office">
                <Avatar employee={employee} waiting={waiting} large />
                <span className="ms-office-text">
                    <h1>{employee.name}</h1>
                    <p>{employee.duty}</p>
                    <span className={`ms-status${waiting ? ' is-waiting' : ''}`}>
                        {waiting ? t(lang, 'statusWaiting') : t(lang, 'statusReady')}
                    </span>
                </span>
                <Link to="/employees" className="ms-btn ms-btn-ghost">
                    {t(lang, 'back')}
                </Link>
            </header>

            <div className="ms-grid ms-grid-office">
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{lang === 'ar' ? 'رسايله ليك' : 'Messages to you'}</h2>
                    </div>
                    {employee.messages.map((message) => (
                        <div className="ms-msg" key={message.id}>
                            <p className="ms-msg-text">{message.text}</p>
                            {message.ask ? (
                                <p className="ms-msg-ask">
                                    <b>{lang === 'ar' ? 'محتاج منك:' : 'Needs from you:'}</b> {message.ask.need}
                                    <span className="ms-kind">{ASK_KIND_AR[message.ask.kind]}</span>
                                </p>
                            ) : null}
                            {message.ask && message.ask.detail ? <p className="ms-note">{message.ask.detail}</p> : null}
                            <div className="ms-msg-actions">
                                <Voice messageId={message.id} text={message.text} lang={lang} />
                                <Relay employee={employee} script={message.text} lang={lang} />
                            </div>
                        </div>
                    ))}
                </section>

                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{lang === 'ar' ? 'اطلب منه' : 'Ask him'}</h2>
                    </div>
                    <div className="ms-examples">
                        {employee.examples.map((example) => (
                            <button key={example} type="button" className="ms-chip" onClick={() => setDraft(example)}>
                                {example}
                            </button>
                        ))}
                    </div>
                    <textarea
                        className="ms-textarea"
                        value={draft}
                        rows={3}
                        maxLength={3000}
                        placeholder={employee.examples[0]}
                        onChange={(event) => setDraft(event.target.value)}
                    />
                    {isOwnerUser ? (
                        <button type="button" className="ms-btn ms-btn-primary" onClick={send} disabled={!draft.trim() || wake.busy}>
                            {wake.busy ? '...' : sent && wake.status === 'accepted' ? (lang === 'ar' ? 'الطلب وصل' : 'Sent') : lang === 'ar' ? 'ابعت الطلب' : 'Send'}
                        </button>
                    ) : null}
                    <p className="ms-note">
                        {lang === 'ar' ? 'الطلب بيتسجل في طابور الموظف ده، وهو اللي بينفذه ويخزن الملف هنا.' : 'The request goes into this employee’s queue; he runs it and stores the file here.'}
                    </p>
                    {employee.id === 'vocab' || employee.id === 'exams' ? (
                        <WordBank lang={lang} onUse={(text) => setDraft(text)} />
                    ) : null}

                    <div className="ms-card-head">
                        <h2>{lang === 'ar' ? 'الطلبات اللي بعتها' : 'Requests you sent'}</h2>
                    </div>
                    {entries.length ? (
                        <ul className="ms-activity">
                            {entries.map((entry) => (
                                <li key={entry.at}>
                                    <span className="ms-activity-dot" />
                                    <span className="ms-activity-text">{entry.text}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="ms-note">{lang === 'ar' ? 'لسه مبعتش طلبات من الجهاز ده.' : 'No requests from this device yet.'}</p>
                    )}
                </section>
            </div>

            <div className="ms-grid ms-grid-office">
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{lang === 'ar' ? 'شغله إيه' : 'What he does'}</h2>
                    </div>
                    <ul className="ms-list">
                        {employee.does.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </section>
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{lang === 'ar' ? 'محتاج منك إيه' : 'What he needs'}</h2>
                    </div>
                    <p className="ms-note">{employee.needs}</p>
                    {employee.id === 'exams' ? (
                        <Link to="/library" className="ms-btn ms-btn-primary">
                            {lang === 'ar' ? 'افتح مصنع الامتحانات' : 'Open the exam factory'}
                        </Link>
                    ) : null}
                    {employee.id === 'money' ? (
                        <Link to="/finance" className="ms-btn ms-btn-primary">
                            {lang === 'ar' ? 'افتح مالية الشركة' : 'Open company finance'}
                        </Link>
                    ) : null}
                    {employee.id === 'schedule' ? (
                        <Link to="/schedule" className="ms-btn ms-btn-primary">
                            {lang === 'ar' ? 'افتح جدول الشركة' : 'Open the schedule'}
                        </Link>
                    ) : null}
                    {employee.id === 'students' ? (
                        <Link to="/finance" className="ms-btn ms-btn-ghost">
                            {lang === 'ar' ? 'شوف المستحق على الطلبة' : 'See what students owe'}
                        </Link>
                    ) : null}
                </section>
            </div>

            <Tasks employee={employee} lang={lang} queue={queue} setQueue={setQueue} />

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{lang === 'ar' ? 'آخر شغل رجع منه' : 'Last work returned'}</h2>
                    <span className="ms-card-sub">{lang === 'ar' ? 'اللي وصلك على واتساب' : 'What reached you on WhatsApp'}</span>
                </div>
                <div className="ms-empty">
                    <span className="ms-empty-icon" aria-hidden="true">▤</span>
                    <p className="ms-empty-title">
                        {lang === 'ar' ? 'لسه مفيش شغل محفوظ من الموظف ده' : 'Nothing saved from this employee yet'}
                    </p>
                    <p className="ms-empty-note">
                        {lang === 'ar'
                            ? 'الشغل بيرجع على واتساب. لما يجيلك، احفظه هنا عشان تلاقيه تاني في أي وقت.'
                            : 'Work comes back on WhatsApp. Save it here so you can find it again.'}
                    </p>
                </div>
            </section>
        </div>
    );
}


/* ——— طابور شغل الموظف ———
   الطلب بيتنفذ جوه الشركة على السيرفر، مش بيتبعت لحد يعمله بالإيد.
   لحد ما السيرفر يتوصل، الطلب بيقف في الطابور بحالة صريحة إنه متوقف،
   ومابنقولش إنه شغال. آخر خطوة (الواتساب) مابتتمش من البرنامج. */

export type JobStatus = 'blocked' | 'queued' | 'running' | 'done' | 'failed';
export type JobOutput = { name: string; format: string; text: string };
export type JobRow = {
    id: string;
    title: string;
    at: string;
    status: JobStatus;
    reason?: string;
    remoteId?: string;
    output?: JobOutput;
    teacher?: JobOutput;
    delivery: 'none' | 'ready' | 'queued' | 'sent' | 'failed';
    deliveryAt?: string;
    deliveryError?: string;
};

const JOB_LABEL: Record<JobStatus, string> = {
    blocked: 'متوقف',
    queued: 'في الطابور',
    running: 'شغال دلوقتي',
    done: 'خلص',
    failed: 'وقف',
};

const JOB_LABEL_EN: Record<JobStatus, string> = {
    blocked: 'paused',
    queued: 'queued',
    running: 'running',
    done: 'done',
    failed: 'failed',
};

/* حالة التحويل على واتساب: البرنامج بيعرض الحالة الحقيقية بس.
   «في الطابور» معناها اتسلم للخط ومستني، و«اتبعت» مابيحطهاش البرنامج أبدًا
   من نفسه — بتيجي من الخط الرسمي لما يتوصل. */
const DELIVERY_LABEL: Record<'none' | 'ready' | 'queued' | 'sent' | 'failed', { ar: string; en: string }> = {
    none: { ar: 'لسه مااتحولش', en: 'Not sent yet' },
    ready: { ar: 'جاهز للتحويل', en: 'Ready to send' },
    queued: { ar: 'في الطابور — لسه مخرجش', en: 'In the queue — not sent yet' },
    sent: { ar: 'اتبعت على واتساب', en: 'Sent on WhatsApp' },
    failed: { ar: 'التحويل وقف', en: 'Sending failed' },
};

export function serviceBase(value: unknown): string {
    return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

/* بينفّذ الطلب على السيرفر وبيسأل عن حالته لحد ما يخلص أو يفشل.
   كل تحديث بيرجع للواجهة عشان الحالة تتعرض زي ما هي. */
/* كل خطأ بيتحوّل لجملة عربي واحدة يقول فيها إيه اللي حصل وإيه اللي يعمله.
   المالك عمره ما يشوف رسالة إنجليزي من السيرفر. */
export function jobFailureText(problem: unknown): string {
    if (problem instanceof DbError) {
        if (problem.status === 401 || problem.status === 403) {
            return 'محتاج تسجّل الدخول مرة واحدة من كارت الدخول اللي في الصفحة الرئيسية، وبعدها الطلب هيمشي عادي.';
        }
        if (problem.status === 429) {
            return problem.message && /[\u0600-\u06FF]/.test(problem.message)
                ? problem.message
                : 'وصلت لحد الطلبات في اليوم على الخطة المجانية. جرّب بكرة.';
        }
        return 'القاعدة مش ردت دلوقتي. الطلب محفوظ، واضغط «جرّب تاني» بعد شوية.';
    }
    return 'مفيش نت دلوقتي. الطلب محفوظ، واضغط «جرّب تاني» لما النت يرجع.';
}

/* رسالة خطأ الشغل نفسه: لو الدالة كتبت عربي بنسيبها، ولو إنجليزي بنقولها بالعربي. */
export function friendlyJobError(error: string | null | undefined): string {
    const text = String(error || '').trim();
    if (!text) return 'التنفيذ وقف قبل ما يخلص. اضغط «جرّب تاني».';
    if (/[\u0600-\u06FF]/.test(text)) return text;
    if (/high demand|overloaded|busy|rate limit|quota|exhausted/i.test(text)) {
        return 'الموديل المجاني كان مشغول. اضغط «جرّب تاني» وهيكمّل من نفس المكان.';
    }
    if (/unauthor|jwt|token/i.test(text)) return 'الجلسة انتهت. سجّل الدخول تاني واضغط «جرّب تاني».';
    return 'التنفيذ وقف قبل ما يخلص. اضغط «جرّب تاني»؛ ولو اتكرر، بسّط الطلب شوية.';
}

export async function submitJob(
    base: string,
    token: string,
    employee: { id: string; name: string },
    title: string,
    onUpdate: (patch: Partial<JobRow>) => void,
): Promise<void> {
    if (!base) return;
    let remoteId = '';
    try {
        const response = await fetch(`${base}/api/jobs`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({
                request: title,
                employeeId: employee.id,
                employee: employee.name,
                source: 'app',
            }),
        });
        if (!response.ok) {
            onUpdate({ status: 'failed', reason: `السيرفر رفض الطلب (${response.status}).` });
            return;
        }
        const data = (await response.json()) as { jobId?: string };
        remoteId = String(data.jobId || '');
        if (!remoteId) {
            onUpdate({ status: 'failed', reason: 'السيرفر مردش برقم شغل.' });
            return;
        }
        onUpdate({ status: 'queued', remoteId });
    } catch (problem) {
        onUpdate({ status: 'failed', reason: 'مش قادر أوصل للسيرفر.' });
        return;
    }

    for (let round = 0; round < 40; round += 1) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        try {
            const response = await fetch(`${base}/api/jobs/${remoteId}`, { headers: { authorization: `Bearer ${token}` } });
            if (!response.ok) continue;
            const data = (await response.json()) as {
                job?: { status?: string };
                outputs?: { title?: string; format?: string; content?: string }[];
            };
            const status = String(data?.job?.status || '');
            if (status === 'done' || status === 'approved') {
                const list = Array.isArray(data.outputs) ? data.outputs : [];
                const last = list.length ? list[list.length - 1] : null;
                onUpdate({
                    status: 'done',
                    output: last
                        ? {
                              name: String(last.title || 'ملف'),
                              format: String(last.format || 'html'),
                              text: String(last.content || ''),
                          }
                        : undefined,
                    delivery: last ? 'ready' : 'none',
                });
                return;
            }
            if (status === 'failed' || status === 'rejected') {
                onUpdate({ status: 'failed', reason: 'التنفيذ فشل على السيرفر.' });
                return;
            }
            onUpdate({ status: 'running' });
        } catch (problem) {
            /* الشبكة قطعت لحظة، بنكمل المحاولة */
        }
    }
    onUpdate({ status: 'failed', reason: 'السيرفر ماخلصش في الوقت المتوقع.' });
}


/* المسار الحقيقي: الطلب بيتحفظ في قاعدة البيانات، ودالة التنفيذ بتشتغل خطوة
   كل نداء وبتكمّل نفسها، والواجهة بتقرأ الحالة من القاعدة لحد ما الملف يخلص.
   مفيش أي نداء موديل من المتصفح: المفتاح على السيرفر بس. */
export async function submitJobLive(
    base: string,
    title: string,
    onUpdate: (patch: Partial<JobRow>) => void,
    existingJobId?: string,
    template?: string,
    target?: { id: string; name: string },
): Promise<void> {
    let jobId = existingJobId || '';
    if (jobId) {
        onUpdate({ status: 'queued', remoteId: jobId, reason: undefined });
    } else {
        try {
            const job = await createJob(title, template, target ? target.id : '');
            jobId = job.id;
            onUpdate({ status: 'queued', remoteId: jobId });
        } catch (problem) {
            onUpdate({ status: 'failed', reason: jobFailureText(problem) });
            return;
        }
    }
    /* نداء البدء مش هو مصدر الحقيقة: الدالة ممكن تخلص والرد يضيع (شبكة أو تأخير).
       الحالة الحقيقية دايمًا من صف الشغل في القاعدة، فنداء البدء بيتسجل خطأه بس ومابيفشلش الشغل. */
    let startError = '';
    startJob(base, jobId).catch((problem) => {
        startError = problem instanceof DbError ? problem.message : 'no_response';
    });

    let signature = '';
    let still = 0;
    for (let round = 0; round < 60; round += 1) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        try {
            const job = await readJob(jobId);
            if (!job) continue;
            /* لو الشغل واقف مكانه نص دقيقة، بنخبط الدالة تاني — ساعات النداء اللي بينادي
               نفسه بيضيع، والمالك مش المفروض يستنى أو يعمل حاجة. */
            const now = `${job.status}|${job.attempts ?? 0}|${job.note ?? ''}`;
            if (now === signature) still += 1;
            else {
                signature = now;
                still = 0;
            }
            if (still >= 8) {
                still = 0;
                startJob(base, jobId).catch(() => undefined);
            }
            if (job.status === 'ready_for_approval' || job.status === 'approved') {
                const text = await finalOutput(jobId);
                const exam = text ? parseExam(text) : null;
                onUpdate({
                    status: 'done',
                    output: exam
                        ? { name: `${exam.title} - Student.html`, format: 'html', text: examHtml(exam, false) }
                        : text
                          ? { name: `شغل-${employeeLabel(jobId)}.html`, format: 'html', text: docHtml('', text) }
                          : undefined,
                    teacher: exam ? { name: `${exam.title} - Teacher.html`, format: 'html', text: examHtml(exam, true) } : undefined,
                    delivery: text ? 'ready' : 'none',
                });
                return;
            }
            if (job.status === 'failed') {
                onUpdate({ status: 'failed', reason: friendlyJobError(job.error) });
                return;
            }
            if (job.status === 'queued' && startError && round >= 10) {
                onUpdate({ status: 'failed', reason: 'السيرفر مش رد دلوقتي. الطلب محفوظ — اضغط «جرّب تاني» بعد شوية.' });
                return;
            }
            onUpdate({ status: job.status === 'queued' ? 'queued' : 'running', reason: job.note || undefined });
        } catch (problem) {
            /* الشبكة قطعت لحظة، بنكمل المحاولة */
        }
    }
    onUpdate({ status: 'failed', reason: 'الشغل ماخلصش في الوقت المتوقع. افتح مركز الموافقة وشوف آخر حالة.' });
}

function employeeLabel(jobId: string): string {
    return jobId.slice(0, 8);
}

function Tasks({
    employee,
    lang,
    queue,
    setQueue,
}: {
    employee: Employee;
    lang: Lang;
    queue: Record<string, JobRow[]>;
    setQueue: React.Dispatch<React.SetStateAction<Record<string, JobRow[]>>>;
}) {
    const ar = lang === 'ar';
    const rows = Array.isArray(queue[employee.id]) ? queue[employee.id] : [];
    const [draft, setDraft] = useState('');
    /* شكل الورق اللي الموظف هيطلع الملف بيه، والافتراضي ورقة الامتحان الكلاسيك. */
    const [paper, setPaper] = useState<TemplateId>('classic');
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();

    const patch = (id: string, next: Partial<JobRow>) => {
        setQueue((prev) => {
            const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
            return { ...prev, [employee.id]: list.map((row) => (row.id === id ? { ...row, ...next } : row)) };
        });
    };

    const assign = () => {
        const title = draft.trim();
        if (!title) return;
        const blocked = privacyBlockedReason(title);
        if (blocked) {
            setQueue((prev) => {
                const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
                const row: JobRow = {
                    id: `job-${Date.now()}`,
                    title,
                    at: new Date().toISOString(),
                    status: 'blocked',
                    reason: blocked,
                    delivery: 'none',
                };
                return { ...prev, [employee.id]: [row, ...list].slice(0, 40) };
            });
            setDraft('');
            return;
        }
        const row: JobRow = {
            id: `job-${Date.now()}`,
            title,
            at: new Date().toISOString(),
            status: 'queued',
            delivery: 'none',
        };
        setQueue((prev) => {
            const list = Array.isArray(prev[employee.id]) ? prev[employee.id] : [];
            return { ...prev, [employee.id]: [row, ...list].slice(0, 40) };
        });
        setDraft('');
        void submitJobLive(FUNCTIONS_URL, title, (next) => patch(row.id, next), undefined, paper);
    };

    /* إعادة المحاولة على نفس الطلب: بنرجّعه للطابور في القاعدة وبنسيبه يكمّل من مكانه. */
    const retry = async (row: JobRow) => {
        patch(row.id, { status: 'queued', reason: 'بنعيد المحاولة…' });
        if (row.remoteId) {
            try {
                await retryJob(row.remoteId);
            } catch (problem) {
                patch(row.id, { status: 'failed', reason: jobFailureText(problem) });
                return;
            }
            void submitJobLive(FUNCTIONS_URL, row.title, (next) => patch(row.id, next), row.remoteId);
            return;
        }
        /* طلب قديم اتسجل قبل ما السيرفر يبقى شغال: بنعمله طلب جديد بنفس الكلام. */
        void submitJobLive(FUNCTIONS_URL, row.title, (next) => patch(row.id, next));
    };

    const download = (row: JobRow, which: 'output' | 'teacher' = 'output') => {
        const file = which === 'teacher' ? row.teacher : row.output;
        if (!file) return;
        const type = file.format === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
        const blob = new Blob([file.text], { type });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = file.name;
        anchor.click();
        URL.revokeObjectURL(url);
    };

    /* التحويل على واتساب: بنسجله «في الطابور» الأول، ولو التسليم نفسه اترفض
       بنقول «التحويل وقف» مع السبب. مابنقولش «اتبعت» من عندنا أبدًا. */
    const askDelivery = async (row: JobRow) => {
        patch(row.id, { delivery: 'queued', deliveryError: undefined, deliveryAt: undefined });
        const result = await wake.wakeAgent({
            content: {
                type: 'company.deliver',
                employee: { number: employee.number, id: employee.id, name: employee.name, duty: employee.duty },
                job: row.id,
                file: row.output ? row.output.name : '',
                summary: `ملف من ${employee.name}: ${row.output ? row.output.name : ''}`,
                reply: 'whatsapp',
                sentAt: new Date().toISOString(),
            },
        });
        if (!result.ok) {
            patch(row.id, { delivery: 'failed', deliveryError: result.message || 'التحويل مااتسجلش.' });
        }
    };

    const produced = rows.filter((row) => row.status === 'done' && row.output);

    return (
        <div className="ms-grid ms-grid-office">
            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'مهامه' : 'His tasks'}</h2>
                    <span className="ms-card-sub">{ar ? 'بتتنفذ جوه الشركة' : 'Runs inside the company'}</span>
                </div>
                <div className="ms-row-actions">
                    <input
                        className="ms-search-input"
                        value={draft}
                        maxLength={3000}
                        placeholder={ar ? 'اكتب المهمة اللي عايزها' : 'Write the task you want'}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && isOwnerUser) assign();
                        }}
                    />
                    <select
                        className="ms-search-input ms-paper-pick"
                        value={paper}
                        title={ar ? 'شكل الورق' : 'Paper style'}
                        onChange={(event) => setPaper(asTemplate(event.target.value))}
                    >
                        {PAPER_TEMPLATES.map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.name}
                            </option>
                        ))}
                    </select>
                    {isOwnerUser ? (
                        <button type="button" className="ms-btn ms-btn-primary" onClick={assign} disabled={!draft.trim()}>
                            {ar ? 'كلّفه' : 'Assign'}
                        </button>
                    ) : null}
                </div>
                <p className="ms-note">
                    {ar
                        ? 'الطلب بيتحفظ في طابور الموظف ده، وهو اللي بينفذه بمهامه ومكتبتك، والملف بيتخزن هنا. لو السيرفر كان مشغول، البرنامج بيحاول تاني لوحده.'
                        : 'The request goes into this employee’s queue and he runs it with his own brief and your library. If the service is busy, the app retries on its own.'}
                </p>
                <p className="ms-note">{PRIVACY_NOTE_AR}</p>
                {rows.length ? (
                    <div className="ms-ledger">
                        {rows.map((row) => (
                            <div className="ms-ledger-row" key={row.id}>
                                <span
                                    className={`ms-ledger-kind ${row.status === 'done' ? 'is-in' : row.status === 'failed' || row.status === 'blocked' ? 'is-out' : ''}`}
                                >
                                    {ar ? JOB_LABEL[row.status] : JOB_LABEL_EN[row.status]}
                                </span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{row.title}</span>
                                    <span className="ms-ledger-meta">
                                        {row.reason ? row.reason : new Date(row.at).toLocaleString(ar ? 'ar-EG' : 'en-GB')}
                                    </span>
                                    {row.status === 'failed' ? (
                                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => retry(row)} disabled={!isOwnerUser}>
                                            {ar ? 'جرّب تاني' : 'Try again'}
                                        </button>
                                    ) : null}
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'لسه مكلفتوش بحاجة من الجهاز ده.' : 'No task assigned from this device yet.'}</p>
                )}
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الملفات اللي أنتجها' : 'Files he produced'}</h2>
                    <span className="ms-card-sub">{ar ? 'متخزنة في البرنامج' : 'stored in the app'}</span>
                </div>
                {produced.length ? (
                    <div className="ms-ledger">
                        {produced.map((row) => (
                            <div className="ms-ledger-row" key={row.id}>
                                <span className="ms-ledger-kind is-in">{row.output ? row.output.format.toUpperCase() : ''}</span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{row.output ? row.output.name : ''}</span>
                                    <span className="ms-ledger-meta">
                                        {DELIVERY_LABEL[row.delivery][ar ? 'ar' : 'en']}
                                        {row.delivery === 'failed' && row.deliveryError ? ` — ${row.deliveryError}` : ''}
                                        {row.delivery === 'sent' && row.deliveryAt ? ` — ${row.deliveryAt}` : ''}
                                    </span>
                                </span>
                                <span className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => download(row)}>
                                        {ar ? 'نزّله' : 'Download'}
                                    </button>
                                    {row.teacher ? (
                                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => download(row, 'teacher')}>
                                            {ar ? 'نسخة المدرس' : 'Teacher copy'}
                                        </button>
                                    ) : null}
                                    {row.delivery === 'none' || row.delivery === 'ready' || row.delivery === 'failed' ? (
                                        <button type="button" className="ms-btn ms-btn-primary" onClick={() => void askDelivery(row)} disabled={wake.busy}>
                                            {row.delivery === 'failed'
                                                ? ar
                                                    ? 'جرّب التحويل تاني'
                                                    : 'Try sending again'
                                                : ar
                                                  ? 'حوّله على واتساب'
                                                  : 'Send to WhatsApp'}
                                        </button>
                                    ) : null}
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="ms-empty">
                        <span className="ms-empty-icon" aria-hidden="true">▤</span>
                        <p className="ms-empty-title">{ar ? 'مفيش ملفات متخزنة بعد' : 'No stored files yet'}</p>
                        <p className="ms-empty-note">
                            {ar
                                ? 'الملف بيظهر هنا لما الموظف ينفذ المهمة على السيرفر ويخزن النتيجة. مفيش ملف وهمي بيتحط بدل الحقيقي.'
                                : 'A file appears here once the employee runs the task on the service and stores the result. No placeholder is put in its place.'}
                        </p>
                    </div>
                )}
                <p className="ms-delivery-note">
                    {ar
                        ? 'التحويل على واتساب لسه بيتجهّز: هيكون من خط الشركة (01555537241) على المسار الرسمي، مش من موبايل شخصي. لحد ما الخط يتوصل، الملف بيفضل «في الطابور» ومش بيوصله حالة «اتبعت». أول 1000 رسالة خدمة في الشهر مجانية، وبعدها كل رسالة ليها سعر.'
                        : 'Sending on WhatsApp is still being set up: it will go through the company line (01555537241) on the official route, never a personal phone. Until the line is connected a file stays “in the queue” and never shows as sent. The first 1,000 service messages each month are free; after that each message is charged.'}
                </p>
            </section>
        </div>
    );
}


/* ——— اتصال الشركة بالسيرفر: بيختبر الاتصال فعلًا، ومابيدّعيش إنه متوصل ——— */

type Health = {
    ok?: boolean;
    model?: string;
    key?: boolean;
    supabase?: boolean;
    missing?: string[];
    note?: string;
    checks?: Record<string, { ok: boolean; error?: string }>;
};

function ServiceCard({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [savedUrl, setSavedUrl] = useLocalState('ms-service.v1', FUNCTIONS_URL);
    const [savedToken, setSavedToken] = useLocalState('ms-service-token.v1', '');
    const [tokenDraft, setTokenDraft] = useState(typeof savedToken === 'string' ? savedToken : '');
    const [draft, setDraft] = useState(typeof savedUrl === 'string' ? savedUrl : '');
    const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'down'>('idle');
    const [health, setHealth] = useState<Health | null>(null);
    const [error, setError] = useState('');

    const check = async (base: string) => {
        const url = base.trim().replace(/\/+$/, '');
        if (!url) return;
        setState('checking');
        setError('');
        setHealth(null);
        try {
            const response = await fetch(`${url}/health/deep`, {
                headers: { accept: 'application/json', authorization: `Bearer ${tokenDraft.trim()}` },
            });
            const data = (await response.json()) as Health;
            setHealth(data);
            setState(data && data.ok ? 'ok' : 'down');
        } catch (problem) {
            setState('down');
            setError(ar ? 'مش قادر أوصل للسيرفر.' : 'Cannot reach the service.');
        }
    };

    return (
        <section className="ms-card">
            <div className="ms-card-head">
                <h2>{ar ? 'اتصال الشركة بالسيرفر' : 'Company service'}</h2>
                <span className={`ms-ledger-kind ${state === 'ok' ? 'is-in' : state === 'down' ? 'is-out' : ''}`}>
                    {state === 'ok'
                        ? ar
                            ? 'متوصل'
                            : 'connected'
                        : state === 'down'
                          ? ar
                              ? 'مش متوصل'
                              : 'not connected'
                          : state === 'checking'
                            ? '...'
                            : ar
                              ? 'لسه ماتجربش'
                              : 'not checked'}
                </span>
            </div>
            <p className="ms-note">
                {ar
                    ? 'لما السيرفر يشتغل، البرنامج بياخد منه الشغل الحقيقي. لحد ما يتوصل، أي زرار ذكاء اصطناعي بيقول "مش متوصل" ومابيعملش حاجة.'
                    : 'When the service is running the app takes real work from it. Until then any AI control says "not connected" and does nothing.'}
            </p>
            <div className="ms-row-actions">
                <input
                    className="ms-search-input"
                    value={draft}
                    placeholder="https://ms-academy-ai.onrender.com"
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label={ar ? 'عنوان السيرفر' : 'Service URL'}
                />
                <button
                    type="button"
                    className="ms-btn ms-btn-ghost"
                    onClick={() => {
                        setSavedUrl(draft.trim());
                        void check(draft);
                    }}
                    disabled={!draft.trim() || state === 'checking'}
                >
                    {ar ? 'اختبر الاتصال' : 'Test connection'}
                </button>
            </div>
            {health ? (
                <ul className="ms-list">
                    <li>{`الموديل: ${health.model || '—'}`}</li>
                    <li>{`مفتاح الموديل: ${health.checks?.gemini?.ok ? 'شغال' : 'مش شغال'}`}</li>
                    <li>{`قاعدة البيانات: ${health.checks?.supabase?.ok ? 'شغالة' : 'مش شغالة'}`}</li>
                    <li>{`الجداول: ${health.checks?.schema?.ok ? 'موجودة' : 'ناقصة'}`}</li>
                    {health.checks?.schema?.error ? <li>{health.checks.schema.error}</li> : null}
                    {health.checks?.gemini?.error ? <li>{health.checks.gemini.error}</li> : null}
                </ul>
            ) : null}
            {error ? <p className="ms-note ms-note-warn">{error}</p> : null}
        </section>
    );
}

export function Director({ lang, log }: { lang: Lang; log: LogMap }) {
    const waiting = employees.filter((employee) => waitingOn(employee));
    /* نفس الرقم الحقيقي اللي في الرئيسية: شغل مستني موافقة من القاعدة. */
    const [waitingJobs, setWaitingJobs] = useState<number | null>(null);
    useEffect(() => {
        let alive = true;
        countJobsWaiting().then((n) => { if (alive) setWaitingJobs(n); }).catch(() => { if (alive) setWaitingJobs(null); });
        return () => { alive = false; };
    }, []);
    const approvals = pendingApprovals();
    const sent = Object.values(log || {}).reduce((total, rows) => total + (rows ? rows.length : 0), 0);
    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{label(lang, 'director')}</h1>
                <p>
                    {lang === 'ar'
                        ? 'بيقرا حالة الشركة ويوزّع الشغل على الموظفين. مفيش شغل بيتم من غير ما تعدي عليه.'
                        : 'Reads the company state and routes the work. Nothing runs without passing through him.'}
                </p>
            </header>
            <section className="ms-stats">
                <Stat value={waitingJobs === null ? '—' : String(waitingJobs)} labelText={t(lang, 'statsWaiting')} tone="amber" />
                <Stat value={String(approvals.length)} labelText={t(lang, 'approvalTitle')} tone="violet" />
                <Stat value={String(sent)} labelText={t(lang, 'statsSent')} tone="cyan" />
                <Stat value={String(employees.length - waiting.length)} labelText={t(lang, 'statusReady')} tone="blue" />
            </section>
            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{lang === 'ar' ? 'توزيع الشغل' : 'Work distribution'}</h2>
                </div>
                <ul className="ms-list">
                    {employees.map((employee) => (
                        <li key={employee.id}>
                            <Link to={`/emp/${employee.id}`} className="ms-link">
                                {employee.number}. {employee.name}
                            </Link>
                            {' · '}
                            {waitingOn(employee) ? t(lang, 'statusWaiting') : t(lang, 'statusReady')}
                        </li>
                    ))}
                </ul>
            </section>
            <ServiceCard lang={lang} />

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{t(lang, 'assistant')}</h2>
                </div>
                <AssistantBox lang={lang} />
            </section>
        </div>
    );
}
