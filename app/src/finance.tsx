import React, { useMemo, useState } from 'react';
import { useLocalState, useWakeAgent } from '@instinct/files';
import type { Lang } from './shell';

/* ——— مالية الشركة: كل رقم هنا جاي من حركة هو دخلها بنفسه ——— */

export type TxKind = 'in' | 'out';

export type Tx = {
    id: string;
    date: string;
    kind: TxKind;
    amount: number;
    currency: string;
    student: string;
    course: string;
    category: string;
    status: 'paid' | 'due';
    note: string;
    at: string;
};

export type TxLog = {
    at: string;
    action: 'add' | 'edit' | 'delete';
    id: string;
    before: string;
    after: string;
};

type Book = { currency: string; txs: Tx[]; log: TxLog[] };

const CURRENCIES = ['EGP', 'USD', 'SAR', 'AED', 'EUR'];
const IN_CATS = ['حصص', 'اشتراك طالب', 'مراجعة', 'كتب ومذكرات', 'أخرى'];
const OUT_CATS = ['مرتبات', 'مكافآت', 'طباعة', 'إعلانات', 'إنترنت وأدوات', 'مواصلات', 'أخرى'];

const EMPTY: Book = { currency: 'EGP', txs: [], log: [] };

function money(value: number, currency: string) {
    const rounded = Math.round(value * 100) / 100;
    return `${rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;
}

function today() {
    const now = new Date();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');
    const day = `${now.getDate()}`.padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
}

function when(iso: string) {
    const date = new Date(iso);
    return `${date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })} · ${date.toLocaleTimeString('ar-EG', {
        hour: 'numeric',
        minute: '2-digit',
    })}`;
}

export function FinanceScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [saved, setSaved] = useLocalState('ms-finance.v1', EMPTY as Book);
    const book: Book = saved && typeof saved === 'object' && Array.isArray((saved as Book).txs) ? (saved as Book) : EMPTY;
    const currency = book.currency || 'EGP';

    const [open, setOpen] = useState<'in' | 'out' | null>(null);
    const [editing, setEditing] = useState<Tx | null>(null);
    const [showLog, setShowLog] = useState(false);
    const [explain, setExplain] = useState<string | null>(null);

    const [form, setForm] = useState({
        date: today(),
        amount: '',
        student: '',
        course: '',
        category: IN_CATS[0],
        status: 'paid' as 'paid' | 'due',
        note: '',
    });

    const wake = useWakeAgent();

    const rows = useMemo(() => book.txs.filter((tx) => (tx.currency || 'EGP') === currency), [book.txs, currency]);

    const sum = (pick: (tx: Tx) => boolean) => rows.filter(pick).reduce((total, tx) => total + tx.amount, 0);
    const revenue = sum((tx) => tx.kind === 'in');
    const expenses = sum((tx) => tx.kind === 'out');
    const net = revenue - expenses;
    const collected = sum((tx) => tx.kind === 'in' && tx.status === 'paid');
    const due = sum((tx) => tx.kind === 'in' && tx.status === 'due');
    const cash = collected - sum((tx) => tx.kind === 'out' && tx.status === 'paid');

    const students = Array.from(new Set(rows.map((tx) => tx.student).filter(Boolean)));
    const courses = Array.from(new Set(rows.map((tx) => tx.course).filter(Boolean)));

    const write = (next: Book) => setSaved(next);

    const addLog = (book0: Book, entry: TxLog): TxLog[] => [entry, ...(book0.log || [])].slice(0, 200);

    const startAdd = (kind: 'in' | 'out') => {
        setEditing(null);
        setOpen(kind);
        setForm({
            date: today(),
            amount: '',
            student: '',
            course: '',
            category: kind === 'in' ? IN_CATS[0] : OUT_CATS[0],
            status: 'paid',
            note: '',
        });
    };

    const startEdit = (tx: Tx) => {
        setEditing(tx);
        setOpen(tx.kind);
        setForm({
            date: tx.date,
            amount: String(tx.amount),
            student: tx.student,
            course: tx.course,
            category: tx.category,
            status: tx.status,
            note: tx.note,
        });
    };

    const save = () => {
        const amount = Number(form.amount.replace(/,/g, ''));
        if (!Number.isFinite(amount) || amount <= 0) return;
        const base: Tx = {
            id: editing ? editing.id : `tx-${Date.now()}`,
            date: form.date || today(),
            kind: (open || 'in') as TxKind,
            amount,
            currency,
            student: form.student.trim(),
            course: form.course.trim(),
            category: form.category,
            status: form.status,
            note: form.note.trim(),
            at: new Date().toISOString(),
        };
        if (editing) {
            const next = { ...book, txs: book.txs.map((tx) => (tx.id === base.id ? base : tx)) };
            write({
                ...next,
                log: addLog(book, {
                    at: new Date().toISOString(),
                    action: 'edit',
                    id: base.id,
                    before: `${editing.kind === 'in' ? 'إيراد' : 'مصروف'} ${money(editing.amount, editing.currency)} · ${editing.category} · ${editing.status === 'paid' ? 'محصّل' : 'مستحق'}`,
                    after: `${base.kind === 'in' ? 'إيراد' : 'مصروف'} ${money(base.amount, base.currency)} · ${base.category} · ${base.status === 'paid' ? 'محصّل' : 'مستحق'}`,
                }),
            });
        } else {
            write({
                ...book,
                txs: [base, ...book.txs],
                log: addLog(book, {
                    at: new Date().toISOString(),
                    action: 'add',
                    id: base.id,
                    before: '',
                    after: `${base.kind === 'in' ? 'إيراد' : 'مصروف'} ${money(base.amount, base.currency)} · ${base.category}`,
                }),
            });
        }
        setOpen(null);
        setEditing(null);
    };

    const remove = (tx: Tx) => {
        write({
            ...book,
            txs: book.txs.filter((item) => item.id !== tx.id),
            log: addLog(book, {
                at: new Date().toISOString(),
                action: 'delete',
                id: tx.id,
                before: `${tx.kind === 'in' ? 'إيراد' : 'مصروف'} ${money(tx.amount, tx.currency)} · ${tx.category}`,
                after: '',
            }),
        });
        if (editing && editing.id === tx.id) {
            setEditing(null);
            setOpen(null);
        }
    };

    // قاعدة: البيانات الناقصة مش بتتحول لصفر. لو مفيش حركات، الرقم بيبان شرطة مش صفر.
    const show = (value: number) => (rows.length ? money(value, currency) : '—');
    const tiles = [
        { key: 'rev', value: show(revenue), label: ar ? 'إجمالي الإيرادات' : 'Total revenue', tone: 'cyan' },
        { key: 'exp', value: show(expenses), label: ar ? 'إجمالي المصروفات' : 'Total expenses', tone: 'amber' },
        { key: 'net', value: show(net), label: ar ? 'صافي الربح' : 'Net profit', tone: 'blue' },
        { key: 'col', value: show(collected), label: ar ? 'محصّل فعلاً' : 'Collected', tone: 'violet' },
        { key: 'due', value: show(due), label: ar ? 'مستحق ولم يُحصّل' : 'Due, not collected', tone: 'amber' },
        { key: 'cash', value: show(cash), label: ar ? 'التدفق النقدي' : 'Cash flow', tone: 'cyan' },
    ];

    const explainText: Record<string, string> = {
        rev: ar
            ? `مجموع ${rows.filter((tx) => tx.kind === 'in').length} حركة إيراد سجّلتها، كلها بالجنيه ${currency}.`
            : `Sum of the ${rows.filter((tx) => tx.kind === 'in').length} income entries you recorded.`,
        exp: ar
            ? `مجموع ${rows.filter((tx) => tx.kind === 'out').length} حركة مصروف.`
            : `Sum of the ${rows.filter((tx) => tx.kind === 'out').length} expense entries.`,
        net: ar ? `الإيرادات ${money(revenue, currency)} ناقص المصروفات ${money(expenses, currency)}.` : `Revenue minus expenses.`,
        col: ar ? 'الإيرادات اللي حالتها محصّل بس.' : 'Income entries marked collected only.',
        due: ar ? 'الإيرادات اللي حالتها مستحق، لسه ماوصلتش.' : 'Income entries marked due.',
        cash: ar
            ? `المحصّل ${money(collected, currency)} ناقص المصروفات المدفوعة ${money(sum((tx) => tx.kind === 'out' && tx.status === 'paid'), currency)}.`
            : 'Collected income minus paid expenses.',
    };

    const requestReport = () => {
        const body = ar
            ? `تقرير مالي: ${rows.length} حركة، إيرادات ${money(revenue, currency)}، مصروفات ${money(expenses, currency)}، صافي ${money(net, currency)}، مستحق ${money(due, currency)}. عايزه PDF وExcel.`
            : `Finance report: ${rows.length} entries, revenue ${money(revenue, currency)}, expenses ${money(expenses, currency)}, net ${money(net, currency)}, due ${money(due, currency)}. PDF and Excel.`;
        void wake.wakeAgent({
            content: {
                type: 'finance.report',
                employee: { id: 'finance', name: ar ? 'المدير المالي' : 'CFO' },
                request: body,
                summary: body,
                rows: rows.slice(0, 200),
                currency,
                reply: 'whatsapp',
                sentAt: new Date().toISOString(),
            },
        });
    };

    const field = (label: string, node: React.ReactNode) => (
        <label className="ms-field">
            <span className="ms-field-label">{label}</span>
            {node}
        </label>
    );

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'مالية الشركة' : 'Company finance'}</h1>
                <p>
                    {ar
                        ? 'كل رقم في الشاشة دي جاي من حركة إنت سجلتها. مفيش رقم متخيل، ومفيش دفعة بتتسجل لوحدها.'
                        : 'Every figure here comes from an entry you recorded. Nothing invented, and no payment recorded by itself.'}
                </p>
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => startAdd('in')}>
                        {ar ? 'سجّل إيراد' : 'Record income'}
                    </button>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => startAdd('out')}>
                        {ar ? 'سجّل مصروف' : 'Record expense'}
                    </button>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => setShowLog((value) => !value)}>
                        {ar ? `سجل التعديلات (${(book.log || []).length})` : `Edit log (${(book.log || []).length})`}
                    </button>
                    <span className="ms-currency">
                        {ar ? 'العملة' : 'Currency'}
                        <select
                            value={currency}
                            onChange={(event) => write({ ...book, currency: event.target.value })}
                            aria-label={ar ? 'العملة' : 'Currency'}
                        >
                            {CURRENCIES.map((code) => (
                                <option key={code} value={code}>
                                    {code}
                                </option>
                            ))}
                        </select>
                    </span>
                </div>
            </header>

            <div className="ms-stats">
                {tiles.map((tile) => (
                    <button
                        key={tile.key}
                        type="button"
                        className={`ms-stat ms-tone-${tile.tone} ms-stat-btn`}
                        onClick={() => setExplain(explain === tile.key ? null : tile.key)}
                    >
                        <span className="ms-stat-value">{tile.value}</span>
                        <span className="ms-stat-label">{tile.label}</span>
                    </button>
                ))}
            </div>
            {explain ? <p className="ms-derive">{explainText[explain]}</p> : null}

            {open ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>
                            {editing
                                ? ar
                                    ? 'تعديل حركة'
                                    : 'Edit entry'
                                : open === 'in'
                                  ? ar
                                      ? 'إيراد جديد'
                                      : 'New income'
                                  : ar
                                    ? 'مصروف جديد'
                                    : 'New expense'}
                        </h2>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => { setOpen(null); setEditing(null); }}>
                            {ar ? 'إلغاء' : 'Cancel'}
                        </button>
                    </div>
                    <div className="ms-form-grid">
                        {field(
                            ar ? 'التاريخ' : 'Date',
                            <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />,
                        )}
                        {field(
                            `${ar ? 'المبلغ' : 'Amount'} (${currency})`,
                            <input
                                inputMode="decimal"
                                value={form.amount}
                                placeholder="0"
                                onChange={(event) => setForm({ ...form, amount: event.target.value })}
                            />,
                        )}
                        {field(
                            ar ? 'النوع' : 'Category',
                            <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                                {(open === 'in' ? IN_CATS : OUT_CATS).map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>,
                        )}
                        {field(
                            ar ? 'الحالة' : 'Status',
                            <select
                                value={form.status}
                                onChange={(event) => setForm({ ...form, status: event.target.value as 'paid' | 'due' })}
                            >
                                <option value="paid">{ar ? 'محصّل / مدفوع' : 'Collected / paid'}</option>
                                <option value="due">{ar ? 'مستحق' : 'Due'}</option>
                            </select>,
                        )}
                        {field(
                            ar ? 'الطالب (اختياري)' : 'Student (optional)',
                            <input value={form.student} onChange={(event) => setForm({ ...form, student: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'الكورس (اختياري)' : 'Course (optional)',
                            <input value={form.course} onChange={(event) => setForm({ ...form, course: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'ملاحظة' : 'Note',
                            <input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />,
                        )}
                    </div>
                    <div className="ms-row-actions">
                        <button type="button" className="ms-btn ms-btn-primary" onClick={save} disabled={!form.amount.trim()}>
                            {ar ? 'احفظ الحركة' : 'Save entry'}
                        </button>
                        <span className="ms-note">
                            {ar ? 'مفيش حركة بتتسجل غير لما تدوس حفظ بنفسك.' : 'Nothing is recorded until you press save.'}
                        </span>
                    </div>
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'الحركات' : 'Entries'}</h2>
                    <span className="ms-card-sub">{ar ? `${rows.length} حركة بـ${currency}` : `${rows.length} entries in ${currency}`}</span>
                </div>
                {rows.length ? (
                    <div className="ms-ledger">
                        {rows.map((tx) => (
                            <div className="ms-ledger-row" key={tx.id}>
                                <span className={`ms-ledger-kind ${tx.kind === 'in' ? 'is-in' : 'is-out'}`}>
                                    {tx.kind === 'in' ? 'إيراد' : 'مصروف'}
                                </span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{money(tx.amount, tx.currency)}</span>
                                    <span className="ms-ledger-meta">
                                        {tx.date} · {tx.category}
                                        {tx.student ? ` · ${tx.student}` : ''}
                                        {tx.course ? ` · ${tx.course}` : ''} ·{' '}
                                        {tx.status === 'paid' ? (ar ? 'محصّل' : 'collected') : ar ? 'مستحق' : 'due'}
                                    </span>
                                    {tx.note ? <span className="ms-ledger-note">{tx.note}</span> : null}
                                </span>
                                <span className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => startEdit(tx)}>
                                        {ar ? 'تعديل' : 'Edit'}
                                    </button>
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => remove(tx)}>
                                        {ar ? 'حذف' : 'Delete'}
                                    </button>
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="ms-empty">
                        <span className="ms-empty-icon" aria-hidden="true">▤</span>
                        <p className="ms-empty-title">{ar ? 'مفيش حركة مسجلة بـ' + currency : `No entries in ${currency} yet`}</p>
                        <p className="ms-empty-note">
                            {ar
                                ? 'ابدأ بأول إيراد أو مصروف، وكل الأرقام فوق هتتغير من الحركات الحقيقية بس.'
                                : 'Start with the first income or expense; the figures above change only from real entries.'}
                        </p>
                    </div>
                )}
            </section>

            <div className="ms-grid ms-grid-approvals">
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'موقف الطلبة' : 'By student'}</h2>
                    </div>
                    {students.length ? (
                        <div className="ms-ledger">
                            {students.map((name) => {
                                const own = rows.filter((tx) => tx.student === name);
                                const paid = own.filter((tx) => tx.kind === 'in' && tx.status === 'paid').reduce((t, tx) => t + tx.amount, 0);
                                const owed = own.filter((tx) => tx.kind === 'in' && tx.status === 'due').reduce((t, tx) => t + tx.amount, 0);
                                return (
                                    <div className="ms-ledger-row" key={name}>
                                        <span className="ms-ledger-main">
                                            <span className="ms-ledger-amount">{name}</span>
                                            <span className="ms-ledger-meta">
                                                {ar ? 'دفع' : 'paid'} {money(paid, currency)} · {ar ? 'عليه' : 'due'} {money(owed, currency)}
                                            </span>
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="ms-note">{ar ? 'لسه مفيش حركة مربوطة بطالب.' : 'No entry is tied to a student yet.'}</p>
                    )}
                </section>
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'موقف الكورسات' : 'By course'}</h2>
                    </div>
                    {courses.length ? (
                        <div className="ms-ledger">
                            {courses.map((name) => {
                                const own = rows.filter((tx) => tx.course === name);
                                const got = own.filter((tx) => tx.kind === 'in').reduce((t, tx) => t + tx.amount, 0);
                                const cost = own.filter((tx) => tx.kind === 'out').reduce((t, tx) => t + tx.amount, 0);
                                return (
                                    <div className="ms-ledger-row" key={name}>
                                        <span className="ms-ledger-main">
                                            <span className="ms-ledger-amount">{name}</span>
                                            <span className="ms-ledger-meta">
                                                {ar ? 'دخل' : 'in'} {money(got, currency)} · {ar ? 'تكلفة' : 'cost'} {money(cost, currency)}
                                            </span>
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="ms-note">{ar ? 'لسه مفيش حركة مربوطة بكورس.' : 'No entry is tied to a course yet.'}</p>
                    )}
                </section>
            </div>

            {showLog ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'سجل التعديلات' : 'Edit log'}</h2>
                        <span className="ms-card-sub">{ar ? 'كل تعديل بتاريخه' : 'Every change, dated'}</span>
                    </div>
                    {(book.log || []).length ? (
                        <div className="ms-ledger">
                            {(book.log || []).map((entry, index) => (
                                <div className="ms-ledger-row" key={`${entry.at}-${index}`}>
                                    <span className="ms-ledger-kind">{entry.action === 'add' ? 'إضافة' : entry.action === 'edit' ? 'تعديل' : 'حذف'}</span>
                                    <span className="ms-ledger-main">
                                        <span className="ms-ledger-meta">{when(entry.at)}</span>
                                        {entry.before ? <span className="ms-ledger-note">قبل: {entry.before}</span> : null}
                                        {entry.after ? <span className="ms-ledger-note">بعد: {entry.after}</span> : null}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="ms-note">{ar ? 'لسه مفيش تعديلات.' : 'No changes yet.'}</p>
                    )}
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'تقرير مالي' : 'Finance report'}</h2>
                </div>
                <p className="ms-note">
                    {ar
                        ? 'الصفحة دي مابتطبعش ومابتـنزّلش ملفات لوحدها، فالملف بيتبعت من هنا ويوصلك على واتساب.'
                        : 'This page cannot print or download by itself, so the file is requested here and reaches you on WhatsApp.'}
                </p>
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={requestReport} disabled={wake.busy || !rows.length}>
                        {wake.busy ? '...' : wake.status === 'accepted' ? (ar ? 'الطلب وصل' : 'Request sent') : ar ? 'اطلب التقرير' : 'Request the report'}
                    </button>
                    {['forbidden', 'invalid', 'conflict', 'unavailable'].includes(wake.status) ? (
                        <span className="ms-note ms-note-warn">{wake.message || (ar ? 'الطلب ماراحش.' : 'The request failed.')}</span>
                    ) : null}
                </div>
            </section>
        </div>
    );
}
