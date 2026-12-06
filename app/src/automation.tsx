/* الأتمتة — تذكيراته هو، وتنبيهات بتتحسب بقواعد من بياناته الحقيقية.
   مفيش حاجة بتتنفذ لوحدها: لا رسائل ولا دفع ولا تحصيل. التذكير بيظهر لما تفتح البرنامج،
   والبرنامج مابيصحاش لوحده ولا بيبعت إشعارات وهو مقفول. */

import React, { useState } from 'react';
import { Link, useLocalState } from '@instinct/files';
import { Lang } from './shell';

type Reminder = { id: string; title: string; date: string; done: boolean };
type Book = { txs?: { kind: string; status: string; date: string; amount: number; currency?: string; student?: string }[] };

const today = () => new Date().toISOString().slice(0, 10);

export function AutomationScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [saved, setSaved] = useLocalState('ms-reminders.v1', [] as Reminder[]);
    const reminders: Reminder[] = Array.isArray(saved) ? saved : [];
    const [finance] = useLocalState('ms-finance.v1', { txs: [] } as Book);
    const [title, setTitle] = useState('');
    const [date, setDate] = useState(today());

    const add = () => {
        const text = title.trim();
        if (!text) return;
        setSaved([{ id: `r-${Date.now()}`, title: text, date, done: false }, ...reminders].slice(0, 100));
        setTitle('');
    };
    const toggle = (id: string) => setSaved(reminders.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
    const remove = (id: string) => setSaved(reminders.filter((item) => item.id !== id));

    const open = reminders.filter((item) => !item.done).sort((a, b) => (a.date < b.date ? -1 : 1));
    const finished = reminders.filter((item) => item.done);

    const dues = (Array.isArray(finance?.txs) ? finance.txs : []).filter((tx) => tx.kind === 'in' && tx.status === 'due' && tx.date && tx.date < today());

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'الأتمتة والتذكيرات' : 'Automation and reminders'}</h1>
                <p>
                    {ar
                        ? 'تذكيراتك إنت، وتنبيهات بقواعد من بياناتك. مفيش حاجة بتتبعت أو بتتدفع أو بتتحصّل لوحدها.'
                        : 'Your own reminders plus rule-based alerts from your data. Nothing is sent, paid or collected automatically.'}
                </p>
            </header>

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

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'تذكير جديد' : 'New reminder'}</h2>
                </div>
                <input className="ms-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ar ? 'عايز تفتكر إيه؟' : 'What to remember?'} />
                <input className="ms-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={add} disabled={!title.trim()}>
                        {ar ? 'ضيف التذكير' : 'Add'}
                    </button>
                </div>
            </section>

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? `التذكيرات (${open.length})` : `Reminders (${open.length})`}</h2>
                </div>
                {open.length ? (
                    <div className="ms-bank-list">
                        {open.map((item) => (
                            <article className="ms-bank-item" key={item.id}>
                                <div className="ms-bank-top">
                                    <span className="ms-bank-q">{item.title}</span>
                                    <span className="ms-kind">{item.date < today() ? (ar ? 'عدّى ميعاده' : 'overdue') : item.date}</span>
                                </div>
                                <div className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => toggle(item.id)}>{ar ? 'تمّ' : 'Done'}</button>
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => remove(item.id)}>{ar ? 'حذف' : 'Delete'}</button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="ms-note">{ar ? 'مفيش تذكيرات مفتوحة.' : 'No open reminders.'}</p>
                )}
                {finished.length ? (
                    <p className="ms-note">
                        {ar ? `${finished.length} خلصت.` : `${finished.length} done.`}{' '}
                        <button type="button" className="ms-link" onClick={() => setSaved(reminders.filter((item) => !item.done))}>{ar ? 'امسحها' : 'Clear'}</button>
                    </p>
                ) : null}
                <p className="ms-note">{ar ? 'التذكيرات محفوظة على جهازك بس، وبتظهر لما تفتح البرنامج. مفيش إشعار وهو مقفول.' : 'Reminders live on this device and show when you open the app. No notification while it is closed.'}</p>
            </section>
        </div>
    );
}
