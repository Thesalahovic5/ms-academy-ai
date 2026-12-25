/* مدخل جانب الطالب لوحده: ملف أصغر بكتير عشان يفتح على موبايلات قديمة */
import { createRoot } from 'react-dom/client';
import './style.css';
import { PlayApp } from './play';

/* التحديث الذاتي: الصفحة بتقارن نفسها بنسخة السيرفر، ولو فيه نسخة أحدث بتنزّلها لوحدها.
   كده مش محتاج حد يفتح لينك مخصوص عشان يشوف الجديد. */
const RELOAD_KEY = 'ms-self-update.v1';

function checkForUpdate() {
    try {
        fetch('./index.html?cb=' + Date.now(), { cache: 'no-store' })
            .then((response) => (response.ok ? response.text() : ''))
            .then((html) => {
                const match = /assets\/play-[A-Za-z0-9_-]+\.js/.exec(html);
                if (!match) return;
                const live = Array.prototype.map
                    .call(document.scripts, (node) => node.src || '')
                    .join('|');
                if (live.indexOf(match[0]) !== -1) return;
                try {
                    if (sessionStorage.getItem(RELOAD_KEY) === match[0]) return;
                    sessionStorage.setItem(RELOAD_KEY, match[0]);
                } catch (_problem) {
                    /* التخزين مقفول: بنعمل التحديث مرة واحدة بس في الجلسة دي */
                }
                window.location.replace(window.location.pathname + '?v=' + Date.now() + window.location.hash);
            })
            .catch(() => {
                /* مفيش نت أو السيرفر مش راضي: الصفحة شغالة عادي */
            });
    } catch (_problem) {
        /* أي مشكلة هنا ما توقفش الصفحة */
    }
}

const host = document.getElementById('root');
if (host) {
    createRoot(host).render(<PlayApp />);
    requestAnimationFrame(() => document.getElementById('boot')?.remove());
    window.setTimeout(checkForUpdate, 2500);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkForUpdate();
    });
}
