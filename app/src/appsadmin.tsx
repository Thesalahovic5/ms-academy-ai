/* صفحة مدير التطبيقات: حالة كل برنامج، وآخر فحص، والاقتراحات اللي مستنية قراره. */
import React, { useEffect, useState } from 'react';
import { Lang } from './shell';
import { readSession } from './db';
import {
    AppCheck,
    AppProposal,
    AppRequest,
    addProposal,
    addRequest,
    appById,
    handProposal,
    handRequest,
    listChecks,
    listProposals,
    listRequests,
    runCheck,
    WATCHED_APPS,
} from './appwatch';

const REQUEST_STATUS: Record<AppRequest['status'], string> = {
    received: 'مستلم',
    handed: 'شغال عليه',
    shipped: 'اتنزل',
};

const whenText = (iso: string) => {
    const when = new Date(iso);
    if (Number.isNaN(when.getTime())) return '';
    const day = when.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
    const time = when.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    return `${day}، ${time}`;
};

export function AppsAdminScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [checks, setChecks] = useState<Record<string, AppCheck>>({});
    const [proposals, setProposals] = useState<AppProposal[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState('');
    const [requests, setRequests] = useState<AppRequest[]>([]);
    const [box, setBox] = useState<Record<string, string>>({});
    const [draftApp, setDraftApp] = useState(WATCHED_APPS[0].id);
    const [draftTitle, setDraftTitle] = useState('');
    const [draftReason, setDraftReason] = useState('');

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        Promise.all([listChecks(), listProposals(), listRequests().catch(() => [] as AppRequest[])])
            .then(([rows, list, asks]) => {
                setChecks(rows);
                setProposals(list);
                setRequests(asks);
                setState('ready');
            })
            .catch((problem) => {
                setNote(String((problem as Error)?.message || problem).slice(0, 200));
                setState('error');
            });
    };

    useEffect(load, [signedIn]);

    const check = async () => {
        setBusy('check');
        setNote('');
        try {
            const result = await runCheck();
            setNote(
                result.down.length
                    ? `خلص الفحص: ${result.checked} برنامج، و${result.down.length} واقف: ${result.down.map((id) => appById(id)?.name || id).join('، ')}`
                    : `خلص الفحص: ${result.checked} برنامج كلهم شغالين.`,
            );
            load();
        } catch (problem) {
            setNote(`الفحص ماحصلش: ${String((problem as Error)?.message || problem).slice(0, 160)}`);
        } finally {
            setBusy('');
        }
    };

    const sendRequest = async (appId: string) => {
        const text = (box[appId] || '').trim();
        if (!text) return;
        setBusy(`ask-${appId}`);
        try {
            await addRequest(appId, text, '');
            setBox((prev) => ({ ...prev, [appId]: '' }));
            load();
        } catch (problem) {
            setNote(`الطلب ماتسجلش: ${String((problem as Error)?.message || problem).slice(0, 160)}`);
        } finally {
            setBusy('');
        }
    };

    const hand = async (id: string) => {
        setBusy(id);
        try {
            await handProposal(id);
            setProposals((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'handed', handed_at: new Date().toISOString() } : item)));
        } catch (problem) {
            setNote(`الاقتراح ماتسلمش: ${String((problem as Error)?.message || problem).slice(0, 160)}`);
        } finally {
            setBusy('');
        }
    };

    const carry = async (id: string) => {
        setBusy(id);
        try {
            await handRequest(id);
            setRequests((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'handed', handed_at: new Date().toISOString() } : item)));
        } catch (problem) {
            setNote(`الطلب ماتسلمش: ${String((problem as Error) || problem).slice(0, 160)}`);
        } finally {
            setBusy('');
        }
    };

    const add = async () => {
        if (!draftTitle.trim()) return;
        setBusy('add');
        try {
            await addProposal(draftApp, draftTitle, draftReason);
            setDraftTitle('');
            setDraftReason('');
            load();
        } catch (problem) {
            setNote(`الاقتراح ماتسجلش: ${String((problem as Error)?.message || problem).slice(0, 160)}`);
        } finally {
            setBusy('');
        }
    };

    const checked = Object.values(checks);
    const up = checked.filter((row) => row.ok).length;
    const down = checked.filter((row) => !row.ok).length;
    const latest = checked.sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)))[0];
    const waiting = proposals.filter((item) => item.status === 'proposed').length;

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'مدير التطبيقات' : 'Apps manager'}</h1>
                <p>
                    {ar
                        ? 'بيتابع كل برامج الشركة: شغالة ولا واقفة، وآخر تحديث، وإيه اللي ناقصها.'
                        : 'Follows every app the company runs: up or down, last update, and what is missing.'}
                </p>
            </header>

            <section className="ms-card">
                <p className="ms-note">
                    {ar
                        ? 'بياخد طلبك على أي برنامج ويسجله. اللي محتاج كود أو نشر بيتنفذ من إنستنكت، وحالة الطلب بتتحدث هنا لحد ما ينزل. مابيغيّرش في برنامج انت ماطلبتوش.'
                        : 'It records your request for any app. Anything that needs code or a deploy is carried by Instinct, and the request status updates here until it ships. It never changes an app you did not name.'}
                </p>
            </section>

            {!signedIn ? (
                <section className="ms-card">
                    <p className="ms-note">{ar ? 'سجّل الدخول عشان تشوف حالة البرامج.' : 'Sign in to see the app status.'}</p>
                </section>
            ) : (
                <>
                    <section className="ms-card ms-apps-strip">
                        <div className="ms-apps-stat">
                            <b>{up}</b>
                            <span>{ar ? 'شغال' : 'up'}</span>
                        </div>
                        <div className={`ms-apps-stat${down ? ' is-bad' : ''}`}>
                            <b>{down}</b>
                            <span>{ar ? 'واقف' : 'down'}</span>
                        </div>
                        <div className="ms-apps-stat">
                            <b>{waiting}</b>
                            <span>{ar ? 'اقتراح مستني' : 'proposals'}</span>
                        </div>
                        <div className="ms-apps-when">
                            {latest ? `${ar ? 'آخر فحص' : 'Last check'}: ${whenText(latest.checked_at)}` : ar ? 'لسه مافيش فحص' : 'No check yet'}
                        </div>
                        <button type="button" className="ms-btn ms-btn-primary" onClick={() => void check()} disabled={busy === 'check'}>
                            {busy === 'check' ? (ar ? 'بيفحص…' : 'Checking…') : ar ? 'افحص دلوقتي' : 'Check now'}
                        </button>
                    </section>

                    {note ? <p className="ms-note">{note}</p> : null}

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'البرامج' : 'Apps'}</h2>
                        </div>
                        <div className="ms-apps-list">
                            {WATCHED_APPS.map((app) => {
                                const row = checks[app.id];
                                const ok = row ? row.ok : null;
                                return (
                                    <article className="ms-app-row" key={app.id}>
                                        <span className={`ms-apps-dot${ok === null ? ' is-unknown' : ok ? ' is-up' : ' is-down'}`} />
                                        <div className="ms-app-body">
                                            <div className="ms-app-top">
                                                <span className="ms-app-name">{app.name}</span>
                                                <span className="ms-app-state">
                                                    {app.kind === 'apk'
                                                        ? ar ? 'أندرويد' : 'Android'
                                                        : ok === null
                                                          ? ar ? 'ماتفحصش' : 'not checked'
                                                          : ok
                                                            ? ar ? 'شغال' : 'up'
                                                            : ar ? 'واقف' : 'down'}
                                                </span>
                                            </div>
                                            <p className="ms-app-what">{app.what}</p>
                                            <p className="ms-app-meta">
                                                {app.url ? (
                                                    <a href={app.url} target="_blank" rel="noreferrer" className="ms-link">
                                                        {app.url.replace('https://', '')}
                                                    </a>
                                                ) : app.kind === 'apk' ? (
                                                    ar ? 'تطبيق أندرويد — ملف APK، مفيش لينك' : 'Android app — APK file, no link'
                                                ) : (
                                                    ar ? 'مفيش لينك' : 'no link'
                                                )}
                                                {row && row.version ? ` · نسخة ${row.version}` : ''}
                                                                                                {row && row.last_modified ? ` · اتحدّث ${row.last_modified}` : ''}
                                            </p>
                                            <div className="ms-app-ask">
                                                <textarea
                                                    className="ms-input ms-app-ask-box"
                                                    rows={2}
                                                    placeholder={ar ? 'اكتب هنا إيه اللي عايز تحدّثه أو يتظبط في البرنامج ده…' : 'What needs updating or fixing in this app…'}
                                                    value={box[app.id] || ''}
                                                    onChange={(event) => setBox((prev) => ({ ...prev, [app.id]: event.target.value }))}
                                                />
                                                <button
                                                    type="button"
                                                    className="ms-btn ms-btn-primary ms-app-ask-send"
                                                    disabled={busy === `ask-${app.id}` || !(box[app.id] || '').trim()}
                                                    onClick={() => void sendRequest(app.id)}
                                                >
                                                    {ar ? 'ابعت الطلب' : 'Send request'}
                                                </button>
                                            </div>
                                            {requests.filter((item) => item.app_id === app.id).length ? (
                                                <ul className="ms-app-reqs">
                                                    {requests
                                                        .filter((item) => item.app_id === app.id)
                                                        .map((item) => (
                                                            <li key={item.id} className="ms-app-req">
                                                                <span className={`ms-req-state is-${item.status}`}>{REQUEST_STATUS[item.status]}</span>
                                                                <span className="ms-req-body">{item.body}</span>
                                                                <span className="ms-req-when">{whenText(item.created_at)}</span>
                                                                {item.status === 'received' ? (
                                                                    <button type="button" className="ms-req-hand" disabled={busy === item.id} onClick={() => void carry(item.id)}>
                                                                        {ar ? 'سلّمها لإنستنكت' : 'Hand to Instinct'}
                                                                    </button>
                                                                ) : null}
                                                            </li>
                                                        ))}
                                                </ul>
                                            ) : null}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </section>

                    <section className="ms-card">
                        <div className="ms-card-head">
                            <h2>{ar ? 'اقتراحات: إيه اللي بعده' : 'Proposals: what comes next'}</h2>
                        </div>
                        {state === 'loading' ? <p className="ms-note">{ar ? 'بيقرا…' : 'Loading…'}</p> : null}
                        {state === 'ready' && !proposals.length ? (
                            <p className="ms-note">{ar ? 'مفيش اقتراحات مسجلة.' : 'No proposals recorded.'}</p>
                        ) : null}
                        {proposals.map((item) => (
                            <article className="ms-approval-card" key={item.id}>
                                <div className="ms-approval-body">
                                    <div className="ms-approval-top">
                                        <span className="ms-approval-who">{item.title}</span>
                                        <span className="ms-kind ms-when">{appById(item.app_id)?.name || item.app_id}</span>
                                    </div>
                                    {item.reason ? <p className="ms-approval-detail">{item.reason}</p> : null}
                                    <div className="ms-row-actions">
                                        {item.status === 'proposed' ? (
                                            <button type="button" className="ms-btn ms-btn-primary" disabled={busy === item.id} onClick={() => void hand(item.id)}>
                                                {ar ? 'سلّمها لإنستنكت' : 'Hand to Instinct'}
                                            </button>
                                        ) : (
                                            <span className="ms-note">
                                                {item.status === 'handed'
                                                    ? ar
                                                        ? `اتسلمت لإنستنكت${item.handed_at ? ` · ${whenText(item.handed_at)}` : ''}`
                                                        : 'Handed to Instinct'
                                                    : ar
                                                      ? 'خلصت'
                                                      : 'Done'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </article>
                        ))}

                        <div className="ms-apps-new">
                            <select className="ms-input" value={draftApp} onChange={(event) => setDraftApp(event.target.value)}>
                                {WATCHED_APPS.map((app) => (
                                    <option key={app.id} value={app.id}>
                                        {app.name}
                                    </option>
                                ))}
                            </select>
                            <input className="ms-input" placeholder={ar ? 'اقتراح جديد…' : 'New proposal…'} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} />
                            <input className="ms-input" placeholder={ar ? 'ليه؟ (السبب)' : 'Why? (reason)'} value={draftReason} onChange={(event) => setDraftReason(event.target.value)} />
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => void add()} disabled={busy === 'add' || !draftTitle.trim()}>
                                {ar ? 'سجّل الاقتراح' : 'Save proposal'}
                            </button>
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}
