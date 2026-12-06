import React, { useMemo, useState } from 'react';
import { useLocalState, useWakeAgent } from '@instinct/files';
import type { Lang } from './shell';

/* ——— موظف الجدول: الحصص والامتحانات والمراجعات، وكشف التعارض ——— */

export type EventKind = 'class' | 'exam' | 'revision' | 'meeting';

export type ScheduleEvent = {
    id: string;
    kind: EventKind;
    title: string;
    group: string;
    date: string;
    start: string;
    end: string;
    place: string;
    status: 'approved' | 'pending';
    at: string;
};

type Book = { events: ScheduleEvent[]; log: { at: string; text: string }[] };

const EMPTY: Book = { events: [], log: [] };

const KINDS: { key: EventKind; ar: string; en: string }[] = [
    { key: 'class', ar: 'حصة', en: 'Class' },
    { key: 'exam', ar: 'امتحان', en: 'Exam' },
    { key: 'revision', ar: 'مراجعة', en: 'Revision' },
    { key: 'meeting', ar: 'موعد', en: 'Appointment' },
];

function toMinutes(value: string) {
    const [hour, minute] = value.split(':').map(Number);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
    return hour * 60 + minute;
}

function fmt(value: string) {
    const minutes = toMinutes(value);
    if (minutes === null) return value;
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const suffix = hour < 12 ? 'ص' : 'م';
    const display = hour % 12 === 0 ? 12 : hour % 12;
    return `${display}:${String(minute).padStart(2, '0')} ${suffix}`;
}

function overlaps(a: ScheduleEvent, b: ScheduleEvent) {
    if (a.date !== b.date) return false;
    const aStart = toMinutes(a.start);
    const aEnd = toMinutes(a.end);
    const bStart = toMinutes(b.start);
    const bEnd = toMinutes(b.end);
    if (aStart === null || aEnd === null || bStart === null || bEnd === null) return false;
    return aStart < bEnd && bStart < aEnd;
}

export function ScheduleScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const [saved, setSaved] = useLocalState('ms-schedule.v1', EMPTY as Book);
    const book: Book = saved && typeof saved === 'object' && Array.isArray((saved as Book).events) ? (saved as Book) : EMPTY;
    const events = book.events || [];

    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<ScheduleEvent | null>(null);
    const [form, setForm] = useState({
        kind: 'class' as EventKind,
        title: '',
        group: '',
        date: '',
        start: '17:00',
        end: '18:30',
        place: '',
    });
    const wake = useWakeAgent();

    const sorted = useMemo(
        () => [...events].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)),
        [events],
    );

    const conflicts = useMemo(() => {
        const pairs: { a: ScheduleEvent; b: ScheduleEvent; sameGroup: boolean }[] = [];
        for (let i = 0; i < events.length; i += 1) {
            for (let j = i + 1; j < events.length; j += 1) {
                if (overlaps(events[i], events[j])) {
                    pairs.push({ a: events[i], b: events[j], sameGroup: Boolean(events[i].group) && events[i].group === events[j].group });
                }
            }
        }
        return pairs;
    }, [events]);

    const pending = events.filter((event) => event.status === 'pending');

    const log = (text: string) => [{ at: new Date().toISOString(), text }, ...(book.log || [])].slice(0, 100);

    const startAdd = () => {
        setEditing(null);
        setOpen(true);
        setForm({ kind: 'class', title: '', group: '', date: '', start: '17:00', end: '18:30', place: '' });
    };

    const startEdit = (event: ScheduleEvent) => {
        setEditing(event);
        setOpen(true);
        setForm({
            kind: event.kind,
            title: event.title,
            group: event.group,
            date: event.date,
            start: event.start,
            end: event.end,
            place: event.place,
        });
    };

    const save = () => {
        if (!form.date || !form.start || !form.end) return;
        const base: ScheduleEvent = {
            id: editing ? editing.id : `ev-${Date.now()}`,
            kind: form.kind,
            title: form.title.trim() || KINDS.find((kind) => kind.key === form.kind)![ar ? 'ar' : 'en'],
            group: form.group.trim(),
            date: form.date,
            start: form.start,
            end: form.end,
            place: form.place.trim(),
            status: 'pending',
            at: new Date().toISOString(),
        };
        const next = editing ? events.map((event) => (event.id === base.id ? base : event)) : [...events, base];
        setSaved({
            events: next,
            log: log(
                `${editing ? 'تعديل' : 'إضافة'}: ${base.title} · ${base.date} · ${fmt(base.start)} لـ ${fmt(base.end)} — مستني موافقتك`,
            ),
        });
        setOpen(false);
        setEditing(null);
    };

    const remove = (event: ScheduleEvent) => {
        setSaved({
            events: events.filter((item) => item.id !== event.id),
            log: log(`حذف: ${event.title} · ${event.date} · ${fmt(event.start)}`),
        });
        if (editing?.id === event.id) {
            setEditing(null);
            setOpen(false);
        }
    };

    const approve = (event: ScheduleEvent) => {
        setSaved({
            events: events.map((item) => (item.id === event.id ? { ...item, status: 'approved' } : item)),
            log: log(`موافقة: ${event.title} · ${event.date} · ${fmt(event.start)}`),
        });
    };

    const askDirector = () => {
        const body = ar
            ? `راجع جدولي: ${events.length} موعد، وفيه ${conflicts.length} تعارض. ${conflicts
                  .slice(0, 3)
                  .map((pair) => `${pair.a.title} مع ${pair.b.title}`)
                  .join('، ')}`
            : `Review my schedule: ${events.length} events, ${conflicts.length} conflicts.`;
        void wake.wakeAgent({
            content: {
                type: 'schedule.review',
                employee: { id: 'schedule', name: ar ? 'موظف الجدول' : 'Scheduling officer' },
                request: body,
                summary: body,
                events: sorted.slice(0, 200),
                conflicts: conflicts.length,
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
                <h1>{ar ? 'جدول الشركة' : 'Company schedule'}</h1>
                <p>
                    {ar
                        ? 'الحصص والمجموعات والامتحانات والمراجعات والمواعيد. أي إضافة أو تعديل بيقف مستني موافقتك، والتعارض بيتكشف قبل ما تحجز.'
                        : 'Classes, groups, exams, revisions and appointments. Every change waits for your approval, and conflicts are caught before you book.'}
                </p>
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={startAdd}>
                        {ar ? 'أضف موعد' : 'Add event'}
                    </button>
                    <button
                        type="button"
                        className="ms-btn ms-btn-ghost"
                        onClick={askDirector}
                        disabled={wake.busy || !events.length}
                    >
                        {wake.busy ? '...' : wake.status === 'accepted' ? (ar ? 'الطلب وصل' : 'Sent') : ar ? 'اطلب مراجعة الجدول' : 'Ask for a review'}
                    </button>
                </div>
            </header>

            <div className="ms-stats">
                <div className="ms-stat ms-tone-blue">
                    <span className="ms-stat-value">{events.length ? String(events.length) : '—'}</span>
                    <span className="ms-stat-label">{ar ? 'مواعيد مسجلة' : 'Events'}</span>
                </div>
                <div className="ms-stat ms-tone-amber">
                    <span className="ms-stat-value">{events.length ? String(pending.length) : '—'}</span>
                    <span className="ms-stat-label">{ar ? 'مستنية موافقتك' : 'Waiting for you'}</span>
                </div>
                <div className="ms-stat ms-tone-violet">
                    <span className="ms-stat-value">{events.length ? String(conflicts.length) : '—'}</span>
                    <span className="ms-stat-label">{ar ? 'تعارض في الوقت' : 'Time conflicts'}</span>
                </div>
            </div>

            {conflicts.length ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'تعارض لازم تحله' : 'Conflicts to settle'}</h2>
                    </div>
                    <ul className="ms-list">
                        {conflicts.map((pair) => (
                            <li key={`${pair.a.id}-${pair.b.id}`}>
                                {pair.a.title} ({fmt(pair.a.start)} لـ {fmt(pair.a.end)}) {ar ? 'بيتقاطع مع' : 'overlaps'}{' '}
                                {pair.b.title} ({fmt(pair.b.start)} لـ {fmt(pair.b.end)}) · {pair.a.date}
                                {pair.sameGroup ? (ar ? ' · نفس المجموعة' : ' · same group') : ''}
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            {open ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{editing ? (ar ? 'تعديل موعد' : 'Edit event') : ar ? 'موعد جديد' : 'New event'}</h2>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={() => { setOpen(false); setEditing(null); }}>
                            {ar ? 'إلغاء' : 'Cancel'}
                        </button>
                    </div>
                    <div className="ms-form-grid">
                        {field(
                            ar ? 'النوع' : 'Type',
                            <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as EventKind })}>
                                {KINDS.map((kind) => (
                                    <option key={kind.key} value={kind.key}>
                                        {ar ? kind.ar : kind.en}
                                    </option>
                                ))}
                            </select>,
                        )}
                        {field(
                            ar ? 'العنوان' : 'Title',
                            <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'المجموعة' : 'Group',
                            <input value={form.group} onChange={(event) => setForm({ ...form, group: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'التاريخ' : 'Date',
                            <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'من' : 'From',
                            <input type="time" value={form.start} onChange={(event) => setForm({ ...form, start: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'لـ' : 'To',
                            <input type="time" value={form.end} onChange={(event) => setForm({ ...form, end: event.target.value })} />,
                        )}
                        {field(
                            ar ? 'المكان' : 'Place',
                            <input value={form.place} onChange={(event) => setForm({ ...form, place: event.target.value })} />,
                        )}
                    </div>
                    <div className="ms-row-actions">
                        <button type="button" className="ms-btn ms-btn-primary" onClick={save} disabled={!form.date}>
                            {ar ? 'احفظ (مستني موافقتك)' : 'Save (waits for you)'}
                        </button>
                        <span className="ms-note">
                            {ar ? 'أي موعد جديد أو متغير بيقف على موافقتك قبل ما يبقى نافذ.' : 'A new or changed event waits for your approval.'}
                        </span>
                    </div>
                </section>
            ) : null}

            <section className="ms-card">
                <div className="ms-card-head">
                    <h2>{ar ? 'المواعيد' : 'Events'}</h2>
                    <span className="ms-card-sub">{ar ? `${events.length} موعد` : `${events.length} events`}</span>
                </div>
                {sorted.length ? (
                    <div className="ms-ledger">
                        {sorted.map((event) => (
                            <div className="ms-ledger-row" key={event.id}>
                                <span className={`ms-ledger-kind${event.status === 'pending' ? ' is-out' : ' is-in'}`}>
                                    {event.status === 'pending' ? (ar ? 'مستني موافقة' : 'pending') : ar ? 'نافذ' : 'approved'}
                                </span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">
                                        {event.title} · {fmt(event.start)} - {fmt(event.end)}
                                    </span>
                                    <span className="ms-ledger-meta">
                                        {event.date} · {KINDS.find((kind) => kind.key === event.kind)?.[ar ? 'ar' : 'en']}
                                        {event.group ? ` · ${event.group}` : ''}
                                        {event.place ? ` · ${event.place}` : ''}
                                    </span>
                                </span>
                                <span className="ms-row-actions">
                                    {event.status === 'pending' ? (
                                        <button type="button" className="ms-btn ms-btn-primary" onClick={() => approve(event)}>
                                            {ar ? 'وافق' : 'Approve'}
                                        </button>
                                    ) : null}
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => startEdit(event)}>
                                        {ar ? 'تعديل' : 'Edit'}
                                    </button>
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => remove(event)}>
                                        {ar ? 'حذف' : 'Delete'}
                                    </button>
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="ms-empty">
                        <span className="ms-empty-icon" aria-hidden="true">▤</span>
                        <p className="ms-empty-title">{ar ? 'مفيش مواعيد مسجلة' : 'No events yet'}</p>
                        <p className="ms-empty-note">
                            {ar
                                ? 'ضيف أول حصة أو امتحان، والجدول هيكشف التعارض قبل ما تحجز، ومحتاج موافقتك قبل ما يبقى نافذ.'
                                : 'Add the first class or exam; conflicts are caught before booking, and nothing is active without your approval.'}
                        </p>
                    </div>
                )}
            </section>

            {(book.log || []).length ? (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'سجل التغييرات' : 'Change log'}</h2>
                    </div>
                    <div className="ms-ledger">
                        {(book.log || []).map((entry, index) => (
                            <div className="ms-ledger-row" key={`${entry.at}-${index}`}>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-meta">{entry.text}</span>
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            ) : null}
        </div>
    );
}
