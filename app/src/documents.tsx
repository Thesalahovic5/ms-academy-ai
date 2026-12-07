/* مركز المستندات — كل ملف نهائي اتعمل فعلًا في القاعدة، بحالته وحالة تسليمه.
   مفيش مستند وهمي: لو القاعدة فاضية أو مفيش دخول، بيقول كده. */

import React, { useEffect, useState } from 'react';
import { DbError, DocRow, DeliveryRow, listDeliveries, listFinalDocs, readSession } from './db';
import { docHtml, examHtml, parseExam } from './examdoc';
import { Lang } from './shell';
import { Link } from '@instinct/files';

const STATUS_AR: Record<string, string> = {
    ready_for_approval: 'مستني موافقتك',
    approved: 'معتمد',
    rejected: 'مرفوض',
    failed: 'فشل',
    running: 'شغال',
    queued: 'في الطابور',
    planned: 'متخطط',
};

function save(name: string, text: string, type: string) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
}

export function DocumentsScreen({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const signedIn = Boolean(readSession());
    const [docs, setDocs] = useState<DocRow[]>([]);
    const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
    const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [note, setNote] = useState('');

    const load = () => {
        if (!signedIn) return;
        setState('loading');
        setNote('');
        Promise.all([listFinalDocs(), listDeliveries().catch(() => [] as DeliveryRow[])])
            .then(([list, sent]) => {
                setDocs(list);
                setDeliveries(sent);
                setState('ready');
            })
            .catch((problem) => {
                setNote(problem instanceof DbError ? problem.message : 'مش قادر أقرا القاعدة.');
                setState('error');
            });
    };
    useEffect(load, [signedIn]);

    /* حالة التسليم بتتكلم بصراحة: «اتبعت» بس لما الرسالة تخرج فعلًا برقم رسالة من المزوّد.
       الملف اللي اتجهز ولسه ماطلعش اسمه «مستني الإرسال»، ومش بنقول اتبعت لمجرد إنه اتحوّل PDF. */
    const STATUS_TEXT: Record<string, { ar: string; en: string }> = {
        requested: { ar: 'مطلوب — مستني الجسر يجهزه', en: 'requested — waiting for the bridge to prepare it' },
        ready_to_send: { ar: 'اتجهز ومستني الإرسال على واتساب', en: 'prepared, waiting for the WhatsApp send' },
        sent: { ar: 'اتبعت على واتساب', en: 'sent to WhatsApp' },
        failed: { ar: 'التسليم فشل', en: 'delivery failed' },
    };

    const deliveryOf = (jobId: string) => {
        const own = deliveries.filter((item) => item.job_id === jobId);
        if (!own.length) return ar ? 'لسه ماتطلبش تسليمه' : 'delivery not requested';
        if (own.some((item) => item.status === 'failed')) return ar ? 'التسليم فشل' : 'delivery failed';
        if (own.every((item) => item.status === 'sent')) return ar ? 'اتبعت على واتساب' : 'sent to WhatsApp';
        if (own.some((item) => item.status === 'ready_to_send')) return ar ? 'اتجهز ومستني الإرسال على واتساب' : 'prepared, waiting for the WhatsApp send';
        return ar ? 'التسليم مطلوب (لسه ماتبعتش)' : 'delivery requested (not sent yet)';
    };

    const deliveryRows = (jobId: string) => deliveries.filter((item) => item.job_id === jobId);

    return (
        <div className="ms-page">
            <header className="ms-page-head">
                <h1>{ar ? 'مركز المستندات' : 'Document centre'}</h1>
                <p>
                    {ar
                        ? 'كل ملف نهائي أنتجه الموظفين فعلًا، بحالته وحالة تسليمه على الواتساب. تنزّله تاني في أي وقت.'
                        : 'Every final file the employees actually produced, with its status and WhatsApp delivery state. Download again any time.'}
                </p>
            </header>

            {!signedIn ? (
                <section className="ms-card">
                    <p className="ms-note">
                        {ar ? 'سجّل الدخول من صفحة ' : 'Sign in from the '}
                        <Link to="/students" className="ms-link">{ar ? 'الطلاب' : 'students page'}</Link>
                        {ar ? ' عشان تشوف المستندات المحفوظة.' : ' to see saved documents.'}
                    </p>
                </section>
            ) : (
                <section className="ms-card">
                    <div className="ms-card-head">
                        <h2>{ar ? `المستندات (${docs.length})` : `Documents (${docs.length})`}</h2>
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={load} disabled={state === 'loading'}>
                            {ar ? 'حدّث' : 'Refresh'}
                        </button>
                    </div>
                    {note ? <p className="ms-note ms-note-bad">{note}</p> : null}
                    {state === 'ready' && !docs.length ? <p className="ms-note">{ar ? 'مفيش ملفات نهائية لسه.' : 'No final files yet.'}</p> : null}
                    <div className="ms-bank-list">
                        {docs.map((doc) => {
                            const exam = parseExam(doc.content);
                            return (
                                <article className="ms-bank-item" key={doc.id}>
                                    <div className="ms-bank-top">
                                        <span className="ms-bank-q">{exam ? exam.title : doc.request.slice(0, 80) || (ar ? 'ملف' : 'File')}</span>
                                        <span className="ms-kind">{STATUS_AR[doc.jobStatus] || doc.jobStatus}</span>
                                    </div>
                                    <p className="ms-bank-unit">
                                        {new Date(doc.created_at).toLocaleString('ar-EG')} · {deliveryOf(doc.job_id)}
                                    </p>
                                    {deliveryRows(doc.job_id).length ? (
                                        <div className="ms-delivery">
                                            {deliveryRows(doc.job_id).map((row) => (
                                                <div className="ms-delivery-row" key={row.id}>
                                                    <span className="ms-delivery-file">{row.file_name}</span>
                                                    <span className={`ms-delivery-state is-${row.status}`}>
                                                        {STATUS_TEXT[row.status] ? STATUS_TEXT[row.status][ar ? 'ar' : 'en'] : row.status}
                                                    </span>
                                                    {row.status === 'sent' && row.sent_at ? (
                                                        <span className="ms-delivery-meta">{new Date(row.sent_at).toLocaleString('ar-EG')}</span>
                                                    ) : null}
                                                    {row.status === 'failed' && row.error ? <span className="ms-delivery-meta">{row.error}</span> : null}
                                                </div>
                                            ))}
                                        </div>
                                    ) : null}
                                    <div className="ms-row-actions">
                                        {exam ? (
                                            <>
                                                <button type="button" className="ms-btn ms-btn-ghost" onClick={() => save(`${exam.title} - Student.html`, examHtml(exam, false), 'text/html;charset=utf-8')}>
                                                    {ar ? 'نسخة الطالب' : 'Student copy'}
                                                </button>
                                                <button type="button" className="ms-btn ms-btn-ghost" onClick={() => save(`${exam.title} - Teacher.html`, examHtml(exam, true), 'text/html;charset=utf-8')}>
                                                    {ar ? 'نسخة المدرس' : 'Teacher copy'}
                                                </button>
                                            </>
                                        ) : (
                                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => save(`work-${doc.job_id.slice(0, 8)}.html`, docHtml('', doc.content), 'text/html;charset=utf-8')}>
                                                {ar ? 'نزّل الملف' : 'Download'}
                                            </button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            )}

            <section className="ms-card">
                <p className="ms-note">
                    {ar
                        ? 'ملفات مكتبتك الأصلية (الامتحانات والمذكرات على درايف) في صفحة مكتبتي، مش هنا.'
                        : 'Your original library files (exams and notes on Drive) are on the My library page, not here.'}
                </p>
            </section>
        </div>
    );
}
