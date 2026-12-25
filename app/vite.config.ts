import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// التطبيق بيتبني بمسارات نسبية عشان يشتغل من أي مكان:
// GitHub Pages على /ms-academy-ai/ أو أي هوست ثابت تاني.
export default defineConfig({
    base: './',
    plugins: [react()],
    resolve: {
        alias: {
            '@instinct/files': path.resolve(__dirname, 'src/instinct-shim.tsx'),
        },
    },
    build: {
        outDir: 'dist',
        assetsInlineLimit: 0,
        /* متصفحات الموبايل القديمة (هواوي) لازم تفهم الملف، وإلا الصفحة تقف على شاشة البداية */
        target: ['es2017', 'chrome61', 'safari11'],
        cssTarget: 'chrome61',
    },
});
