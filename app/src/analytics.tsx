/* التحليلات — كل رقم بيتعد في الكود من صفوف حقيقية (طلاب، حضور، شغل، مالية).
   مفيش موديل ومفيش رقم مخترع: لو مفيش بيانات بنكتب "—" وسبب غيابها. */

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocalState } from '@instinct/files';
import { DbError, Student, attendanceSince, jobStatuses, listStudents, readSession } from './db';
import { Lang } from './shell';

type Book = { currency?: string; txs?: { kind: string; status: string; amount: number; currency?: string }[] };

export function AnalyticsScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [students, setStudents] = useState<Student[] | null>(null);
    const [att, setAtt] = useState<{ status: string; session_date: string }[] | null>(null);
    const [jobs, setJobs] = useState<{ status: string }[] | null>(null);
    const [error, setError] = useState('');
    const [finance] = useLocalState('ms-finance.v1', { txs: [] } as Book);

    useEffect(() => {
        if (!signedIn) return;
        const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        Promise.all([listStudents(), attendanceSince(since), jobStatuses()])
            .then(([s, a, j]) => {
                setStudents(s);
                setAtt(a);
                setJobs(j);
            })
            .catch((problem) => setError(problem instanceof DbError ? problem.message : 'مش قادر أقرا القاعدة.'));
    }, [signedIn]);

    const active = useMemo(() => (students || []).filter((s) => s.status !== 'archived'), [students]);
    const byGrade = useMemo(() => {
        const map = new Map<string, number>();
        active.forEach((s) => map.set(s.grade || '—', (map.get(s.grade || '—') || 0) + 1));
        return Array.from(map.entries());
    }, [active]);
    const noGroup = active.filter((s) => !s.group_name).length;
    const marked = att ? att.length : 0;
    const present = att ? att.filter((a) => a.status === 'present' || a.status === 'late').length : 0;
    const rate = marked ? `${Math.round((present / marked) * 100)}%` : '—';
    const jobCount = (status: string) => (jobs || []).filter((j) => j.status === status).length;

    const txs = Array.isArray(finance?.txs) ? finance.txs : [];
    const egp = txs.filter((t) => (t.currency || 'EGP') === 'EGP');
    const collected = egp.filter((t) => t.kind === 'in' && t.status === 'paid').reduce((n, t) => n + t.amount, 0);
    const paid = egp.filter((t) => t.kind === 'out' && t.status === 'paid').reduce((n, t) => n + t.amount, 0);

    const Card = ({ label, value, note }: { label: string; value: string; note?: string }) => (
        <div className="ms-stat">
            <b>{value}</b>
            <span>{label}</span>
            {note ? <small className="ms-bank-unit">{note}</small> : null}
        </div>
    );

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'التحليلات' : 'Analytics'}</h1>
                <p>{ar ? 'أرقام معدودة من بياناتك الحقيقية بس. مفيش تقدير ولا توقع، والفاضي بيظهر "—".' : 'Counted from your real data only. No estimates or predictions; empty shows "—".'}</p>
            </header>

            {error ? <p className="ms-note ms-note-bad">{error}</p> : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الطلاب والحضور' : 'Students and attendance'}</h2>
                    <span className="ms-card-sub">{ar ? 'آخر ٣٠ يوم' : 'last 30 days'}</span>
                </div>
                {!signedIn ? (
                    <p className="ms-note">
                        {ar ? 'سجّل الدخول من ' : 'Sign in from '}
                        <Link to="/students" className="ms-link">{ar ? 'صفحة الطلاب' : 'the students page'}</Link>
                        {ar ? ' عشان تظهر أرقام الطلاب والحضور.' : ' to see student and attendance numbers.'}
                    </p>
                ) : (
                    <div className="ms-stats">
                        <Card label={ar ? 'طلاب نشطين' : 'Active students'} value={students ? String(active.length) : '—'} />
                        <Card label={ar ? 'من غير مجموعة' : 'Without a group'} value={students ? String(noGroup) : '—'} />
                        <Card label={ar ? 'نسبة الحضور' : 'Attendance rate'} value={rate} note={marked ? `${present}/${marked} ${ar ? 'علامة' : 'marks'}` : ar ? 'مفيش حضور مسجل' : 'no attendance marked'} />
                    </div>
                )}
                {byGrade.length ? (
                    <div className="ms-ledger">
                        {byGrade.map(([grade, count]) => (
                            <div className="ms-ledger-row" key={grade}>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{grade}</span>
                                    <span className="ms-ledger-meta">{count} {ar ? 'طالب' : 'students'}</span>
                                </span>
                            </div>
                        ))}
                    </div>
                ) : null}
                <p className="ms-note">{ar ? 'الحضور والدرجات بتتحسب في الكود، ومابتتبعتش لأي موديل.' : 'Attendance is computed in app code and never sent to a model.'}</p>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'شغل الموظفين' : 'Employee work'}</h2>
                </div>
                {signedIn ? (
                    <div className="ms-stats">
                        <Card label={ar ? 'مستني موافقتك' : 'Waiting for approval'} value={jobs ? String(jobCount('ready_for_approval')) : '—'} />
                        <Card label={ar ? 'معتمد' : 'Approved'} value={jobs ? String(jobCount('approved')) : '—'} />
                        <Card label={ar ? 'فشل' : 'Failed'} value={jobs ? String(jobCount('failed')) : '—'} />
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'محتاج تسجيل دخول.' : 'Needs sign-in.'}</p>
                )}
                <p className="ms-note">{ar ? 'مفيش أرقام استهلاك أو تكلفة موديل هنا لأنها مش بتتسجل عندنا.' : 'No model usage or cost figures here; we do not record them.'}</p>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'المالية (جنيه)' : 'Finance (EGP)'}</h2>
                    <span className="ms-card-sub">{ar ? 'من حركاتك المسجلة' : 'from your entries'}</span>
                </div>
                {egp.length ? (
                    <div className="ms-stats">
                        <Card label={ar ? 'محصّل فعلًا' : 'Collected'} value={collected.toLocaleString('en-US')} />
                        <Card label={ar ? 'مصروف فعلًا' : 'Paid out'} value={paid.toLocaleString('en-US')} />
                        <Card label={ar ? 'الصافي' : 'Net'} value={(collected - paid).toLocaleString('en-US')} />
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش حركات بالجنيه مسجلة، فمفيش أرقام.' : 'No EGP entries recorded, so no numbers.'}</p>
                )}
            </section>
        </div>
    );
}
