/* المجموعات/الفصول — على القاعدة الحقيقية زي الطلاب.
   كل مجموعة ليها صف ومكان وميعاد، وعدد طلابها بيتحسب من الطلاب المسجلين
   بنفس اسم المجموعة. مفيش أرقام مخترعة: لو مفيش طلاب بتظهر صفر بصراحة. */

import React, { useEffect, useState } from 'react';
import { DbError, GroupRow, Student, addGroup, deleteGroup, listGroups, listStudents, readSession, signIn } from './db';
import { Lang } from './shell';

const GRADES = ['Prim 3', 'Prim 4', 'Prim 5', 'Prim 6', 'Prep 1', 'Prep 2', 'Prep 3', 'Sec 1', 'Sec 2', 'Sec 3'];
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

const EMPTY = { name: '', grade: '', location: '', day_of_week: '', start_time: '', duration_minutes: 90 };

function explain(problem: unknown, ar: boolean): string {
    if (problem instanceof DbError) {
        if (problem.code === 'PGRST205' || /could not find the table|does not exist|relation/i.test(problem.message)) {
            return ar
                ? 'جدول المجموعات مش موجود في القاعدة. شغّل schema-phase1.sql من SQL Editor.'
                : 'The groups table does not exist. Run schema-phase1.sql in the Supabase SQL editor.';
        }
        if (problem.status === 401 || problem.status === 403) return ar ? 'مش مسموح. سجّل الدخول تاني.' : 'Not allowed. Sign in again.';
        return `${problem.status}: ${problem.message}`;
    }
    return ar ? 'مش قادر أوصل لقاعدة البيانات.' : 'Cannot reach the database.';
}

export function GroupsScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [session, setSession] = useState(() => readSession());
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rows, setRows] = useState<GroupRow[] | null>(null);
    const [students, setStudents] = useState<Student[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [draft, setDraft] = useState({ ...EMPTY });
    const [showForm, setShowForm] = useState(false);

    const load = async () => {
        setBusy(true);
        setError('');
        try {
            const [groupList, studentList] = await Promise.all([listGroups(), listStudents()]);
            setRows(groupList);
            setStudents(studentList);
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
        if (!draft.name.trim()) {
            setError(ar ? 'اكتب اسم المجموعة.' : 'Enter the group name.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await addGroup({
                name: draft.name.trim(),
                grade: draft.grade,
                location: draft.location,
                day_of_week: draft.day_of_week,
                start_time: draft.start_time,
                duration_minutes: Number(draft.duration_minutes) || 90,
            });
            setDraft({ ...EMPTY });
            setShowForm(false);
            await load();
        } catch (problem) {
            setError(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const remove = async (id: string, name: string) => {
        const ok = window.confirm(ar ? `تحذف مجموعة "${name}"؟ الطلاب مش هيتحذفوا.` : `Delete group "${name}"? Students are not deleted.`);
        if (!ok) return;
        try {
            await deleteGroup(id);
            await load();
        } catch (problem) {
            setError(explain(problem, ar));
        }
    };

    if (!session) {
        return (
            <div className="ms-page">
                <header className="ms-page-head">
                    <h1>{ar ? 'المجموعات والفصول' : 'Groups and classes'}</h1>
                    <p>{ar ? 'سجّل الدخول بحسابك عشان تشوف المجموعات المحفوظة في القاعدة.' : 'Sign in to see the groups saved in the database.'}</p>
                </header>
                <section className="ms-card">
                    <div className="ms-form-grid">
                        <label className="ms-field">
                            <span>{ar ? 'الإيميل' : 'Email'}</span>
                            <input className="ms-search-input" value={email} onChange={(event) => setEmail(event.target.value)} dir="ltr" />
                        </label>
                        <label className="ms-field">
                            <span>{ar ? 'كلمة السر' : 'Password'}</span>
                            <input
                                className="ms-search-input"
                                type="password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                dir="ltr"
                            />
                        </label>
                    </div>
                    <div className="ms-row-actions">
                        <button
                            type="button"
                            className="ms-btn ms-btn-primary"
                            disabled={busy || !email || !password}
                            onClick={async () => {
                                setBusy(true);
                                setError('');
                                try {
                                    const next = await signIn(email.trim(), password);
                                    setSession(next);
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

    const list = rows || [];
    const countFor = (name: string) => students.filter((student) => student.group_name === name && student.status !== 'archived').length;

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'المجموعات والفصول' : 'Groups and classes'}</h1>
                <p>
                    {ar
                        ? `${list.length} مجموعة محفوظة. الميعاد والمكان بيتسجلوا هنا، وعدد الطلاب بيتحسب من ملفات الطلاب نفسها.`
                        : `${list.length} saved groups. Times and places live here; student counts come from the student records themselves.`}
                </p>
            </header>

            {error ? <p className="ms-note ms-note-bad">{error}</p> : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'مجموعة جديدة' : 'New group'}</h2>
                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => setShowForm((value) => !value)}>
                        {showForm ? (ar ? 'إلغاء' : 'Cancel') : ar ? 'إضافة' : 'Add'}
                    </button>
                </div>
                {showForm ? (
                    <>
                        <div className="ms-form-grid">
                            <label className="ms-field">
                                <span>{ar ? 'الاسم' : 'Name'}</span>
                                <input className="ms-search-input" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                            </label>
                            <label className="ms-field">
                                <span>{ar ? 'الصف' : 'Grade'}</span>
                                <select className="ms-search-input" value={draft.grade} onChange={(event) => setDraft({ ...draft, grade: event.target.value })}>
                                    <option value="">{ar ? 'اختار' : 'Select'}</option>
                                    {GRADES.map((grade) => (
                                        <option key={grade} value={grade}>
                                            {grade}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="ms-field">
                                <span>{ar ? 'المكان' : 'Place'}</span>
                                <input className="ms-search-input" value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
                            </label>
                            <label className="ms-field">
                                <span>{ar ? 'اليوم' : 'Day'}</span>
                                <select
                                    className="ms-search-input"
                                    value={draft.day_of_week}
                                    onChange={(event) => setDraft({ ...draft, day_of_week: event.target.value })}
                                >
                                    <option value="">{ar ? 'اختار' : 'Select'}</option>
                                    {DAYS.map((day) => (
                                        <option key={day} value={day}>
                                            {day}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="ms-field">
                                <span>{ar ? 'الساعة' : 'Start time'}</span>
                                <input
                                    className="ms-search-input"
                                    type="time"
                                    value={draft.start_time}
                                    onChange={(event) => setDraft({ ...draft, start_time: event.target.value })}
                                />
                            </label>
                            <label className="ms-field">
                                <span>{ar ? 'المدة (دقيقة)' : 'Minutes'}</span>
                                <input
                                    className="ms-search-input"
                                    type="number"
                                    value={draft.duration_minutes}
                                    onChange={(event) => setDraft({ ...draft, duration_minutes: Number(event.target.value) })}
                                />
                            </label>
                        </div>
                        <div className="ms-row-actions">
                            <button type="button" className="ms-btn ms-btn-primary" disabled={busy} onClick={() => void submit()}>
                                {ar ? 'احفظ المجموعة' : 'Save group'}
                            </button>
                        </div>
                    </>
                ) : null}
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? `المجموعات (${list.length})` : `Groups (${list.length})`}</h2>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => void load()} disabled={busy}>
                        {ar ? 'حدّث' : 'Refresh'}
                    </button>
                </div>
                {list.length ? (
                    <div className="ms-bank-list">
                        {list.map((group) => (
                            <article className="ms-bank-item" key={group.id}>
                                <div className="ms-bank-top">
                                    <span className="ms-bank-q">{group.name}</span>
                                    <span className="ms-kind">{group.grade || (ar ? 'من غير صف' : 'no grade')}</span>
                                    <span className="ms-bank-unit">{`${countFor(group.name)} ${ar ? 'طالب' : 'students'}`}</span>
                                </div>
                                <p className="ms-bank-unit">
                                    {[group.day_of_week, group.start_time, group.duration_minutes ? `${group.duration_minutes} ${ar ? 'دقيقة' : 'min'}` : '', group.location]
                                        .filter(Boolean)
                                        .join(' · ') || (ar ? 'مفيش ميعاد مسجل' : 'no time recorded')}
                                </p>
                                <div className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => void remove(group.id, group.name)}>
                                        {ar ? 'حذف' : 'Delete'}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش مجموعات محفوظة لسه.' : 'No groups saved yet.'}</p>
                )}
                <p className="ms-note">
                    {ar
                        ? 'حذف المجموعة مابيحذفش الطلاب؛ بيفكّ الربط بس. وكل إضافة أو حذف بيتسجل في القاعدة بتوقيته.'
                        : 'Deleting a group does not delete students; it only removes the grouping. Every add and delete is timestamped in the database.'}
                </p>
            </section>
        </div>
    );
}
