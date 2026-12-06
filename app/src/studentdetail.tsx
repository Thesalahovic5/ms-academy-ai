/* صفحة الطالب: بياناته، سجل حضوره، ورسومه. الأرقام كلها بتتعد في الكود من صفوف هو دخلها.
   مفيش رسم بيتعمل لوحده، والتحصيل مايتسجلش غير بتأكيد صريح منه. */

import React, { useEffect, useState } from 'react';
import { AttendanceRow, DbError, FeeRow, Student, addFee, attendanceFor, confirmFee, deleteFee, listFees } from './db';

const STATUS_AR: Record<string, string> = { present: 'حاضر', absent: 'غايب', late: 'متأخر', excused: 'بعذر' };

export function StudentDetail({ student, ar, onBack }: { student: Student; ar: boolean; onBack: () => void }) {
    const [att, setAtt] = useState<AttendanceRow[] | null>(null);
    const [fees, setFees] = useState<FeeRow[] | null>(null);
    const [error, setError] = useState('');
    const [amount, setAmount] = useState('');
    const [due, setDue] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = async () => {
        try {
            const [a, f] = await Promise.all([attendanceFor(student.id), listFees(student.id).catch((problem) => {
                if (problem instanceof DbError && (problem.code === 'PGRST205' || /student_fees/.test(problem.message))) {
                    setError(ar ? 'جدول الرسوم مش موجود. شغّل schema-fees.sql من SQL Editor.' : 'The fees table does not exist. Run schema-fees.sql.');
                    return [] as FeeRow[];
                }
                throw problem;
            })]);
            setAtt(a);
            setFees(f);
        } catch (problem) {
            setError(problem instanceof DbError ? problem.message : ar ? 'مش قادر أقرا القاعدة.' : 'Cannot read the database.');
        }
    };
    useEffect(() => {
        void load();
    }, [student.id]);

    const total = att ? att.length : 0;
    const came = att ? att.filter((row) => row.status === 'present' || row.status === 'late').length : 0;
    const rate = total ? `${Math.round((came / total) * 100)}%` : '—';
    const sum = (rows: FeeRow[], status: string) => rows.filter((fee) => fee.status === status).reduce((n, fee) => n + Number(fee.amount), 0);

    const act = async (work: () => Promise<void>) => {
        setBusy(true);
        setError('');
        try {
            await work();
            await load();
        } catch (problem) {
            setError(problem instanceof DbError ? problem.message : ar ? 'العملية ماتمتش.' : 'The action failed.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{student.full_name}</h1>
                <p>{[student.grade, student.group_name, student.parent_name].filter(Boolean).join(' · ') || (ar ? 'مفيش بيانات إضافية' : 'no extra details')}</p>
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={onBack}>{ar ? 'رجوع للطلاب' : 'Back'}</button>
                </div>
            </header>
            {error ? <p className="ms-note ms-note-bad">{error}</p> : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الحضور' : 'Attendance'}</h2>
                    <span className="ms-card-sub">{att ? (total ? `${came}/${total} · ${rate}` : '—') : ''}</span>
                </div>
                {att && !att.length ? <p className="ms-note">{ar ? 'مفيش حضور مسجل للطالب ده.' : 'No attendance recorded for this student.'}</p> : null}
                <div className="ms-ledger">
                    {(att || []).slice(0, 40).map((row) => (
                        <div className="ms-ledger-row" key={row.id}>
                            <span className="ms-ledger-kind">{STATUS_AR[row.status] || row.status}</span>
                            <span className="ms-ledger-main"><span className="ms-ledger-meta">{row.session_date}</span></span>
                        </div>
                    ))}
                </div>
                <p className="ms-note">{ar ? 'النسبة بتتحسب في الكود من علامات الحضور، ومش من موديل.' : 'The rate is computed in code from the marks, not by a model.'}</p>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الرسوم' : 'Fees'}</h2>
                    <span className="ms-card-sub">
                        {fees && fees.length
                            ? `${ar ? 'محصّل' : 'collected'} ${sum(fees, 'paid')} · ${ar ? 'مستحق' : 'due'} ${sum(fees, 'due')} EGP`
                            : '—'}
                    </span>
                </div>
                <input className="ms-input" type="number" min="0" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={ar ? 'المبلغ بالجنيه' : 'Amount (EGP)'} />
                <input className="ms-input" type="date" value={due} onChange={(event) => setDue(event.target.value)} />
                <input className="ms-input" value={note} onChange={(event) => setNote(event.target.value)} placeholder={ar ? 'ملاحظة (اختياري)' : 'Note (optional)'} />
                <div className="ms-row-actions">
                    <button
                        type="button"
                        className="ms-btn ms-btn-primary"
                        disabled={busy || !(Number(amount) > 0)}
                        onClick={() =>
                            void act(async () => {
                                await addFee(student.id, Number(amount), due, note);
                                setAmount('');
                                setNote('');
                            })
                        }
                    >
                        {ar ? 'سجّل رسم مستحق' : 'Record a due fee'}
                    </button>
                </div>
                {fees && !fees.length ? <p className="ms-note">{ar ? 'مفيش رسوم مسجلة. الرقم بيظهر بس لما تسجله إنت.' : 'No fees recorded. A number appears only when you enter it.'}</p> : null}
                <div className="ms-bank-list">
                    {(fees || []).map((fee) => (
                        <article className="ms-bank-item" key={fee.id}>
                            <div className="ms-bank-top">
                                <span className="ms-bank-q">{`${Number(fee.amount)} ${fee.currency}`}</span>
                                <span className="ms-kind">{fee.status === 'paid' ? (ar ? 'محصّل بتأكيدك' : 'collected, confirmed') : ar ? 'مستحق' : 'due'}</span>
                            </div>
                            <p className="ms-bank-unit">{[fee.due_date, fee.note].filter(Boolean).join(' · ') || '—'}</p>
                            <div className="ms-row-actions">
                                {fee.status === 'due' ? (
                                    <button
                                        type="button"
                                        className="ms-btn ms-btn-ghost"
                                        disabled={busy}
                                        onClick={() => {
                                            if (window.confirm(ar ? 'تأكد إن المبلغ وصلك فعلًا قبل ما تسجله محصّل. أكمل؟' : 'Confirm the money actually reached you. Continue?')) void act(() => confirmFee(fee.id));
                                        }}
                                    >
                                        {ar ? 'أكّد إنه اتحصّل' : 'Confirm collected'}
                                    </button>
                                ) : null}
                                <button
                                    type="button"
                                    className="ms-btn ms-btn-ghost"
                                    disabled={busy}
                                    onClick={() => {
                                        if (window.confirm(ar ? 'تحذف الرسم ده؟ الحذف بيتسجل في السجل.' : 'Delete this fee? The deletion is logged.')) void act(() => deleteFee(fee.id));
                                    }}
                                >
                                    {ar ? 'حذف' : 'Delete'}
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
                <p className="ms-note">{ar ? 'مفيش دفع ولا تحصيل بيتم من البرنامج. هو بيسجّل اللي إنت بتقوله بس، وكل تغيير بيتسجل في سجل التعديلات.' : 'Nothing is paid or collected by the app. It records what you tell it, and every change is logged.'}</p>
            </section>
        </div>
    );
}
