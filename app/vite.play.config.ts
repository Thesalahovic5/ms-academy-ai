import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/* بناء جانب الطالب لوحده: صفحة واحدة، من غير شاشات الموظفين */
export default defineConfig({
    base: './',
    plugins: [react()],
    resolve: {
        alias: {
            '@instinct/files': path.resolve(__dirname, 'src/instinct-shim.tsx'),
        },
    },
    build: {
        outDir: 'dist-play',
        emptyOutDir: true,
        assetsInlineLimit: 0,
        target: ['es2017', 'chrome61', 'safari11'],
        cssTarget: 'chrome61',
        rollupOptions: {
            input: path.resolve(__dirname, 'play.html'),
        },
    },
});
