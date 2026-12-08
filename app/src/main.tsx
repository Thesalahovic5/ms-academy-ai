import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileRouter } from '@instinct/files';
import { App } from './App';
import { UpdateBanner } from './updatecheck';
import './style.css';

createRoot(document.getElementById('root')!).render(
    <FileRouter>
        <App />
        <UpdateBanner />
    </FileRouter>,
);

/* شاشة البداية (اللوجو) بتتشال أول ما البرنامج يشتغل. */
requestAnimationFrame(() => document.getElementById('boot')?.remove());
