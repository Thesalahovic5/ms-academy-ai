/* ورقة الملف: بتفتح ملف الشغلانة جوّه البرنامج نفسه — الطالب والمدرس لو امتحان،
   وإلا ملف واحد. من هنا يقدر يقرا أو ينزّل من غير ما يدور في مجلد التنزيلات. */
import React, { useEffect, useState } from 'react';
import { asTemplate, docHtml, examHtml, parseExam, TemplateId } from './examdoc';

export type JobFile = { key: string; label: string; name: string; html: string };

/* ملفات شغلانة واحدة. الامتحان بيطلع منه نسختين، وأي شغل تاني ملف واحد. */
export function jobFiles(content: string, template: TemplateId, fallbackTitle: string, jobId: string): JobFile[] {
    const text = String(content || '');
    if (!text.trim()) return [];
    const exam = parseExam(text);
    if (exam) {
        return [
            { key: 'student', label: 'ورقة الطالب', name: `${exam.title} - Student.html`, html: examHtml(exam, false, template) },
            { key: 'teacher', label: 'ورقة المدرس', name: `${exam.title} - Teacher.html`, html: examHtml(exam, true, template) },
        ];
    }
    return [{ key: 'single', label: 'الملف', name: `work-${String(jobId || '').slice(0, 8)}.html`, html: docHtml(fallbackTitle, text, template) }];
}

/* وقت قصير مقروء بالعربي: يوم/شهر، ساعة، والسنة بس لو مش السنة دي. */
export function whenText(iso: string, ar = true): string {
    const when = new Date(String(iso || ''));
    if (Number.isNaN(when.getTime())) return '';
    const locale = ar ? 'ar-EG' : 'en-GB';
    const sameYear = when.getFullYear() === new Date().getFullYear();
    const day = when.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'long',
        ...(sameYear ? {} : { year: 'numeric' }),
    });
    const time = when.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    return `${day}، ${time}`;
}

export const jobTitleOf = (content: string, request: string): string => {
    const exam = parseExam(String(content || ''));
    if (exam && exam.title) return exam.title;
    const line = String(request || '').replace(/\s+/g, ' ').trim();
    return line || 'ملف';
};

function save(name: string, html: string) {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
}

export function DocSheet({
    files,
    title,
    template,
    onClose,
}: {
    files: JobFile[];
    title: string;
    template?: TemplateId;
    onClose: () => void;
}) {
    const [tab, setTab] = useState(0);
    const file = files[tab] || files[0];

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    if (!file) return null;

    return (
        <div className="ms-sheet" role="dialog" aria-modal="true" aria-label={title}>
            <header className="ms-sheet-head">
                <button type="button" className="ms-sheet-close" onClick={onClose} aria-label="اقفل">
                    ✕
                </button>
                <p className="ms-sheet-title">{title}</p>
                <button type="button" className="ms-btn ms-btn-primary ms-sheet-save" onClick={() => save(file.name, file.html)}>
                    نزّل
                </button>
            </header>
            {files.length > 1 ? (
                <div className="ms-sheet-tabs" role="tablist">
                    {files.map((item, index) => (
                        <button
                            key={item.key}
                            type="button"
                            role="tab"
                            aria-selected={index === tab}
                            className={`ms-sheet-tab${index === tab ? ' is-on' : ''}`}
                            onClick={() => setTab(index)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            ) : null}
            <iframe className="ms-sheet-frame" title={title} srcDoc={file.html} sandbox="allow-same-origin" />
        </div>
    );
}

export const templateOf = (value: unknown): TemplateId => asTemplate(value);
