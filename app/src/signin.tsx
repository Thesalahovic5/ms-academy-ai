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
                    <input type="password" value={password} dir="ltr" onChange={(event) => setPassword(event.target.value)} />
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
