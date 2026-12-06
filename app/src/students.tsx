/* إدارة الطلاب — على قاعدة البيانات الحقيقية.
   الطالب اللي بيتضاف هنا بيتخزن في Supabase، ويفضل موجود لو قفل البراوزر
   أو فتح البرنامج من موبايل تاني. مفيش بيانات وهمية: لو القاعدة مش متوصلة
   أو مفيش حساب، الشاشة بتقول كده وبتقف. */

import React, { useEffect, useState } from 'react';
import {
    AttendanceRow,
    DbError,
    Student,
    listAttendance,
    markAttendance,
    StudentInput,
    addStudent,
    archiveStudent,
    listStudents,
    readSession,
    signIn,
    signOut,
} from './db';
import { Lang } from './shell';
import { StudentDetail } from './studentdetail';

const EMPTY: StudentInput = { full_name: '', grade: '', parent_name: '', parent_phone: '', group_name: '', notes: '' };

const GRADES = ['Prim 3', 'Prim 4', 'Prim 5', 'Prim 6', 'Prep 1', 'Prep 2', 'Prep 3', 'Sec 1', 'Sec 2', 'Sec 3'];

function explain(problem: unknown, ar: boolean): string {
    if (problem instanceof DbError) {
        if (problem.code === 'PGRST205' || /could not find the table|does not exist|relation/i.test(problem.message)) {
            return ar
                ? 'جدول الطلاب مش موجود في القاعدة. شغّل ملف schema-phase1.sql من SQL Editor في Supabase.'
                : 'The students table does not exist yet. Run schema-phase1.sql in the Supabase SQL editor.';
        }
        if (problem.status === 401 || problem.status === 403) {
            return ar ? 'مش مسموح. سجّل الدخول تاني أو اتأكد من كلمة السر.' : 'Not allowed. Sign in again or check the password.';
        }
        return `${problem.status}: ${problem.message}`;
    }
    return ar ? 'مش قادر أوصل لقاعدة البيانات.' : 'Cannot reach the database.';
}

export function StudentsScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [session, setSession] = useState(() => readSession());
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rows, setRows] = useState<Student[] | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [draft, setDraft] = useState<StudentInput>(EMPTY);
    const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [att, setAtt] = useState<Record<string, AttendanceRow['status']>>({});
    const [attNote, setAttNote] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [detail, setDetail] = useState<Student | null>(null);

    const load = async () => {
        setBusy(true);
        setError('');
        try {
            setRows(await listStudents());
            await loadAttendance(attDate);
        } catch (problem) {
            setRows(null);
            setError(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        if (session) void load();
    }, [session]);

    const submit = async () => {
        if (!draft.full_name.trim()) return;
        setBusy(true);
        setError('');
        try {
            await addStudent(draft);
            setDraft(EMPTY);
            setShowForm(false);
            setRows(await listStudents());
        } catch (problem) {
            setError(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const archive = async (student: Student) => {
        setBusy(true);
        setError('');
        try {
            await archiveStudent(student.id);
            setRows(await listStudents());
        } catch (problem) {
            setError(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    if (!session) {
        return (
            <div className="ms-page">
                <header className="ms-office">
                    <span className="ms-office-text">
                        <h1>{ar ? 'إدارة الطلاب' : 'Student management'}</h1>
                        <p>{ar ? 'الدخول لحسابك عشان بياناتك تتخزن في قاعدتك.' : 'Sign in so your records are stored in your own database.'}</p>
                    </span>
                </header>
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'تسجيل الدخول' : 'Sign in'}</h2>
                    </div>
                    <p className="ms-note">
                        {ar
                            ? 'بالإيميل وكلمة السر بتوع حسابك في Supabase. البيانات محمية بسياسات القاعدة، ومحدش غيرك يقدر يقراها.'
                            : 'Your Supabase account email and password. Row level security keeps every record to your account only.'}
                    </p>
                    <div className="ms-row-actions">
                        <input
                            className="ms-search-input"
                            value={email}
                            placeholder={ar ? 'الإيميل' : 'Email'}
                            onChange={(event) => setEmail(event.target.value)}
                            autoComplete="username"
                        />
                        <input
                            className="ms-search-input"
                            type="password"
                            value={password}
                            placeholder={ar ? 'كلمة السر' : 'Password'}
                            onChange={(event) => setPassword(event.target.value)}
                            autoComplete="current-password"
                        />
                        <button
                            type="button"
                            className="ms-btn ms-btn-primary"
                            disabled={busy || !email.trim() || !password}
                            onClick={async () => {
                                setBusy(true);
                                setError('');
                                try {
                                    setSession(await signIn(email, password));
                                    setPassword('');
                                } catch (problem) {
                                    setError(explain(problem, ar));
                                } finally {
                                    setBusy(false);
                                }
                            }}
                        >
                            {ar ? 'دخول' : 'Sign in'}
                        </button>
                    </div>
                    {error ? <p className="ms-note ms-note-bad">{error}</p> : null}
                </section>
            </div>
        );
    }

    const loadAttendance = async (date: string) => {
        try {
            const list = await listAttendance(date);
            const map: Record<string, AttendanceRow['status']> = {};
            list.forEach((row) => {
                map[row.student_id] = row.status;
            });
            setAtt(map);
            setAttNote('');
        } catch (problem) {
            setAttNote(explain(problem, ar));
        }
    };

    const mark = async (studentId: string, status: AttendanceRow['status']) => {
        const before = att[studentId];
        setAtt((prev) => ({ ...prev, [studentId]: status }));
        try {
            await markAttendance(studentId, attDate, status);
        } catch (problem) {
            setAtt((prev) => ({ ...prev, [studentId]: before as AttendanceRow['status'] }));
            setAttNote(explain(problem, ar));
        }
    };

    if (detail) return <StudentDetail student={detail} ar={ar} onBack={() => setDetail(null)} />;

    const active = (rows || []).filter((row) => row.status !== 'archived');
    const archived = (rows || []).filter((row) => row.status === 'archived');

    return (
        <div className="ms-page">
            <header className="ms-office">
                <span className="ms-office-text">
                    <h1>{ar ? 'إدارة الطلاب' : 'Student management'}</h1>
                    <p>
                        {rows === null
                            ? ar
                                ? 'بيانات القاعدة'
                                : 'Database records'
                            : ar
                              ? `${active.length} طالب مسجل`
                              : `${active.length} active students`}
                    </p>
                </span>
                <span className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => setShowForm((value) => !value)}>
                        {ar ? 'طالب جديد' : 'New student'}
                    </button>
                    <button
                        type="button"
                        className="ms-btn ms-btn-ghost"
                        onClick={() => {
                            signOut();
                            setSession(null);
                            setRows(null);
                        }}
                    >
                        {ar ? 'خروج' : 'Sign out'}
                    </button>
                </span>
            </header>

            {error ? <p className="ms-note ms-note-bad">{error}</p> : null}

            {rows ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'حضور اليوم' : 'Attendance'}</h2>
                        <span className="ms-card-sub">
                            {ar
                                ? `${Object.keys(att).length} مسجل من ${active.length}`
                                : `${Object.keys(att).length} marked of ${active.length}`}
                        </span>
                    </div>
                    <p className="ms-field-label">{ar ? 'التاريخ' : 'Date'}</p>
                    <input
                        type="date"
                        className="ms-search-input"
                        value={attDate}
                        onChange={(event) => {
                            setAttDate(event.target.value);
                            void loadAttendance(event.target.value);
                        }}
                    />
                    {attNote ? <p className="ms-note ms-note-bad">{attNote}</p> : null}
                    {active.length ? (
                        <div className="ms-att-list">
                            {active.map((student) => (
                                <div className="ms-att-row" key={student.id}>
                                    <span className="ms-att-name">{student.full_name}</span>
                                    <span className="ms-chips">
                                        {(['present', 'absent', 'late', 'excused'] as const).map((status) => (
                                            <button
                                                key={status}
                                                type="button"
                                                className={`ms-chip${att[student.id] === status ? ' is-on' : ''}`}
                                                onClick={() => void mark(student.id, status)}
                                            >
                                                {status === 'present'
                                                    ? ar
                                                        ? 'حاضر'
                                                        : 'Present'
                                                    : status === 'absent'
                                                      ? ar
                                                          ? 'غايب'
                                                          : 'Absent'
                                                      : status === 'late'
                                                        ? ar
                                                            ? 'متأخر'
                                                            : 'Late'
                                                        : ar
                                                          ? 'بعذر'
                                                          : 'Excused'}
                                            </button>
                                        ))}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="ms-note">{ar ? 'ضيف طلاب الأول عشان تسجل حضورهم.' : 'Add students first to record attendance.'}</p>
                    )}
                    <p className="ms-note">
                        {ar
                            ? 'كل علامة بتتسجل في القاعدة على تاريخها، والتعديل بيحدّث نفس اليوم بدل ما يكرره.'
                            : 'Every mark is saved in the database against its date; changing it updates the same day instead of duplicating it.'}
                    </p>
                </section>
            ) : null}

            {showForm ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'بيانات الطالب' : 'Student details'}</h2>
                    </div>
                    <div className="ms-form-grid">
                        <label className="ms-field">
                            <span>{ar ? 'الاسم' : 'Name'}</span>
                            <input
                                className="ms-search-input"
                                value={draft.full_name}
                                onChange={(event) => setDraft({ ...draft, full_name: event.target.value })}
                            />
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'الصف' : 'Grade'}</span>
                            <select
                                className="ms-search-input"
                                value={draft.grade}
                                onChange={(event) => setDraft({ ...draft, grade: event.target.value })}
                            >
                                <option value="">{ar ? 'اختار' : 'Select'}</option>
                                {GRADES.map((grade) => (
                                    <option key={grade} value={grade}>
                                        {grade}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'اسم ولي الأمر' : 'Parent name'}</span>
                            <input
                                className="ms-search-input"
                                value={draft.parent_name}
                                onChange={(event) => setDraft({ ...draft, parent_name: event.target.value })}
                            />
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'تليفون ولي الأمر' : 'Parent phone'}</span>
                            <input
                                className="ms-search-input"
                                inputMode="tel"
                                value={draft.parent_phone}
                                onChange={(event) => setDraft({ ...draft, parent_phone: event.target.value })}
                            />
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'المجموعة' : 'Group'}</span>
                            <input
                                className="ms-search-input"
                                value={draft.group_name}
                                onChange={(event) => setDraft({ ...draft, group_name: event.target.value })}
                            />
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'ملاحظات' : 'Notes'}</span>
                            <input
                                className="ms-search-input"
                                value={draft.notes}
                                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                            />
                        </label>
                    </div>
                    <div className="ms-row-actions">
                        <button type="button" className="ms-btn ms-btn-primary" disabled={busy || !draft.full_name.trim()} onClick={submit}>
                            {ar ? 'احفظ في القاعدة' : 'Save to database'}
                        </button>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setShowForm(false)}>
                            {ar ? 'إلغاء' : 'Cancel'}
                        </button>
                    </div>
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الطلاب' : 'Students'}</h2>
                    <span className="ms-card-sub">{ar ? 'من القاعدة' : 'from the database'}</span>
                </div>
                {rows === null ? (
                    <p className="ms-note">{busy ? (ar ? 'بيحمّل...' : 'Loading...') : ar ? 'مفيش قراءة من القاعدة.' : 'No read from the database.'}</p>
                ) : active.length === 0 ? (
                    <div className="ms-empty">
                        <span className="ms-empty-icon" aria-hidden="true">▤</span>
                        <p className="ms-empty-title">{ar ? 'مفيش طلاب مسجلين لسه' : 'No students recorded yet'}</p>
                        <p className="ms-empty-note">
                            {ar
                                ? 'أول طالب تضيفه بيتخزن في قاعدتك، ويفضل موجود بعد ما تقفل البرنامج وتفتحه تاني.'
                                : 'The first student you add is stored in your database and stays there after you close and reopen the app.'}
                        </p>
                    </div>
                ) : (
                    <div className="ms-ledger">
                        {active.map((student) => (
                            <div className="ms-ledger-row" key={student.id}>
                                <span className="ms-ledger-kind is-in">{student.grade || '—'}</span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{student.full_name}</span>
                                    <span className="ms-ledger-meta">
                                        {[student.group_name, student.parent_name, student.parent_phone].filter(Boolean).join(' · ') ||
                                            (ar ? 'مفيش بيانات إضافية' : 'no extra details')}
                                    </span>
                                </span>
                                <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setDetail(student)}>
                                    {ar ? 'تفاصيل' : 'Details'}
                                </button>
                                <button type="button" className="ms-btn ms-btn-ghost" disabled={busy} onClick={() => archive(student)}>
                                    {ar ? 'أرشف' : 'Archive'}
                                </button>
                            </div>
                        ))}
                    </div>
                )}
                {archived.length ? (
                    <p className="ms-note">
                        {ar ? `${archived.length} طالب في الأرشيف` : `${archived.length} archived`}
                    </p>
                ) : null}
            </section>
        </div>
    );
}
