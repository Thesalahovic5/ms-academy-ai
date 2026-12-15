/* موادي — الملفات والصور اللي المالك بيرفعها بنفسه من موبايله،
   عشان الموظفين يشتغلوا منها كمرجع حقيقي. الملف بيتخزن في مخزن سوبابيز
   في فولدر باسم صاحبه، والقاعدة بتحتفظ بالاسم والنوع والحجم بس. */
import React, { useEffect, useRef, useState } from 'react';
import {
    DbError,
    Material,
    MATERIAL_ACCEPT,
    MATERIAL_LIMIT_BYTES,
    deleteMaterial,
    humanSize,
    listMaterials,
    materialLink,
    readSession,
    uploadMaterial,
} from './db';
import { Lang } from './shell';

const TYPE_LABEL: Record<string, { ar: string; en: string }> = {
    image: { ar: 'صورة', en: 'Image' },
    pdf: { ar: 'PDF', en: 'PDF' },
    doc: { ar: 'مستند', en: 'Document' },
    sheet: { ar: 'جدول', en: 'Sheet' },
    text: { ar: 'نص', en: 'Text' },
    other: { ar: 'ملف', en: 'File' },
};

function kindOf(mime: string): keyof typeof TYPE_LABEL {
    if (mime.startsWith('image/')) return 'image';
    if (mime === 'application/pdf') return 'pdf';
    if (/word|document/.test(mime)) return 'doc';
    if (/sheet|excel|csv/.test(mime)) return 'sheet';
    if (mime.startsWith('text/')) return 'text';
    return 'other';
}

export function MaterialsScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [rows, setRows] = useState<Material[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [busy, setBusy] = useState('');
    const [note, setNote] = useState('');
    const picker = useRef<HTMLInputElement | null>(null);

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        listMaterials()
            .then((list) => {
                setRows(list);
                setState('ready');
            })
            .catch((problem) => {
                setNote(problem instanceof DbError ? problem.message : 'مش قادر أقرا القاعدة.');
                setState('error');
            });
    };
    useEffect(load, [signedIn]);

    const pick = async (files: FileList | null) => {
        if (!files || !files.length) return;
        setNote('');
        const list = Array.from(files).slice(0, 10);
        for (const file of list) {
            setBusy(file.name);
            try {
                const row = await uploadMaterial(file);
                setRows((prev) => [row, ...prev]);
            } catch (problem) {
                setNote(problem instanceof DbError ? problem.message : 'الرفع ماحصلش. جرّب تاني.');
                break;
            }
        }
        setBusy('');
        if (picker.current) picker.current.value = '';
    };

    const remove = async (row: Material) => {
        setBusy(row.id);
        try {
            await deleteMaterial(row);
            setRows((prev) => prev.filter((item) => item.id !== row.id));
        } catch (_problem) {
            setNote(ar ? 'المسح ماحصلش. جرّب تاني.' : 'Delete failed. Try again.');
        }
        setBusy('');
    };

    const open = async (row: Material) => {
        try {
            const link = await materialLink(row);
            if (link) window.open(link, '_blank', 'noopener');
        } catch (_problem) {
            setNote(ar ? 'مش قادر أفتح الملف دلوقتي.' : 'Could not open the file.');
        }
    };

    if (!signedIn) {
        return (
            <div className="ms-page">
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? 'موادي' : 'My materials'}</h2>
                    </div>
                    <p className="ms-note">
                        {ar
                            ? 'محتاج تسجّل الدخول مرة واحدة من كارت الدخول اللي في الصفحة الرئيسية، وبعدها ترفع ملفاتك من هنا.'
                            : 'Sign in once from the card on the home screen, then upload your files here.'}
                    </p>
                </section>
            </div>
        );
    }

    return (
        <div className="ms-page">
            <section className="ms-card ms-materials">
                <div className="ms-card-head">
                    <h2>{ar ? 'موادي' : 'My materials'}</h2>
                    <span className="ms-card-sub">{ar ? 'ملفاتك اللي الموظفين بيشتغلوا منها' : 'Files your employees work from'}</span>
                </div>
                <p className="ms-note">
                    {ar
                        ? `ارفع صور ومستندات من موبايلك. كل ملف لحد ${humanSize(MATERIAL_LIMIT_BYTES)}، واللي ترفعه هنا بيبان لكل الموظفين كمرجع.`
                        : `Upload photos and documents from your phone. Up to ${humanSize(MATERIAL_LIMIT_BYTES)} each, and everything here is available to every employee as reference.`}
                </p>
                <div className="ms-row-actions">
                    <input
                        ref={picker}
                        type="file"
                        accept={MATERIAL_ACCEPT}
                        multiple
                        className="ms-file-input"
                        onChange={(event) => void pick(event.target.files)}
                    />
                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => picker.current?.click()} disabled={Boolean(busy)}>
                        {busy ? (ar ? 'بنرفع…' : 'Uploading…') : ar ? 'ارفع ملف' : 'Upload a file'}
                    </button>
                </div>
                {note ? <p className="ms-note ms-note-bad">{note}</p> : null}

                {state === 'loading' ? <p className="ms-note">{ar ? 'بنقرأ ملفاتك…' : 'Loading…'}</p> : null}

                {rows.length ? (
                    <div className="ms-ledger">
                        {rows.map((row) => (
                            <div className="ms-ledger-row" key={row.id}>
                                <span className="ms-ledger-kind is-in">{TYPE_LABEL[kindOf(row.mime)][ar ? 'ar' : 'en']}</span>
                                <span className="ms-ledger-main">
                                    <span className="ms-ledger-amount">{row.name}</span>
                                    <span className="ms-ledger-meta">{humanSize(row.size_bytes)}</span>
                                </span>
                                <span className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn-ghost" onClick={() => void open(row)}>
                                        {ar ? 'افتح' : 'Open'}
                                    </button>
                                    <button
                                        type="button"
                                        className="ms-btn ms-btn-ghost"
                                        onClick={() => void remove(row)}
                                        disabled={busy === row.id}
                                    >
                                        {ar ? 'امسح' : 'Delete'}
                                    </button>
                                </span>
                            </div>
                        ))}
                    </div>
                ) : state === 'ready' ? (
                    <div className="ms-empty">
                        <span className="ms-empty-icon" aria-hidden="true">▤</span>
                        <p className="ms-empty-title">{ar ? 'لسه مفيش ملفات' : 'No files yet'}</p>
                        <p className="ms-empty-note">
                            {ar
                                ? 'ارفع صورة صفحة من الكتاب أو ملف PDF، وبعدها اختاره وقت ما تطلب شغل من أي موظف.'
                                : 'Upload a page photo or a PDF, then pick it when you ask an employee for work.'}
                        </p>
                    </div>
                ) : null}
            </section>
        </div>
    );
}
