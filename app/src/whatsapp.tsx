/* خط واتساب الشركة: الرقم، مفتاح الرد التلقائي، وآخر الرسايل والردود.
   المفتاح بيغيّر wa_bot_settings.enabled فعليًا، والخط بيرد على رقم المالك بس. */
import React, { useEffect, useState } from 'react';
import { Lang } from './shell';
import { readSession, SUPABASE_KEY, SUPABASE_URL } from './db';

export const WA_LINE = '+20 15 01089234';

type Settings = { id: number; enabled: boolean; allowed: string; updated_at: string };
type LogRow = {
    id: number;
    created_at: string;
    wa_id: string;
    contact_name: string | null;
    inbound_body: string | null;
    decision: string | null;
    reply_body: string | null;
    inbound_message_id: string | null;
    reply_message_id: string | null;
    error: string | null;
};

function headers(): Record<string, string> {
    const session = readSession();
    return {
        apikey: SUPABASE_KEY,
        authorization: `Bearer ${session ? session.access_token : SUPABASE_KEY}`,
        'content-type': 'application/json',
    };
}

async function get<T>(path: string): Promise<T> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: headers() });
    if (!response.ok) throw new Error(`${response.status}: ${(await response.text()).slice(0, 160)}`);
    return (await response.json()) as T;
}

const DECISION_AR: Record<string, string> = {
    replied: 'اترد عليه',
    unsupported: 'مش نص',
    error: 'فشل',
    skipped: 'اتخطى',
    blocked: 'مرفوض',
};

const whenText = (iso: string) => {
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return '';
    return `${when.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' })} ${when.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
};

export function WhatsAppScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [settings, setSettings] = useState<Settings | null>(null);
    const [rows, setRows] = useState<LogRow[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        Promise.all([
            get<Settings[]>('wa_bot_settings?select=id,enabled,allowed,updated_at&id=eq.1&limit=1'),
            get<LogRow[]>(
                'wa_bot_log?select=id,created_at,wa_id,contact_name,inbound_body,decision,reply_body,inbound_message_id,reply_message_id,error&order=created_at.desc&limit=20',
            ),
        ])
            .then(([setting, log]) => {
                setSettings(setting[0] || null);
                setRows(log);
                setState('ready');
            })
            .catch((problem) => {
                setNote(String((problem as Error)?.message || problem).slice(0, 160));
                setState('error');
            });
    };

    useEffect(load, [signedIn]);

    const toggle = async () => {
        if (!settings) return;
        setBusy(true);
        setNote('');
        const next = !settings.enabled;
        try {
            const response = await fetch(`${SUPABASE_URL}/rest/v1/wa_bot_settings?id=eq.1`, {
                method: 'PATCH',
                headers: { ...headers(), prefer: 'return=representation' },
                body: JSON.stringify({ enabled: next, updated_at: new Date().toISOString() }),
            });
            if (!response.ok) throw new Error(`${response.status}`);
            const saved = (await response.json()) as Settings[];
            setSettings(saved[0] || { ...settings, enabled: next });
            setNote(next ? 'الرد التلقائي بقى شغال.' : 'الرد التلقائي بقى مقفول، والرسايل بتتسجل من غير رد.');
        } catch (problem) {
            setNote(`المفتاح ماتغيرش: ${String((problem as Error)?.message || problem).slice(0, 120)}`);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'خط واتساب الشركة' : 'Company WhatsApp line'}</h1>
                <p className="ms-wa-number">{WA_LINE}</p>
            </header>

            {!signedIn ? (
                <section className="ms-card">
                    <p className="ms-note">{ar ? 'سجّل الدخول عشان تشوف الخط والرسايل.' : 'Sign in to see the line and its messages.'}</p>
                </section>
            ) : (
                <>
                    <section className="ms-card ms-wa-switch">
                        <div className="ms-wa-switch-row">
                            <div>
                                <p className="ms-wa-switch-title">
                                    {ar ? 'الرد التلقائي' : 'Auto reply'} — {settings ? (settings.enabled ? (ar ? 'شغال' : 'on') : ar ? 'مقفول' : 'off') : '—'}
                                </p>
                                <p className="ms-note">
                                    {ar
                                        ? 'بيرد على رقمك انت بس. أي رقم تاني بيتسجل هنا ومش بيترد عليه.'
                                        : 'It answers your own number only. Any other number is logged here and never answered.'}
                                </p>
                            </div>
                            <button
                                type="button"
                                className={`ms-wa-toggle${settings && settings.enabled ? ' is-on' : ''}`}
                                role="switch"
                                aria-checked={Boolean(settings && settings.enabled)}
                                aria-label={ar ? 'الرد التلقائي' : 'Auto reply'}
                                disabled={busy || !settings}
                                onClick={() => void toggle()}
                            >
                                <span className="ms-wa-knob" />
                            </button>
                        </div>
                        {note ? <p className="ms-note">{note}</p> : null}
                        {settings ? (
                            <p className="ms-wa-meta">
                                {ar ? 'الرقم المسموح' : 'Allowed number'}: {settings.allowed} · {ar ? 'آخر تغيير' : 'Updated'} {whenText(settings.updated_at)}
                            </p>
                        ) : null}
                    </section>

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'آخر الرسايل والردود' : 'Latest messages and replies'}</h2>
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={state === 'loading'}>
                                {ar ? 'حدّث' : 'Refresh'}
                            </button>
                        </div>
                        {state === 'loading' ? <p className="ms-note">{ar ? 'بيقرا…' : 'Loading…'}</p> : null}
                        {state === 'ready' && !rows.length ? <p className="ms-note">{ar ? 'مفيش رسايل لسه.' : 'No messages yet.'}</p> : null}
                        <div className="ms-wa-log">
                            {rows.map((row) => (
                                <article className="ms-wa-item" key={row.id}>
                                    <p className="ms-wa-head">
                                        {whenText(row.created_at)} · {row.contact_name || row.wa_id}
                                        {row.decision ? ` · ${DECISION_AR[row.decision] || row.decision}` : ''}
                                    </p>
                                    {row.inbound_body ? <p className="ms-wa-in">{row.inbound_body}</p> : null}
                                    {row.reply_body ? <p className="ms-wa-reply">{row.reply_body}</p> : null}
                                    {row.error ? <p className="ms-wa-err">{row.error}</p> : null}
                                    {row.reply_message_id || row.inbound_message_id ? (
                                        <p className="ms-wa-id">{row.reply_message_id || row.inbound_message_id}</p>
                                    ) : null}
                                </article>
                            ))}
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}
