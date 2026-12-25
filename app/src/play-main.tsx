/* مدخل جانب الطالب لوحده: ملف أصغر بكتير عشان يفتح على موبايلات قديمة */
import { createRoot } from 'react-dom/client';
import './style.css';
import { PlayApp } from './play';

const host = document.getElementById('root');
if (host) {
    createRoot(host).render(<PlayApp />);
    requestAnimationFrame(() => document.getElementById('boot')?.remove());
}
