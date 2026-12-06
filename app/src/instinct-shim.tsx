/* بديل محلي لوحدة @instinct/files — عشان التطبيق يشتغل لوحده على أي هوست ثابت.
   البرنامج مش بيعتمد على Instinct وقت التشغيل: كل حاجة هنا من المتصفح نفسه.
   الوحيد اللي بيتغير هو زر التحويل على واتساب: من غير Instinct مفيش إرسال،
   فالزر بيقول كده بصراحة بدل ما يدّعي إنه بعت. */

import React, { createContext, useContext, useMemo, useState } from 'react';
import { HashRouter, Link as RouterLink, Route, Routes, useNavigate } from 'react-router-dom';

export { Route, Routes };

export function FileRouter({ children }: { children: React.ReactNode }) {
    /* عناوين الصفحات بعد الـ# عشان الموقع يشتغل من أي مكان:
       GitHub Pages تحت /ms-academy-ai/، أو أي مجلد تاني، أو ملف على الجهاز. */
    return <HashRouter>{children}</HashRouter>;
}

type LinkProps = {
    to: string;
    className?: string;
    children?: React.ReactNode;
    onClick?: () => void;
};

export function Link({ to, className, children, onClick }: LinkProps) {
    return (
        <RouterLink to={to} className={className} onClick={onClick}>
            {children}
        </RouterLink>
    );
}

export function useLocalState<T>(key: string, initial: T): [T, (value: T) => void] {
    const [value, setValue] = useState<T>(() => {
        try {
            const raw = localStorage.getItem(key);
            return raw ? (JSON.parse(raw) as T) : initial;
        } catch (problem) {
            return initial;
        }
    });
    const set = (next: T) => {
        setValue(next);
        try {
            localStorage.setItem(key, JSON.stringify(next));
        } catch (problem) {
            /* التخزين ممتلئ أو مقفول */
        }
    };
    return [value, set];
}

const OwnerContext = createContext({ isOwnerUser: true });

export function useFileContext() {
    return useContext(OwnerContext);
}

type WakeResult = { ok: boolean; message?: string };

/* في نسخة Instinct بيبعت الطلب للمساعد. في النسخة المستقلة مفيش مساعد،
   فبيرجّع فشل واضح بدل ما يدّعي نجاح. */
export function useWakeAgent() {
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const wakeAgent = async (_payload: unknown): Promise<WakeResult> => {
        setBusy(true);
        const result: WakeResult = {
            ok: false,
            message: 'الإرسال على واتساب محتاج خط إنستنكت. في النسخة المستقلة الملف بيتخزن هنا وانت بتنزله.',
        };
        setMessage(result.message || '');
        setBusy(false);
        return result;
    };
    return { busy, message, wakeAgent };
}

/* عناصر بسيطة بتحل محل عناصر واجهة Instinct القديمة. */
export function FileButton({
    children,
    onClick,
    className,
    variant,
    compact,
    pill,
    state,
}: {
    children?: React.ReactNode;
    onClick?: () => void;
    className?: string;
    variant?: string;
    compact?: boolean;
    pill?: boolean;
    state?: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={className || `ms-btn ms-btn-${variant === 'primary' ? 'primary' : 'ghost'}${compact ? ' is-compact' : ''}${pill ? ' is-pill' : ''}`}
            data-state={state}
        >
            {children}
        </button>
    );
}

export function ButtonLink({
    children,
    href,
    variant,
    compact,
    pill,
}: {
    children?: React.ReactNode;
    href: string;
    variant?: string;
    compact?: boolean;
    pill?: boolean;
}) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className={`ms-btn ms-btn-${variant === 'primary' ? 'primary' : 'ghost'}${compact ? ' is-compact' : ''}${pill ? ' is-pill' : ''}`}
        >
            {children}
        </a>
    );
}

export function Header({ title, fact }: { title: string; fact?: string }) {
    return (
        <header className="ms-page-head">
            <h1>{title}</h1>
            {fact ? <p>{fact}</p> : null}
        </header>
    );
}

export function Group({ label, heading, children }: { label: string; heading?: boolean; children?: React.ReactNode }) {
    return (
        <section className="ms-card">
            <div className="ms-card-head">
                <h2>{label}</h2>
            </div>
            {children}
        </section>
    );
}

export function Paragraph({ children }: { children?: React.ReactNode }) {
    return <p className="ms-note">{children}</p>;
}

export function Bullets({ items }: { items: string[] }) {
    return (
        <ul className="ms-note">
            {items.map((item) => (
                <li key={item}>{item}</li>
            ))}
        </ul>
    );
}

export function Callout({ title, children }: { title: string; children?: React.ReactNode }) {
    return (
        <div className="ms-note">
            <b>{title}</b>
            <div>{children}</div>
        </div>
    );
}

export function ChoiceRow({ children }: { children?: React.ReactNode }) {
    return <div className="ms-row-actions">{children}</div>;
}

export function useNavigateTo() {
    return useNavigate();
}
