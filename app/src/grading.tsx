/* تصحيح الأوراق — الموظف الرابع (مصمم الامتحانات) بيصحح هنا.
   بيختار ورقة من أوراقه اللي البرنامج طلعها فعلًا، بيكتب إجابة الطالب في كل سؤال،
   والبرنامج بيحسب الدرجة في الكود (مش الموديل)، بيحط علامة بالأحمر جنب كل سؤال،
   وبيطلعله الورقة مصححة بتصميمه والدرجة مكتوبة عليها، وكل الدرجات بتتحفظ في القاعدة. */

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from '@instinct/files';
import { Lang } from './shell';
import {
    DbError,
    DocRow,
    GradeMark,
    GradeRow,
    Student,
    addGrade,
    deleteGrade,
    listFinalDocs,
    listGrades,
    listStudents,
    readSession,
} from './db';
import { ExamData, gradedHtml, parseExam } from './examdoc';

const AR_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

/* المقارنة بين إجابة الطالب والإجابة الصح: من غير حساسية لحالة الحروف،
   ولا للمسافات الزيادة، ولا للنقط والفواصل، ولا للترقيم اللي قبله زي "أ)". */
export function normalise(text: string): string {
    return String(text || '')
        .replace(AR_DIACRITICS, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .toLowerCase()
        .replace(/^\s*[a-d1-4]\s*[).\-:]\s*/, '')
        .replace(/[.,!?;:'"“”«»()\[\]{}\-–—]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function save(name: string, text: string, type: string) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
}

function explain(problem: unknown, ar: boolean): string {
    if (problem instanceof DbError) {
        if (problem.code === 'PGRST205' || /could not find the table|does not exist|relation/i.test(problem.message)) {
            return ar
                ? 'جدول الدرجات مش موجود في القاعدة. شغّل ملف schema-grades-reminders.sql من SQL Editor في Supabase.'
                : 'The grades table does not exist yet. Run schema-grades-reminders.sql in the Supabase SQL editor.';
        }
        if (problem.status === 401 || problem.status === 403) {
            return ar ? 'مش مسموح. سجّل الدخول تاني.' : 'Not allowed. Sign in again.';
        }
        return `${problem.status}: ${problem.message}`;
    }
    return ar ? 'مش قادر أوصل لقاعدة البيانات.' : 'Cannot reach the database.';
}

export function GradingScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());

    const [docs, setDocs] = useState<DocRow[]>([]);
    const [grades, setGrades] = useState<GradeRow[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');

    const [examId, setExamId] = useState('');
    const [studentName, setStudentName] = useState('');
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [overrides, setOverrides] = useState<Record<number, boolean>>({});
    const [teacherNote, setTeacherNote] = useState('');
    const [saved, setSaved] = useState('');
    const [busy, setBusy] = useState(false);
    const [order, setOrder] = useState<'name' | 'score'>('name');

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        setNote('');
        Promise.all([listFinalDocs(), listGrades(), listStudents().catch(() => [] as Student[])])
            .then(([list, marks, roster]) => {
                setDocs(list);
                setGrades(marks);
                setStudents(roster);
                setState('ready');
            })
            .catch((problem) => {
                setNote(explain(problem, ar));
                setState('error');
            });
    };
    useEffect(load, [signedIn]);

    const exams = useMemo(() => {
        const rows: { id: string; exam: ExamData }[] = [];
        docs.forEach((doc) => {
            const exam = parseExam(doc.content);
            if (exam) rows.push({ id: doc.id, exam });
        });
        return rows;
    }, [docs]);

    const current = exams.find((row) => row.id === examId) || null;

    const verdicts = useMemo(() => {
        const map: Record<number, boolean> = {};
        if (!current) return map;
        current.exam.questions.forEach((item) => {
            const typed = normalise(answers[item.n] || '');
            const key = normalise(item.answer || '');
            const auto = Boolean(typed) && typed === key;
            map[item.n] = Object.prototype.hasOwnProperty.call(overrides, item.n) ? overrides[item.n] : auto;
        });
        return map;
    }, [current, answers, overrides]);

    const score = current
        ? current.exam.questions.reduce((total, item) => total + (verdicts[item.n] ? item.marks : 0), 0)
        : 0;

    const marks: GradeMark[] = current
        ? current.exam.questions.map((item) => ({
              n: item.n,
              correct: Boolean(verdicts[item.n]),
              marks: item.marks,
              answer: answers[item.n] || '',
          }))
        : [];

    const pickExam = (id: string) => {
        setExamId(id);
        setAnswers({});
        setOverrides({});
        setTeacherNote('');
        setSaved('');
    };

    const saveGrade = async () => {
        if (!current || !studentName.trim()) return;
        setBusy(true);
        setNote('');
        try {
            const student = students.find((row) => row.full_name.trim() === studentName.trim());
            await addGrade({
                student_id: student ? student.id : null,
                student_name: studentName,
                exam_title: current.exam.title,
                exam_total: current.exam.total,
                score,
                marks,
                note: teacherNote,
            });
            setSaved(ar ? 'الدرجة اتحفظت في القاعدة.' : 'Grade saved.');
            setGrades(await listGrades());
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const downloadPaper = () => {
        if (!current) return;
        save(
            `${current.exam.title} - ${studentName.trim() || 'student'} - graded.html`,
            gradedHtml(current.exam, { studentName: studentName.trim(), marks, score, note: teacherNote }),
            'text/html;charset=utf-8',
        );
    };

    const removeGrade = async (id: string) => {
        setBusy(true);
        try {
            await deleteGrade(id);
            setGrades(await listGrades());
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const sorted = useMemo(() => {
        const copy = grades.slice();
        if (order === 'score') {
            copy.sort((a, b) => b.score / Math.max(1, b.exam_total) - a.score / Math.max(1, a.exam_total));
        } else {
            copy.sort((a, b) => a.student_name.localeCompare(b.student_name, 'ar'));
        }
        return copy;
    }, [grades, order]);

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'تصحيح الأوراق' : 'Paper grading'}</h1>
                <p>
                    {ar
                        ? 'اختار ورقة طلعت من البرنامج، اكتب إجابة الطالب في كل سؤال، والدرجة بتتحسب في الكود وتتكتب على الورقة بتصميمك.'
                        : 'Pick a paper the app produced, type the student answer per question; the score is computed in code and written on the paper in your design.'}
                </p>
            </header>

            {!signedIn ? (
                <section className="ms-card">
                    <p className="ms-note">
                        {ar ? 'سجّل الدخول من صفحة ' : 'Sign in from the '}
                        <Link to="/students" className="ms-link">{ar ? 'الطلاب' : 'students page'}</Link>
                        {ar ? ' عشان تصحح وتحفظ الدرجات.' : ' to grade and save scores.'}
                    </p>
                </section>
            ) : (
                <>
                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'الورقة' : 'The paper'}</h2>
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={busy}>
                                {ar ? 'حدّث' : 'Refresh'}
                            </button>
                        </div>
                        {state === 'loading' ? <p className="ms-note">{ar ? 'بيحمّل…' : 'Loading…'}</p> : null}
                        {note ? <p className="ms-note ms-note-bad">{note}</p> : null}
                        {state === 'ready' && !exams.length ? (
                            <p className="ms-note">
                                {ar
                                    ? 'مفيش ورقة امتحان طلعت من البرنامج لسه. اعمل امتحان من مصنع الامتحانات ووافق عليه، وبعدها صححه هنا.'
                                    : 'No exam paper has come out of the app yet. Generate one in the exam factory, approve it, then grade it here.'}
                            </p>
                        ) : null}
                        {exams.length ? (
                            <div className="ms-chips">
                                {exams.map((row) => (
                                    <button
                                        type="button"
                                        key={row.id}
                                        className={`ms-chip${row.id === examId ? ' is-on' : ''}`}
                                        onClick={() => pickExam(row.id)}
                                    >
                                        {row.exam.title}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </section>

                    {current ? (
                        <section className="ms-card">
                            <div className="ms-card-head">
                                <h2>{current.exam.title}</h2>
                                <span className="ms-kind">{ar ? `${current.exam.total} درجة` : `${current.exam.total} marks`}</span>
                            </div>
                            <div className="ms-form-grid">
                                <label className="ms-field">
                                    <span className="ms-field-label">{ar ? 'اسم الطالب' : 'Student name'}</span>
                                    <input
                                        className="ms-input"
                                        list="ms-grading-students"
                                        value={studentName}
                                        onChange={(event) => setStudentName(event.target.value)}
                                        placeholder={ar ? 'اكتب اسم الطالب' : 'Student name'}
                                    />
                                    <datalist id="ms-grading-students">
                                        {students.map((student) => (
                                            <option key={student.id} value={student.full_name} />
                                        ))}
                                    </datalist>
                                </label>
                            </div>

                            <div className="ms-bank-list">
                                {current.exam.questions.map((item) => {
                                    const ok = Boolean(verdicts[item.n]);
                                    return (
                                        <article className={`ms-bank-item ms-grade-q${ok ? ' is-ok' : ' is-bad'}`} key={item.n}>
                                            <div className="ms-bank-top">
                                                <span className="ms-bank-q">
                                                    <b className="ms-grade-sign">{ok ? '✓' : '✗'}</b>
                                                    {` ${item.n}. ${item.q}`}
                                                </span>
                                                <span className="ms-kind" dir="ltr">{`${ok ? item.marks : 0}/${item.marks}`}</span>
                                            </div>
                                            {item.options && item.options.length ? (
                                                <p className="ms-bank-unit">{item.options.map((option, index) => `${'abcd'[index] || index + 1}) ${option}`).join('   ')}</p>
                                            ) : null}
                                            <div className="ms-row-actions">
                                                <input
                                                    className="ms-input"
                                                    value={answers[item.n] || ''}
                                                    onChange={(event) => {
                                                        setAnswers({ ...answers, [item.n]: event.target.value });
                                                        const next = { ...overrides };
                                                        delete next[item.n];
                                                        setOverrides(next);
                                                    }}
                                                    placeholder={ar ? 'إجابة الطالب' : 'Student answer'}
                                                />
                                                <button
                                                    type="button"
                                                    className={`ms-btn ${ok ? 'ms-btn-primary' : 'ms-btn-ghost'}`}
                                                    onClick={() => setOverrides({ ...overrides, [item.n]: true })}
                                                >
                                                    {ar ? 'صح' : 'Right'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`ms-btn ${!ok ? 'ms-btn-primary' : 'ms-btn-ghost'}`}
                                                    onClick={() => setOverrides({ ...overrides, [item.n]: false })}
                                                >
                                                    {ar ? 'غلط' : 'Wrong'}
                                                </button>
                                            </div>
                                            <p className="ms-bank-unit">{ar ? 'الإجابة الصح: ' : 'Answer: '}{item.answer}</p>
                                        </article>
                                    );
                                })}
                            </div>

                            <div className="ms-form-grid">
                                <label className="ms-field">
                                    <span className="ms-field-label">{ar ? 'ملاحظة على الورقة (اختياري)' : 'Note on the paper (optional)'}</span>
                                    <input
                                        className="ms-input"
                                        value={teacherNote}
                                        onChange={(event) => setTeacherNote(event.target.value)}
                                        placeholder={ar ? 'ملاحظة للمدرس تتكتب على الورقة' : 'A note written on the paper'}
                                    />
                                </label>
                            </div>

                            <div className="ms-score-bar">
                                <span className="ms-score-value" dir="ltr">{`${score} / ${current.exam.total}`}</span>
                                <span className="ms-score-label">{ar ? 'الدرجة' : 'Score'}</span>
                            </div>

                            <div className="ms-row-actions">
                                <button type="button" className="ms-btn ms-btn-primary" onClick={saveGrade} disabled={busy || !studentName.trim()}>
                                    {ar ? 'احفظ الدرجة' : 'Save grade'}
                                </button>
                                <button type="button" className="ms-btn ms-btn-ghost" onClick={downloadPaper} disabled={!studentName.trim()}>
                                    {ar ? 'نزّل الورقة المصححة' : 'Download graded paper'}
                                </button>
                            </div>
                            {saved ? <p className="ms-note ms-note-ok">{saved}</p> : null}
                            <p className="ms-note">
                                {ar
                                    ? 'الورقة المصححة بتطلع بتصميم امتحاناتك: علامة بالأحمر جنب كل سؤال، والدرجة مكتوبة فوق وعلى الورقة. اطبعها من المتصفح (Ctrl+P) عشان تبقى PDF.'
                                    : 'The graded paper uses your exam design: a red mark beside every question and the score written at the top. Print it from the browser (Ctrl+P) for a PDF.'}
                            </p>
                        </section>
                    ) : null}

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? `الدرجات (${grades.length})` : `Grades (${grades.length})`}</h2>
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setOrder(order === 'name' ? 'score' : 'name')}>
                                {order === 'name' ? (ar ? 'ترتيب بالدرجات' : 'Sort by score') : (ar ? 'ترتيب بالاسم' : 'Sort by name')}
                            </button>
                        </div>
                        {!grades.length ? <p className="ms-note">{ar ? 'مفيش درجات محفوظة لسه.' : 'No grades saved yet.'}</p> : null}
                        <div className="ms-bank-list">
                            {sorted.map((row) => (
                                <article className="ms-bank-item" key={row.id}>
                                    <div className="ms-bank-top">
                                        <span className="ms-bank-q">{row.student_name}</span>
                                        <span className="ms-kind" dir="ltr">{`${row.score} / ${row.exam_total}`}</span>
                                    </div>
                                    <p className="ms-bank-unit">
                                        {row.exam_title} · {new Date(row.graded_at).toLocaleString('ar-EG')}
                                        {row.note ? ` · ${row.note}` : ''}
                                    </p>
                                    <div className="ms-row-actions">
                                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => removeGrade(row.id)} disabled={busy}>
                                            {ar ? 'حذف' : 'Delete'}
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}
