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
