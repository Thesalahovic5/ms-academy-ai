/* تحديث البرنامج من غير ما المالك يعمل حاجة.
   جيت هاب بيخلي المتصفح يحتفظ بالصفحة والملف القديم، فلما ننزل نسخة جديدة
   المالك ممكن يفضل شغال على نسخة قديمة لساعات من غير ما يعرف — وده اللي
   بيخلي أخطاء اتصلحت تفضل ظاهرة عنده. بنقارن اسم الملف اللي شغال دلوقتي
   باللي على السيرفر، ولو اتغير بنقوله في شريط صغير: في نسخة جديدة. */
import React, { useEffect, useState } from 'react';

function runningBundle(): string {
    const scripts = Array.from(document.querySelectorAll('script[src]'));
    const found = scripts.map((item) => item.getAttribute('src') || '').find((src) => /assets\/index-[A-Za-z0-9_-]+\.js/.test(src));
    return found || '';
}

export function UpdateBanner() {
    const [fresh, setFresh] = useState(false);

    useEffect(() => {
        const mine = runningBundle();
        let alive = true;
        const check = async () => {
            try {
                const response = await fetch(`./index.html?cb=${Date.now()}`, { cache: 'no-store' });
                const html = await response.text();
                const match = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/);
                if (!alive || !match || !mine) return;
                if (!mine.includes(match[0])) setFresh(true);
            } catch (_problem) {
                /* الشبكة قطعت: مش مشكلة، هنحاول تاني بعد شوية */
            }
        };
        void check();
        const timer = window.setInterval(check, 5 * 60 * 1000);
        const onShow = () => {
            if (document.visibilityState === 'visible') void check();
        };
        document.addEventListener('visibilitychange', onShow);
        return () => {
            alive = false;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onShow);
        };
    }, []);

    if (!fresh) return null;
    return (
        <button type="button" className="ms-update-bar" onClick={() => window.location.reload()}>
            في نسخة جديدة من البرنامج — اضغط هنا للتحديث
        </button>
    );
}

/* كارت نسخة البرنامج: بيشتغل جوه تطبيق الأندرويد بس، وبيقارن نسخة التطبيق
   المثبتة بالنسخة اللي على السيرفر في version.json. لو فيه أحدث بيوري زر
   «نزّل وثبّت»، والتطبيق بيثبت النسخة الجديدة فوق القديمة من غير ما يمسح بياناته. */
type MsAppBridge = { versionCode: () => number; versionName: () => string; install: (url: string) => void };

function appBridge(): MsAppBridge | null {
    const host = window as unknown as { MsApp?: MsAppBridge };
    return host.MsApp && typeof host.MsApp.versionCode === 'function' ? host.MsApp : null;
}

export function UpdateCard({ lang }: { lang: 'ar' | 'en' }) {
    const ar = lang === 'ar';
    const [state, setState] = useState<'idle' | 'checking' | 'current' | 'fresh' | 'failed'>('idle');
    const [installed, setInstalled] = useState('');
    const [latest, setLatest] = useState('');
    const [apk, setApk] = useState('');

    const check = async () => {
        setState('checking');
        const bridge = appBridge();
        try {
            const info = (await (await fetch(`./version.json?cb=${Date.now()}`, { cache: 'no-store' })).json()) as {
                versionCode?: number;
                versionName?: string;
                apk?: string;
            };
            const serverCode = Number(info.versionCode || 0);
            setLatest(String(info.versionName || ''));
            setApk(String(info.apk || ''));
            if (!bridge) {
                setInstalled('');
                setState('current');
                return;
            }
            const mine = bridge.versionCode();
            setInstalled(bridge.versionName());
            setState(serverCode > mine ? 'fresh' : 'current');
        } catch (_problem) {
            setState('failed');
        }
    };

    const install = () => {
        const bridge = appBridge();
        if (!bridge || !apk) return;
        bridge.install(apk);
        setState('idle');
    };

    const note =
        state === 'current'
            ? ar
                ? `أنت على آخر نسخة${latest ? ` (${latest})` : ''}.`
                : `You are on the latest version${latest ? ` (${latest})` : ''}.`
            : state === 'fresh'
              ? ar
                  ? `فيه نسخة جديدة${latest ? ` (${latest})` : ''}. التحديث بينزّل ويثبت فوق القديم وبيحتفظ ببياناتك.`
                  : `A newer version is available${latest ? ` (${latest})` : ''}. It installs over the old one and keeps your data.`
              : state === 'failed'
                ? ar
                    ? 'معرفناش نتأكد دلوقتي. جرّب تاني بعد شوية.'
                    : 'Could not check right now. Try again in a little while.'
                : state === 'checking'
                  ? ar
                      ? 'بنتأكد…'
                      : 'Checking…'
                  : ar
                    ? 'اتأكد إن فيه نسخة أحدث، والتحديث بيحتفظ ببياناتك.'
                    : 'Check for a newer version. Updating keeps your data.';

    return (
        <div className="ms-update-card">
            <div className="ms-update-head">
                <b>{ar ? 'نسخة البرنامج' : 'App version'}</b>
                {installed ? <span className="ms-note">{ar ? `المثبتة: ${installed}` : `Installed: ${installed}`}</span> : null}
            </div>
            <p className="ms-note">{note}</p>
            <div className="ms-row-actions">
                {state === 'fresh' ? (
                    <button type="button" className="ms-btn ms-btn-primary" onClick={install}>
                        {ar ? 'نزّل وثبّت' : 'Download and install'}
                    </button>
                ) : null}
                <button type="button" className="ms-btn ms-btn-ghost" onClick={() => void check()} disabled={state === 'checking'}>
                    {ar ? 'اتأكد من التحديث' : 'Check for updates'}
                </button>
            </div>
        </div>
    );
}
