import React, { useState } from 'react';
import { Link, useFileContext, useLocalState, useWakeAgent } from '@instinct/files';
import { ASK_KIND_AR, Employee, employeeById, employees, waitingOn } from './employees';
import { Avatar } from './avatar';
import { pendingApprovals, t } from './shell';
import type { Lang } from './shell';
import { DOCS, GRADES as UNITS } from './maktabaData';
import { sortGrades } from './grades';
import { parseExam } from './examdoc';
import { DbError, ApprovalRow, decideApproval, listApprovals, readSession } from './db';
import { DocSheet, JobFile, jobFiles, jobTitleOf, whenText } from './docsheet';

/* ——— أجزاء مشتركة ——— */

function Empty({ title, note, icon = '✦' }: { title: string; note: string; icon?: string }) {
    return (
        <div className="ms-empty">
            <span className="ms-empty-icon" aria-hidden="true">
                {icon}
            </span>
            <p className="ms-empty-title">{title}</p>
            <p className="ms-empty-note">{note}</p>
        </div>
    );
}

function PageHead({ title, sub }: { title: string; sub: string }) {
    return (
        <header className="ms-page-head">
            <h1>{title}</h1>
            <p>{sub}</p>
        </header>
    );
}

function Tiles({ rows }: { rows: { value: string; label: string; tone: string }[] }) {
    return (
        <div className="ms-stats">
            {rows.map((row) => (
                <div className={`ms-stat ms-tone-${row.tone}`} key={row.label}>
                    <span className="ms-stat-value">{row.value}</span>
                    <span className="ms-stat-label">{row.label}</span>
                </div>
            ))}
        </div>
    );
}

function useRequest(kind: string, employee: Employee | null) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const [sentCount, setSentCount] = useState(0);

    const send = (request: string, meta?: Record<string, unknown>) => {
        const body = request.trim();
        if (!body || !isOwnerUser) return;
        void wake.wakeAgent({
            content: {
                type: kind,
                employee: employee
                    ? { number: employee.number, id: employee.id, name: employee.name, duty: employee.duty }
                    : { id: 'owner', name: 'المالك' },
                request: body,
                summary: `${employee ? employee.name : 'المالك'}: ${body}`,
                ...(meta ? { meta } : {}),
                reply: 'whatsapp',
                sentAt: new Date().toISOString(),
            },
        });
        setSentCount((value) => value + 1);
    };

    return { wake, send, isOwnerUser, sentCount };
}

function SendState({ wake, isOwnerUser }: { wake: ReturnType<typeof useWakeAgent>; isOwnerUser: boolean }) {
    if (!isOwnerUser) {
        return (
            <p className="ms-note">
                الإرسال بيتم من حساب مستر محمد على واتساب. افتح الصفحة من حسابه عشان الزرار يشتغل.
            </p>
        );
    }
    if (wake.status === 'accepted') {
        return <p className="ms-note ms-note-ok">الطلب وصل على واتساب، والشغل بيرجعلك هناك.</p>;
    }
    if (['forbidden', 'invalid', 'conflict', 'unavailable'].includes(wake.status)) {
        return <p className="ms-note ms-note-warn">{wake.message || 'الطلب ماراحش. جرب تاني.'}</p>;
    }
    return (
        <p className="ms-note">الطلب بيروح للمساعد على واتساب. البرنامج بيجهز ويحفظ ويعرض، والتنفيذ بيمشي عليّا.</p>
    );
}

/* ——— استوديو التعليم ——— */

export function EducationStudio({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const content = employeeById('notes') as Employee;
    const ordered = sortGrades(UNITS);
    const [lastGrade, setLastGrade] = useLocalState('ms-studio-grade.v1', 'bac2');
    const startKey =
        typeof lastGrade === 'string' && ordered.some((item) => item.key === lastGrade) ? lastGrade : 'bac2';
    const startGrade = ordered.find((item) => item.key === startKey) || ordered[0];
    const [gradeKey, setGradeKey] = useState(startGrade.key);
    const [unitNumber, setUnitNumber] = useState(startGrade.units[0]?.n ?? 1);
    const [duration, setDuration] = useState('45');
    const [level, setLevel] = useState(ar ? 'متوسط' : 'Mixed');
    const [goal, setGoal] = useState('');

    const grade = ordered.find((item) => item.key === gradeKey) || ordered[0];
    const unit = grade.units.find((item) => item.n === unitNumber) || grade.units[0];
    const totalUnits = UNITS.reduce((sum, item) => sum + item.units.length, 0);
    const gradeDocs = DOCS.filter((doc) => doc.grade === grade.grade);

    const metrics = unit
        ? [
              { value: String(unit.mcq?.length ?? 0), label: ar ? 'سؤال اختيار' : 'Multiple choice' },
              { value: String(unit.correct?.length ?? 0), label: ar ? 'صحّح الخطأ' : 'Correct the error' },
              { value: String(unit.rearr?.length ?? 0), label: ar ? 'ترتيب الكلام' : 'Rearrangement' },
              { value: String(unit.reading?.paras?.length ?? 0), label: ar ? 'قطع قراءة' : 'Reading passages' },
              { value: String(unit.vocab?.mean?.length ?? 0), label: ar ? 'سؤال مفردات' : 'Vocabulary' },
              { value: unit?.writing?.essay ? '2' : '0', label: ar ? 'نماذج كتابة' : 'Writing models' },
          ]
        : [];

    const request = useRequest('studio.lesson', content);
    const brief = ar
        ? `خطة حصة: ${grade.grade} - ${unit ? `يونت ${unit.n}: ${unit.title}` : 'يونت'} · ${duration} دقيقة · مستوى ${level}${goal.trim() ? ` · الهدف: ${goal.trim()}` : ''}`
        : `Lesson plan: ${grade.grade} - Unit ${unit?.n}: ${unit?.title} · ${duration} min · ${level}${goal.trim() ? ` · Goal: ${goal.trim()}` : ''}`;

    return (
        <div className="ms-page">
            <PageHead
                title={ar ? 'استوديو التعليم' : 'Education Studio'}
                sub={
                    ar
                        ? 'بتختار الحصة من مكتبتك، والاستوديو بيقرا اللي عندك فيها ويجهز البريف. الكتابة نفسها بتطلبها من موظف المحتوى وبتيجي على واتساب.'
                        : 'Pick the lesson from your library; the studio reads what you already have and prepares the brief. The writing itself goes to the content employee and comes back on WhatsApp.'
                }
            />

            <Tiles
                rows={[
                    { value: String(UNITS.length), label: ar ? 'صفوف في البنك' : 'Grades in the bank', tone: 'blue' },
                    { value: String(totalUnits), label: ar ? 'يونت جاهزة' : 'Units ready', tone: 'violet' },
                    { value: String(DOCS.length), label: ar ? 'ملف في مكتبتك' : 'Files in your library', tone: 'cyan' },
                ]}
            />

            <div className="ms-grid ms-grid-studio">
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'اختار الحصة' : 'Pick the lesson'}</h2>
                        <span className="ms-card-sub">
                            {ar ? 'من بيانات مكتبتك · المسار: منهج عادي (Regular)' : 'From your own library data · track: Regular English'}
                        </span>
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
                                    setUnitNumber(item.units[0]?.n ?? 1);
                                    setLastGrade(item.key);
                                }}
                            >
                                {item.grade}
                            </button>
                        ))}
                    </div>

                    <p className="ms-field-label">{ar ? 'اليونت' : 'Unit'}</p>
                    <div className="ms-chips">
                        {grade.units.map((item) => (
                            <button
                                key={item.n}
                                type="button"
                                className={`ms-chip${item.n === unitNumber ? ' is-on' : ''}`}
                                onClick={() => setUnitNumber(item.n)}
                                title={item.title}
                            >
                                {item.n}
                            </button>
                        ))}
                    </div>

                    {unit ? (
                        <div className="ms-unit-card">
                            <p className="ms-unit-kicker">
                                {grade.grade} · {ar ? 'يونت' : 'Unit'} {unit.n}
                            </p>
                            <p className="ms-unit-title">{unit.title}</p>
                            <div className="ms-metrics">
                                {metrics.map((metric) => (
                                    <div className="ms-metric" key={metric.label}>
                                        <span className="ms-metric-v">{metric.value}</span>
                                        <span className="ms-metric-l">{metric.label}</span>
                                    </div>
                                ))}
                            </div>
                            <p className="ms-note">
                                {ar
                                    ? `في مكتبتك ${gradeDocs.length} ملف لـ ${grade.grade}، والبنك فيه ${grade.units.length} يونت للصف ده.`
                                    : `${gradeDocs.length} files for ${grade.grade} in your library; the bank has ${grade.units.length} units for this grade.`}
                            </p>
                            <div className="ms-row-actions">
                                <Link to="/library" className="ms-btn ms-btn-ghost">
                                    {ar ? 'افتح بنك الأسئلة' : 'Open the question bank'}
                                </Link>
                                <Link to={`/emp/${content.id}`} className="ms-btn ms-btn-ghost">
                                    {ar ? 'مكتب موظف المحتوى' : "Content employee's office"}
                                </Link>
                            </div>
                        </div>
                    ) : null}
                </section>

                <aside className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'بريف الحصة' : 'Lesson brief'}</h2>
                    </div>

                    <p className="ms-field-label">{ar ? 'مدة الحصة' : 'Lesson length'}</p>
                    <div className="ms-chips">
                        {['45', '60', '90'].map((value) => (
                            <button
                                key={value}
                                type="button"
                                className={`ms-chip${duration === value ? ' is-on' : ''}`}
                                onClick={() => setDuration(value)}
                            >
                                {`${value} ${ar ? 'دقيقة' : 'min'}`}
                            </button>
                        ))}
                    </div>

                    <p className="ms-field-label">{ar ? 'مستوى الفصل' : 'Class level'}</p>
                    <div className="ms-chips">
                        {(ar ? ['مبتدئ', 'متوسط', 'متقدم'] : ['Basic', 'Mixed', 'Advanced']).map((value) => (
                            <button
                                key={value}
                                type="button"
                                className={`ms-chip${level === value ? ' is-on' : ''}`}
                                onClick={() => setLevel(value)}
                            >
                                {value}
                            </button>
                        ))}
                    </div>

                    <p className="ms-field-label">{ar ? 'هدفك من الحصة' : 'Your goal'}</p>
                    <textarea
                        className="ms-textarea"
                        rows={3}
                        maxLength={300}
                        value={goal}
                        placeholder={ar ? 'مثال: الطلبة يفهموا الفرق بين Present Perfect و Past Simple' : 'e.g. the class should tell Present Perfect from Past Simple'}
                        onChange={(event) => setGoal(event.target.value)}
                    />

                    <p className="ms-brief">{brief}</p>

                    {request.isOwnerUser ? (
                        <button
                            type="button"
                            className="ms-btn ms-btn-primary"
                            disabled={request.wake.busy}
                            onClick={() => request.send(brief, { gradeKey: grade.key, unit: unit?.n, duration, level })}
                        >
                            {request.wake.busy ? '...' : ar ? 'اطلب خطة الحصة' : 'Request the lesson plan'}
                        </button>
                    ) : null}
                    <SendState wake={request.wake} isOwnerUser={request.isOwnerUser} />
                </aside>
            </div>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'خطط الحصة المحفوظة' : 'Saved lesson plans'}</h2>
                    <span className="ms-card-sub">{ar ? 'بتتحفظ لما ترجعلك' : 'Saved when they come back'}</span>
                </div>
                <Empty
                    title={ar ? 'لسه مفيش خطة محفوظة على الجهاز ده' : 'No saved plan on this device yet'}
                    note={
                        ar
                            ? 'الخطط اللي بتطلبها من الاستوديو بترجع على واتساب. لما توصل، احفظها هنا عشان تفتحها تاني في أي وقت.'
                            : 'Plans you request here come back on WhatsApp. Save them here so you can reopen them any time.'
                    }
                    icon="▤"
                />
            </section>

            <p className="ms-note ms-note-wide">
                {ar
                    ? 'الاستوديو مابيكتبش خطة لوحده. هو بيقرا اليونت من مكتبتك وبيجهز البريف، وموظف المحتوى بيكتب الخطة وأنا بنفذها وأرجّعها على واتساب.'
                    : 'The studio does not write a plan by itself. It reads the unit from your library and prepares the brief; the content employee writes it, I do the work, and it comes back on WhatsApp.'}
            </p>
        </div>
    );
}


/* ——— الملفات الجاهزة من شغل الموظفين الحقيقي ——— */

function previewText(content: string): string {
    const exam = parseExam(content || '');
    if (exam) {
        return `${exam.title} · ${exam.questions.length} أسئلة · ${exam.total} درجة · ${exam.vocabulary.length} كلمة مفردات. نسخة الطالب ونسخة المدرس جاهزين للتنزيل من صفحة الموظف.`;
    }
    const text = content || '';
    return text.length > 700 ? text.slice(0, 700) + '…' : text;
}

function RealApprovals({
    ar,
    tab,
    onCount,
}: {
    ar: boolean;
    tab: 'pending' | 'approved' | 'rejected';
    onCount: (counts: { pending: number; approved: number }) => void;
}) {
    const signedIn = Boolean(readSession());
    const [rows, setRows] = useState<ApprovalRow[]>([]);
    const [done, setDone] = useState<ApprovalRow[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState('');
    const [open, setOpen] = useState<{ title: string; files: JobFile[] } | null>(null);

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        Promise.all([listApprovals('pending'), listApprovals('approved').catch(() => [] as ApprovalRow[])])
            .then(([pending, approved]) => {
                setRows(pending);
                setDone(approved);
                setState('ready');
            })
            .catch((problem) => {
                setNote(problem instanceof DbError ? problem.message : 'مش قادر أقرا القاعدة.');
                setState('error');
            });
    };

    React.useEffect(load, [signedIn]);
    React.useEffect(() => onCount({ pending: rows.length, approved: done.length }), [rows.length, done.length]);

    const decide = async (row: ApprovalRow, verdict: 'approved' | 'rejected') => {
        setBusy(row.id);
        try {
            await decideApproval(row.id, verdict, row.job_id);
            setRows((prev) => prev.filter((item) => item.id !== row.id));
            if (verdict === 'approved') setDone((prev) => [{ ...row, status: 'approved' }, ...prev]);
            setNote(
                verdict === 'approved'
                    ? 'اتسجلت موافقتك والملف بقى معتمد. الملف موجود تحت في «وافقت عليها»، وفي مركز المستندات كمان.'
                    : 'اتسجل رفضك، والموظف هيعيد الشغل.',
            );
        } catch (problem) {
            setNote(problem instanceof DbError ? problem.message : 'القرار ماتسجلش.');
        } finally {
            setBusy('');
        }
    };

    const openRow = (row: ApprovalRow) => {
        const title = jobTitleOf(row.content, row.request);
        const files = jobFiles(row.content, row.template, row.request, row.job_id);
        if (files.length) setOpen({ title, files });
    };

    if (!signedIn) {
        return (
            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'ملفات الموظفين الجاهزة' : 'Employee files ready for you'}</h2>
                </div>
                <p className="ms-note">
                    {ar
                        ? 'سجّل الدخول بحسابك عشان تشوف الملفات اللي الموظفين خلصوها فعلًا.'
                        : 'Sign in to see the files your employees actually finished.'}
                </p>
            </section>
        );
    }

    if (tab === 'approved') {
        return (
            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الملفات اللي وافقت عليها' : 'Files you approved'}</h2>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={state === 'loading'}>
                        {ar ? 'حدّث' : 'Refresh'}
                    </button>
                </div>
                {note ? <p className="ms-note">{note}</p> : null}
                {state === 'loading' ? <p className="ms-note">{ar ? 'بقرا من القاعدة…' : 'Reading from the database…'}</p> : null}
                {state === 'ready' && !done.length ? (
                    <p className="ms-note">{ar ? 'لسه مفيش ملف وافقت عليه.' : 'You have not approved a file yet.'}</p>
                ) : null}
                {done.filter((row, index, list) => list.findIndex((item) => item.job_id === row.job_id) === index).map((row) => (
                    <article className="ms-approval-card" key={row.id}>
                        <div className="ms-approval-body">
                            <div className="ms-approval-top">
                                <span className="ms-approval-who">{jobTitleOf(row.content, row.request)}</span>
                                <span className="ms-kind ms-when">{whenText(row.decided_at || row.created_at, ar)}</span>
                            </div>
                            <div className="ms-row-actions">
                                <button type="button" className="ms-btn ms-btn-primary" onClick={() => openRow(row)}>
                                    {ar ? 'افتح الملف' : 'Open the file'}
                                </button>
                            </div>
                        </div>
                    </article>
                ))}
                {open ? <DocSheet title={open.title} files={open.files} onClose={() => setOpen(null)} /> : null}
            </section>
        );
    }

    if (tab === 'rejected') return null;

    return (
        <section className="ms-card">
            <div className="ms-card-head">
                <h2>{ar ? 'ملفات الموظفين الجاهزة' : 'Employee files ready for you'}</h2>
                <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={state === 'loading'}>
                    {ar ? 'حدّث' : 'Refresh'}
                </button>
            </div>
            {note ? <p className="ms-note">{note}</p> : null}
            {state === 'loading' ? <p className="ms-note">{ar ? 'بقرا من القاعدة…' : 'Reading from the database…'}</p> : null}
            {state === 'ready' && !rows.length ? (
                <p className="ms-note">{ar ? 'مفيش ملف مستني موافقتك دلوقتي.' : 'No file is waiting for your approval right now.'}</p>
            ) : null}
            {rows.map((row) => (
                <article className="ms-approval-card" key={row.id}>
                    <div className="ms-approval-body">
                        <div className="ms-approval-top">
                            <span className="ms-approval-who">{jobTitleOf(row.content, row.request)}</span>
                            <span className="ms-kind ms-when">{whenText(row.created_at, ar)}</span>
                        </div>
                        <p className="ms-approval-detail">{previewText(row.content)}</p>
                        <div className="ms-row-actions">
                            <button type="button" className="ms-btn ms-btn-primary" disabled={busy === row.id} onClick={() => void decide(row, 'approved')}>
                                {ar ? 'وافق على الملف' : 'Approve'}
                            </button>
                            <button type="button" className="ms-btn ms-btn-ghost" disabled={busy === row.id} onClick={() => void decide(row, 'rejected')}>
                                {ar ? 'ارفض' : 'Reject'}
                            </button>
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => openRow(row)}>
                                {ar ? 'افتح الملف' : 'Open the file'}
                            </button>
                        </div>
                    </div>
                </article>
            ))}
            {open ? <DocSheet title={open.title} files={open.files} onClose={() => setOpen(null)} /> : null}
        </section>
    );
}

/* ——— مركز الموافقات ——— */

type Decisions = { approved: string[]; rejected: string[] };

export function ApprovalCenter({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
    const [realCounts, setRealCounts] = useState({ pending: 0, approved: 0 });
    const [saved, setSaved] = useLocalState('ms-decisions.v1', { approved: [], rejected: [] } as Decisions);
    const decisions: Decisions =
        saved && typeof saved === 'object' && Array.isArray((saved as Decisions).approved)
            ? (saved as Decisions)
            : { approved: [], rejected: [] };

    const rows = pendingApprovals();
    const pending = rows.filter(({ employee }) => !decisions.approved.includes(employee.id) && !decisions.rejected.includes(employee.id));
    const approved = rows.filter(({ employee }) => decisions.approved.includes(employee.id));
    const rejected = rows.filter(({ employee }) => decisions.rejected.includes(employee.id));

    const decide = (id: string, verdict: 'approved' | 'rejected') => {
        const next: Decisions = {
            approved: decisions.approved.filter((value) => value !== id),
            rejected: decisions.rejected.filter((value) => value !== id),
        };
        next[verdict] = [...next[verdict], id];
        setSaved(next);
    };

    const shown = tab === 'pending' ? pending : tab === 'approved' ? approved : rejected;

    const tabLabel = (key: typeof tab) =>
        key === 'pending' ? (ar ? 'مستنية قرارك' : 'Waiting on you') : key === 'approved' ? (ar ? 'وافقت عليها' : 'Approved') : ar ? 'رفضتها' : 'Rejected';

    return (
        <div className="ms-page">
            <PageHead
                title={ar ? 'مركز الموافقات' : 'Approval Center'}
                sub={
                    pending.length + realCounts.pending
                        ? ar
                            ? `${pending.length + realCounts.pending} طلب مستني قرارك (${realCounts.pending} ملف جاهز من الشغل الحقيقي). افتح الملف من هنا، وبعد ما توافق تلاقيه في «وافقت عليها».`
                            : `${pending.length + realCounts.pending} requests waiting for your decision (${realCounts.pending} finished files from the real work). Open a file from here; after you approve it, it moves to "Approved".`
                        : realCounts.approved
                          ? ar
                              ? `مفيش حاجة مستنية قرارك. عندك ${realCounts.approved} ملف معتمد في «وافقت عليها»، وفي مركز المستندات.`
                              : `Nothing waiting on you. You have ${realCounts.approved} approved files under "Approved", and in the document centre.`
                          : ar
                            ? 'مفيش طلب مستني قرارك دلوقتي. كل اللي جاي هنا من الموظفين نفسهم، مش من رسايل جاهزة.'
                            : 'Nothing waiting for your decision right now. Everything here comes from the employees themselves.'
                }
            />

            <div className="ms-tabs" role="tablist">
                {(['pending', 'approved', 'rejected'] as const).map((key) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        className={`ms-tab${tab === key ? ' is-on' : ''}`}
                        onClick={() => setTab(key)}
                    >
                        {tabLabel(key)}
                        <span className="ms-tab-count">
                            {key === 'pending'
                                ? pending.length + realCounts.pending
                                : key === 'approved'
                                  ? approved.length + realCounts.approved
                                  : rejected.length}
                        </span>
                    </button>
                ))}
            </div>

            <RealApprovals ar={ar} tab={tab} onCount={setRealCounts} />

            <div className="ms-grid ms-grid-approvals">
                <section className="ms-card">
                    {shown.length ? (
                        <div className="ms-approval-list">
                            {shown.map(({ employee, message }) => (
                                <article className="ms-approval-card" key={employee.id}>
                                    <Avatar employee={employee} waiting={waitingOn(employee)} />
                                    <div className="ms-approval-body">
                                        <div className="ms-approval-top">
                                            <span className="ms-approval-who">{employee.name}</span>
                                            <span className="ms-kind">{ASK_KIND_AR[message.ask.kind]}</span>
                                        </div>
                                        <p className="ms-approval-what">{message.ask.need}</p>
                                        {message.ask.detail ? <p className="ms-approval-detail">{message.ask.detail}</p> : null}
                                        <p className="ms-approval-quote">{message.text}</p>
                                        <div className="ms-row-actions">
                                            <Link to={`/emp/${employee.id}`} className="ms-btn ms-btn-primary">
                                                {ar ? 'راجع الطلب' : 'Review'}
                                            </Link>
                                            {tab === 'pending' ? (
                                                <>
                                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => decide(employee.id, 'approved')}>
                                                        {ar ? 'وافق' : 'Approve'}
                                                    </button>
                                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => decide(employee.id, 'rejected')}>
                                                        {ar ? 'ارفض' : 'Reject'}
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="ms-btn ms-btn-ghost"
                                                    onClick={() => {
                                                        const next: Decisions = {
                                                            approved: decisions.approved.filter((value) => value !== employee.id),
                                                            rejected: decisions.rejected.filter((value) => value !== employee.id),
                                                        };
                                                        setSaved(next);
                                                    }}
                                                >
                                                    {ar ? 'رجّعه للانتظار' : 'Move back to waiting'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    ) : tab === 'approved' && realCounts.approved > 0 ? null : (
                        <Empty
                            title={
                                tab === 'pending'
                                    ? ar
                                        ? 'مفيش طلبات مستنية'
                                        : 'Nothing waiting'
                                    : tab === 'approved'
                                      ? ar
                                          ? 'لسه موافقتش على حاجة'
                                          : 'Nothing approved yet'
                                      : ar
                                        ? 'لسه مرفضتش حاجة'
                                        : 'Nothing rejected yet'
                            }
                            note={
                                ar
                                    ? 'الموظفين بيبعتوا طلباتهم من مكاتبهم لما يحتاجوا منك ملف أو سعر أو موافقة، وهي بتظهر هنا على طول.'
                                    : 'Employees raise requests from their offices when they need a file, a price or an approval, and they show up here.'
                            }
                            icon="✓"
                        />
                    )}
                </section>

                <aside className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'الموافقات دي إيه' : 'How this works'}</h2>
                    </div>
                    <ul className="ms-list">
                        <li>{ar ? 'الطلب بييجي من الموظف نفسه، مش من رسالة جاهزة.' : 'The request comes from the employee himself, not a canned message.'}</li>
                        <li>{ar ? 'الموافقة بتتسجل على الجهاز ده، ومابتتبعتش لحد لوحدها.' : 'A decision is saved on this device; it is not sent anywhere by itself.'}</li>
                        <li>{ar ? 'لما توافق، ابعت للموظف من مكتبه عشان يبدأ الشغل.' : 'When you approve, tell the employee from his office so the work starts.'}</li>
                    </ul>
                    <p className="ms-note">
                        {ar
                            ? `عندك ${rows.length} طلب من أصل ${employees.length} موظف، و${employees.filter((employee) => waitingOn(employee)).length} موظف مستني حاجة منك.`
                            : `${rows.length} requests from ${employees.length} employees; ${employees.filter((employee) => waitingOn(employee)).length} employees are waiting on you.`}
                    </p>
                </aside>
            </div>
        </div>
    );
}
