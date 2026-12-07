/* الأتمتة والتذكيرات — التذكيرات بقت في القاعدة مش على الجهاز، فبتفضل موجودة
   لو فتح البرنامج من موبايل تاني أو المتصفح اتمسح. التنبيه بيظهر جوه البرنامج،
   ولو المتصفح سامح بالإشعارات بيتبعت إشعار على الجهاز والبرنامج مفتوح.
   البرنامج مابيصحّيش لوحده والبرنامج مقفول: الإشعار اللي بيوصل والبرنامج مقفول
   لازم يطلع من جسر الواتساب، والشاشة بتقول ده بصراحة بدل ما تدّعي. */

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocalState } from '@instinct/files';
import { Lang } from './shell';
import { DbError, ReminderRow, addReminder, deleteReminder, listReminders, readSession, setReminderDone } from './db';

type Book = { txs?: { kind: string; status: string; date: string; amount: number; currency?: string; student?: string }[] };

const today = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);

function dueAt(row: ReminderRow): Date {
    const time = row.due_time && /^\d{2}:\d{2}/.test(row.due_time) ? row.due_time.slice(0, 5) : '09:00';
    return new Date(`${row.due_date}T${time}:00`);
}

function explain(problem: unknown, ar: boolean): string {
    if (problem instanceof DbError) {
        if (problem.code === 'PGRST205' || /could not find the table|does not exist|relation/i.test(problem.message)) {
            return ar
                ? 'جدول التذكيرات مش موجود في القاعدة. شغّل ملف schema-grades-reminders.sql من SQL Editor في Supabase.'
                : 'The reminders table does not exist yet. Run schema-grades-reminders.sql in the Supabase SQL editor.';
        }
        if (problem.status === 401 || problem.status === 403) {
            return ar ? 'مش مسموح. سجّل الدخول من صفحة الطلاب.' : 'Not allowed. Sign in from the students page.';
        }
        return `${problem.status}: ${problem.message}`;
    }
    return ar ? 'مش قادر أوصل لقاعدة البيانات.' : 'Cannot reach the database.';
}

export function AutomationScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [saved, setSaved] = useLocalState('ms-finance.v1', { txs: [] } as Book);
    const finance: Book = saved && typeof saved === 'object' ? (saved as Book) : { txs: [] };

    const [rows, setRows] = useState<ReminderRow[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');
    const [title, setTitle] = useState('');
    const [date, setDate] = useState(today());
    const [time, setTime] = useState('');
    const [busy, setBusy] = useState(false);
    const [permission, setPermission] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
    const [tick, setTick] = useState(0);

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        setNote('');
        listReminders()
            .then((list) => {
                setRows(list);
                setState('ready');
            })
            .catch((problem) => {
                setNote(explain(problem, ar));
                setState('error');
            });
    };
    useEffect(load, [signedIn]);

    /* كل دقيقة بنعيد حساب المستحق، وبنبعت إشعار على الجهاز مرة واحدة لكل تذكير. */
    useEffect(() => {
        const id = window.setInterval(() => setTick((value) => value + 1), 60000);
        return () => window.clearInterval(id);
    }, []);

    const open = rows.filter((row) => !row.done);
    const finished = rows.filter((row) => row.done);
    const due = useMemo(
        () => open.filter((row) => dueAt(row).getTime() <= Date.now()),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [rows, tick],
    );

    const notifiedKey = 'ms-reminder-notified.v1';
    useEffect(() => {
        if (!due.length || permission !== 'granted') return;
        let sent: string[] = [];
        try {
            sent = JSON.parse(localStorage.getItem(notifiedKey) || '[]');
        } catch (problem) {
            sent = [];
        }
        const fresh = due.filter((row) => !sent.includes(row.id));
        if (!fresh.length) return;
        fresh.forEach((row) => {
            try {
                new Notification('تذكير من MS ACADEMY AI', { body: row.title, lang: 'ar' });
            } catch (problem) {
                /* الإشعار مش متاح على الجهاز ده */
            }
        });
        localStorage.setItem(notifiedKey, JSON.stringify([...sent, ...fresh.map((row) => row.id)].slice(-200)));
    }, [due, permission]);

    const askPermission = async () => {
        if (typeof Notification === 'undefined') {
            setPermission('unsupported');
            return;
        }
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result === 'granted') {
            try {
                new Notification('الإشعارات اتفعّلت', { body: 'هينبهك هنا لما ييجي ميعاد أي تذكير والبرنامج مفتوح.', lang: 'ar' });
            } catch (problem) {
                /* ignore */
            }
        }
    };

    const add = async () => {
        const text = title.trim();
        if (!text) return;
        setBusy(true);
        setNote('');
        try {
            await addReminder(text, date, time);
            setTitle('');
            setTime('');
            setRows(await listReminders());
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const toggle = async (row: ReminderRow) => {
        setBusy(true);
        try {
            await setReminderDone(row.id, !row.done);
            setRows(await listReminders());
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const remove = async (row: ReminderRow) => {
        setBusy(true);
        try {
            await deleteReminder(row.id);
            setRows(await listReminders());
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const dues = (Array.isArray(finance.txs) ? finance.txs : []).filter((tx) => tx.kind === 'in' && tx.status === 'due' && tx.date && tx.date < today());

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'الأتمتة والتذكيرات' : 'Automation and reminders'}</h1>
                <p>
                    {ar
                        ? 'تذكيراتك محفوظة في القاعدة، وبتظهر على أي جهاز تفتح منه البرنامج. مفيش حاجة بتتبعت أو بتتدفع أو بتتحصّل لوحدها.'
                        : 'Your reminders live in the database and show on any device you open the app from. Nothing is sent, paid or collected automatically.'}
                </p>
            </header>

            {due.length ? (
                <section className="ms-card ms-card-due">
                    <div className="ms-card-head">
                        <h2>{ar ? `مستحق دلوقتي (${due.length})` : `Due now (${due.length})`}</h2>
                    </div>
                    <div className="ms-bank-list">
                        {due.map((row) => (
                            <article className="ms-bank-item" key={row.id}>
                                <div className="ms-bank-top">
                                    <span className="ms-bank-q">{row.title}</span>
                                    <span className="ms-kind">{`${row.due_date}${row.due_time ? ` · ${row.due_time}` : ''}`}</span>
                                </div>
                                <div className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => toggle(row)} disabled={busy}>
                                        {ar ? 'تمّ' : 'Done'}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'تنبيهات من بياناتك' : 'Alerts from your data'}</h2>
                </div>
                {dues.length ? (
                    <div className="ms-ledger">
                        <div className="ms-ledger-row">
                            <span className="ms-ledger-main">
                                <span className="ms-ledger-amount">{ar ? `${dues.length} مستحق عدّى ميعاده` : `${dues.length} overdue dues`}</span>
                                <span className="ms-ledger-meta">
                                    {ar ? 'من حركاتك المسجلة بحالة "مستحق". اتأكد بنفسك قبل ما تعتبرها اتحصّلت.' : 'From entries you marked due. Check them yourself before treating them as collected.'}{' '}
                                    <Link to="/finance" className="ms-link">{ar ? 'افتح المالية' : 'Open finance'}</Link>
                                </span>
                            </span>
                        </div>
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش تنبيه دلوقتي. التنبيه الوحيد المتاح: مستحقات عدّى ميعادها في سجل المالية.' : 'No alert right now. The only rule so far: overdue dues in your finance log.'}</p>
                )}
            </section>

            {!signedIn ? (
                <section className="ms-card">
                    <p className="ms-note">
                        {ar ? 'سجّل الدخول من صفحة ' : 'Sign in from the '}
                        <Link to="/students" className="ms-link">{ar ? 'الطلاب' : 'students page'}</Link>
                        {ar ? ' عشان تذكيراتك تتحفظ وتفضل موجودة.' : ' so your reminders are saved and stay.'}
                    </p>
                </section>
            ) : (
                <>
                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'تذكير جديد' : 'New reminder'}</h2>
                        </div>
                        <div className="ms-form-grid">
                            <label className="ms-field">
                                <span className="ms-field-label">{ar ? 'عايز تفتكر إيه؟' : 'What to remember?'}</span>
                                <input className="ms-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ar ? 'مثال: تحصيل اشتراك أحمد' : 'e.g. collect Ahmed subscription'} />
                            </label>
                            <label className="ms-field">
                                <span className="ms-field-label">{ar ? 'اليوم' : 'Date'}</span>
                                <input className="ms-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                            </label>
                            <label className="ms-field">
                                <span className="ms-field-label">{ar ? 'الساعة (اختياري)' : 'Time (optional)'}</span>
                                <input className="ms-input" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
                            </label>
                        </div>
                        <div className="ms-row-actions">
                            <button type="button" className="ms-btn ms-btn-primary" onClick={add} disabled={busy || !title.trim()}>
                                {ar ? 'ضيف التذكير' : 'Add'}
                            </button>
                        </div>
                        {note ? <p className="ms-note ms-note-bad">{note}</p> : null}
                    </section>

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? `التذكيرات (${open.length})` : `Reminders (${open.length})`}</h2>
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={busy}>
                                {ar ? 'حدّث' : 'Refresh'}
                            </button>
                        </div>
                        {state === 'loading' ? <p className="ms-note">{ar ? 'بيحمّل…' : 'Loading…'}</p> : null}
                        {state === 'ready' && !open.length ? <p className="ms-note">{ar ? 'مفيش تذكيرات مفتوحة.' : 'No open reminders.'}</p> : null}
                        <div className="ms-bank-list">
                            {open.map((row) => {
                                const late = dueAt(row).getTime() <= Date.now();
                                return (
                                    <article className="ms-bank-item" key={row.id}>
                                        <div className="ms-bank-top">
                                            <span className="ms-bank-q">{row.title}</span>
                                            <span className="ms-kind">{`${row.due_date}${row.due_time ? ` · ${row.due_time}` : ''}${late ? (ar ? ' · عدّى ميعاده' : ' · overdue') : ''}`}</span>
                                        </div>
                                        <div className="ms-row-actions">
                                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => toggle(row)} disabled={busy}>
                                                {ar ? 'تمّ' : 'Done'}
                                            </button>
                                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => remove(row)} disabled={busy}>
                                                {ar ? 'حذف' : 'Delete'}
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                        {finished.length ? (
                            <p className="ms-note">
                                {ar ? `${finished.length} خلصت.` : `${finished.length} done.`}{' '}
                                <button type="button" className="ms-link" onClick={() => finished.forEach((row) => remove(row))}>
                                    {ar ? 'امسحها' : 'Clear'}
                                </button>
                            </p>
                        ) : null}
                    </section>

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'الإشعار على الجهاز' : 'Device notification'}</h2>
                        </div>
                        <p className="ms-note">
                            {permission === 'granted'
                                ? ar
                                    ? 'الإشعارات مفعّلة: البرنامج بينبهك على الجهاز لما ييجي ميعاد تذكير والبرنامج مفتوح.'
                                    : 'Notifications are on: the app notifies you on the device when a reminder is due while the app is open.'
                                : permission === 'denied'
                                  ? ar
                                      ? 'المتصفح رافض الإشعارات. تقدر تسمح بيها من إعدادات الموقع في المتصفح.'
                                      : 'The browser blocked notifications. Allow them from the site settings.'
                                  : permission === 'unsupported'
                                    ? ar
                                        ? 'المتصفح ده مابيدعمش الإشعارات.'
                                        : 'This browser does not support notifications.'
                                    : ar
                                      ? 'فعّل الإشعارات عشان البرنامج ينبهك والبرنامج مفتوح.'
                                      : 'Turn on notifications so the app can alert you while it is open.'}
                        </p>
                        {permission === 'default' ? (
                            <div className="ms-row-actions">
                                <button type="button" className="ms-btn ms-btn-primary" onClick={askPermission}>
                                    {ar ? 'فعّل الإشعارات' : 'Turn on notifications'}
                                </button>
                            </div>
                        ) : null}
                        <p className="ms-note">
                            {ar
                                ? 'البرنامج مقفول مابيبعتش إشعار من نفسه. اللي بيوصل والبرنامج مقفول هو رسالة واتساب من جسر الواتساب على رقمك.'
                                : 'The app cannot notify you while it is closed. What reaches you with the app closed is a WhatsApp message from the WhatsApp bridge on your number.'}
                        </p>
                    </section>
                </>
            )}
        </div>
    );
}
