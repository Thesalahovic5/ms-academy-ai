/* كارت الدخول: بيظهر في الصفحة الرئيسية لما الجهاز مايكونش فيه جلسة.
   جوه تطبيق الأندرويد التخزين بيبدأ فاضي، فمن غير الكارت ده كل طلب بيرجع
   «محتاج تسجّل الدخول» والمالك مش عارف يعمل إيه. */
import React, { useState } from 'react';
import { readSession, signIn } from './db';

export function SignInCard({ lang }: { lang: 'ar' | 'en' }) {
    const ar = lang === 'ar';
    const [session, setSession] = useState(() => readSession());
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    /* العين: بتوري اللي المالك كتبه، وضغطة تانية بتخفيه. الافتراضي مخفي دايمًا. */
    const [show, setShow] = useState(false);

    if (session) return null;

    const submit = async () => {
        setBusy(true);
        setProblem('');
        try {
            const next = await signIn(email.trim(), password);
            setSession(next);
            window.location.reload();
        } catch (_problem) {
            setProblem(ar ? 'الدخول ماحصلش. اتأكد من الإيميل وكلمة السر.' : 'Sign-in failed. Check the email and password.');
            setBusy(false);
        }
    };

    return (
        <section className="ms-card ms-signin">
            <div className="ms-card-head">
                <h2>{ar ? 'دخول مرة واحدة' : 'Sign in once'}</h2>
            </div>
            <p className="ms-note">
                {ar
                    ? 'عشان الشغل يتحفظ ويوصل، سجّل دخولك مرة واحدة هنا. الجهاز هيفضل فاكرك بعد كده.'
                    : 'Sign in once here so your work is saved and delivered. This device will remember you.'}
            </p>
            <div className="ms-grid ms-grid-two">
                <label className="ms-field">
                    <span>{ar ? 'الإيميل' : 'Email'}</span>
                    <input type="email" value={email} dir="ltr" onChange={(event) => setEmail(event.target.value)} />
                </label>
                <label className="ms-field">
                    <span>{ar ? 'كلمة السر' : 'Password'}</span>
                    <span className="ms-pass-box">
                        <input
                            className="ms-pass-input"
                            type={show ? 'text' : 'password'}
                            value={password}
                            dir="ltr"
                            autoComplete="current-password"
                            onChange={(event) => setPassword(event.target.value)}
                        />
                        <button
                            type="button"
                            className="ms-pass-eye"
                            onClick={() => setShow((was) => !was)}
                            aria-label={show ? (ar ? 'إخفاء كلمة السر' : 'Hide password') : ar ? 'إظهار كلمة السر' : 'Show password'}
                            aria-pressed={show}
                            title={show ? (ar ? 'إخفاء كلمة السر' : 'Hide password') : ar ? 'إظهار كلمة السر' : 'Show password'}
                        >
                            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                                <path
                                    d="M12 5c-5 0-8.6 4.4-9.7 6.1a1.6 1.6 0 0 0 0 1.8C3.4 14.6 7 19 12 19s8.6-4.4 9.7-6.1a1.6 1.6 0 0 0 0-1.8C20.6 9.4 17 5 12 5Zm0 11.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4Zm0-1.9a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z"
                                    fill="currentColor"
                                />
                                {show ? (
                                    <path d="M4 20 20 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                ) : null}
                            </svg>
                        </button>
                    </span>
                </label>
            </div>
            <div className="ms-row-actions">
                <button
                    type="button"
                    className="ms-btn ms-btn-primary"
                    disabled={busy || !email || !password}
                    onClick={() => void submit()}
                >
                    {busy ? '...' : ar ? 'دخول' : 'Sign in'}
                </button>
            </div>
            {problem ? <p className="ms-note ms-note-bad">{problem}</p> : null}
        </section>
    );
}
