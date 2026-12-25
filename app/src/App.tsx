import React, { useEffect, useRef, useState } from 'react';
import { AppsAdminScreen } from './appsadmin';
import { WhatsAppScreen } from './whatsapp';
import { PlayApp } from './play';
import { StaffHome } from './tree';
import {
    Bullets,
    ButtonLink,
    Callout,
    ChoiceRow,
    FileButton,
    Group,
    Header,
    Link,
    Paragraph,
    Route,
    Routes,
    useFileContext,
    useLocalState,
    useWakeAgent,
} from '@instinct/files';
import { Dashboard, Director, EmployeesScreen, Office, Shell, Soon, pendingApprovals, useLang } from './shell';
import { ApprovalCenter, EducationStudio } from './screens';
import { BankScreen } from './bank';
import { SearchScreen } from './search';
import { GroupsScreen } from './groups';
import { DocumentsScreen } from './documents';
import { MaterialsScreen } from './materials';
import { GradingScreen } from './grading';
import { AnalyticsScreen } from './analytics';
import { AutomationScreen } from './automation';
import { FinanceScreen } from './finance';
import { StudentsScreen } from './students';
import { MaktabaScreen } from './maktaba';
import { TahdirScreen } from './tahdir';
import { ScheduleScreen } from './schedule';
import type { Lang } from './shell';
import { ASK_KIND_AR, Employee, EmployeeMessage, employeeById, employees, waitingOn } from './employees';
import { GRADES, gradeLabel } from './library';
import { DOCS, GRADES as MAKTABA_GRADES } from './maktabaData';
import { sortGrades, uniqueGrades } from './grades';
import { buildExam, unitNumbers } from './exam';
import { VOICE } from './voice';


const instinctNumber = '201276485386';

type LogEntry = { text: string; at: string };
type LogMap = Record<string, LogEntry[]>;

function whatsappHref(title: string, body: string) {
    const text = body.trim() ? `${title}: ${body.trim()}` : `${title}:`;
    return `https://wa.me/${instinctNumber}?text=${encodeURIComponent(text)}`;
}

function useRequestLog() {
    const [log, setLog, saved] = useLocalState('co-log.v1', {} as LogMap);
    const ready = Boolean(saved && saved.ready);
    const add = (id: string, entry: LogEntry) => {
        if (!ready) return;
        const current = log && typeof log === 'object' ? log : {};
        setLog({ ...current, [id]: [entry, ...(current[id] || [])].slice(0, 3) });
    };
    return { log: (log && typeof log === 'object' ? log : {}) as LogMap, add, ready };
}

function when(iso: string) {
    const date = new Date(iso);
    const now = new Date();
    const time = date.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
    if (date.toDateString() === now.toDateString()) return `النهاردة ${time}`;
    const yesterday = new Date(now.getTime() - 86400000);
    if (date.toDateString() === yesterday.toDateString()) return `امبارح ${time}`;
    return `${date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })} ${time}`;
}

function StatusChip({ waiting }: { waiting: boolean }) {
    return (
        <span className={waiting ? 'co-chip co-chip-wait' : 'co-chip co-chip-ready'}>
            {waiting ? 'مستني حاجة منك' : 'جاهز يشتغل'}
        </span>
    );
}

function VoicePlayer({ message }: { message: EmployeeMessage }) {
    const [state, setState] = useState<'idle' | 'playing' | 'unavailable'>('idle');
    const audioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        return () => {
            if (audioRef.current) audioRef.current.pause();
            try {
                window.speechSynthesis?.cancel();
            } catch (error) {
                /* nothing to stop */
            }
        };
    }, []);

    const stop = () => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        try {
            window.speechSynthesis?.cancel();
        } catch (error) {
            /* nothing to stop */
        }
        setState('idle');
    };

    const speakOnDevice = () => {
        try {
            const synth = window.speechSynthesis;
            if (!synth) {
                setState('unavailable');
                return;
            }
            const utter = new SpeechSynthesisUtterance(message.text);
            utter.lang = 'ar-EG';
            utter.rate = 0.98;
            utter.onend = () => setState('idle');
            utter.onerror = () => setState('unavailable');
            setState('playing');
            synth.speak(utter);
        } catch (error) {
            setState('unavailable');
        }
    };

    const play = () => {
        if (state === 'playing') {
            stop();
            return;
        }
        try {
            const src = VOICE[message.id];
            if (!src) {
                speakOnDevice();
                return;
            }
            const audio = new Audio(src);
            audioRef.current = audio;
            audio.onended = () => setState('idle');
            audio.onerror = () => {
                audioRef.current = null;
                speakOnDevice();
            };
            const started = audio.play();
            if (started && typeof started.then === 'function') {
                started.then(() => setState('playing')).catch(() => {
                    audioRef.current = null;
                    speakOnDevice();
                });
            } else {
                setState('playing');
            }
        } catch (error) {
            speakOnDevice();
        }
    };

    return (
        <span className="co-voice">
            <FileButton variant="secondary" compact pill onClick={play}>
                {state === 'playing' ? 'وقف الصوت' : 'اسمع الرسالة'}
            </FileButton>
            {state === 'unavailable' ? (
                <span className="co-voice-note">الصوت مش متاح على الجهاز ده، والكلام مكتوب.</span>
            ) : null}
        </span>
    );
}

function RelayButton({ employee, message }: { employee: Employee; message: EmployeeMessage }) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const done = wake.status === 'accepted';
    const failed = ['forbidden', 'invalid', 'conflict', 'unavailable'].includes(wake.status);

    if (!message.ask) return null;

    const content = {
        type: 'employee.message',
        employee: { number: employee.number, id: employee.id, name: employee.name },
        message: { id: message.id, script: message.text },
        ask: message.ask,
        reply: 'whatsapp',
        sentAt: new Date().toISOString(),
    };

    if (!isOwnerUser) {
        return (
            <ButtonLink href={whatsappHref(`رسالة من ${employee.name}`, message.text)} variant="ghost" compact>
                ابعتها على واتساب
            </ButtonLink>
        );
    }

    return (
        <span className="co-relay">
            <FileButton
                variant="ghost"
                compact
                states={{
                    idle: { label: 'وصّل الرسالة' },
                    sending: { label: 'بيبعت' },
                    sent: { label: 'وصلت', variant: 'active' },
                }}
                state={wake.busy ? 'sending' : done ? 'sent' : 'idle'}
                onClick={() => {
                    if (!wake.busy && !done) void wake.wakeAgent({ content });
                }}
            />
            {done ? <span className="co-relay-note">هتوصلك على واتساب.</span> : null}
            {failed ? <span className="co-relay-note">{wake.message || 'ماراحتش، جرب تاني.'}</span> : null}
        </span>
    );
}

function MessageBubble({ employee, message }: { employee: Employee; message: EmployeeMessage }) {
    return (
        <div className="co-msg">
            <div className="co-msg-top">
                <span className="co-badge co-badge-sm" aria-hidden="true">
                    {employee.number}
                </span>
                <span className="co-msg-who">{employee.name}</span>
            </div>
            <p className="co-msg-text">{message.text}</p>
            <div className="co-msg-actions">
                <VoicePlayer message={message} />
                <RelayButton employee={employee} message={message} />
            </div>
            {message.ask ? (
                <p className="co-msg-ask">
                    <span className="co-msg-ask-label">محتاج منك:</span> {message.ask.need}
                    <span className="co-msg-kind">{ASK_KIND_AR[message.ask.kind]}</span>
                </p>
            ) : null}
            {message.ask && message.ask.detail ? <p className="co-msg-detail">{message.ask.detail}</p> : null}
        </div>
    );
}

function AskBox({
    employee,
    text,
    setText,
    meta,
    onAccepted,
    onReset,
}: {
    employee: Employee;
    text: string;
    setText: (value: string) => void;
    meta?: Record<string, unknown>;
    onAccepted: (entry: LogEntry) => void;
    onReset: () => void;
}) {
    const { isOwnerUser } = useFileContext();
    const wake = useWakeAgent();
    const pending = useRef('');

    const accepted = wake.status === 'accepted';
    const finished = ['forbidden', 'invalid', 'conflict', 'unavailable'].includes(wake.status);
    const unsure = wake.status === 'unknown' || wake.status === 'rate_limited';
    const canRetry = Boolean(wake.canRetry) && (wake.retryAfterMs || 0) <= 0;

    useEffect(() => {
        if (accepted && pending.current) {
            onAccepted({ text: pending.current, at: new Date().toISOString() });
            pending.current = '';
        }
    }, [accepted]);

    const send = () => {
        const request = text.trim();
        if (!request) return;
        pending.current = request;
        void wake.wakeAgent({
            content: {
                type: 'company.request',
                employee: { number: employee.number, id: employee.id, name: employee.name, duty: employee.duty },
                request,
                summary: `${employee.name}: ${request}`,
                ...(meta ? { library: meta } : {}),
                reply: 'whatsapp',
                sentAt: new Date().toISOString(),
            },
        });
    };

    const state = wake.busy
        ? 'sending'
        : accepted
          ? 'sent'
          : canRetry
            ? 'retry'
            : text.trim()
              ? 'ready'
              : 'empty';

    const message = accepted
        ? 'الطلب وصل. الشغل هيوصلك على واتساب.'
        : finished
          ? wake.message || 'الطلب ماراحش. جرب تاني أو ابعته على واتساب.'
          : unsure
            ? 'مش متأكد إن الطلب وصل. جرب تاني قبل ما تكتب طلب جديد.'
            : '';

    return (
        <div className="co-ask">
            <label className="co-ask-label" htmlFor={`co-ask-${employee.id}`}>
                اكتب طلبك
            </label>
            <textarea
                id={`co-ask-${employee.id}`}
                className="co-ask-input"
                value={text}
                maxLength={400}
                rows={3}
                placeholder={employee.examples[0]}
                onChange={(event) => setText(event.target.value)}
                disabled={accepted}
            />
            <div className="co-chips">
                {employee.examples.map((example) => (
                    <FileButton key={example} variant="secondary" compact pill onClick={() => setText(example)}>
                        {example}
                    </FileButton>
                ))}
            </div>
            {isOwnerUser ? (
                <div className="co-ask-actions">
                    <FileButton
                        variant="primary"
                        states={{
                            empty: { label: 'ابعت الطلب', variant: 'disabled' },
                            ready: { label: 'ابعت الطلب' },
                            sending: { label: 'بيبعت' },
                            sent: { label: 'الطلب وصل', variant: 'active' },
                            retry: { label: 'جرب تاني' },
                        }}
                        state={state}
                        onClick={() => {
                            if (canRetry) {
                                void wake.retry();
                                return;
                            }
                            send();
                        }}
                    />
                    {accepted || finished ? (
                        <FileButton variant="ghost" compact onClick={onReset}>
                            طلب جديد
                        </FileButton>
                    ) : null}
                    <span className="co-ask-hint">الطلب بيروح للمساعد بتاعك على واتساب.</span>
                </div>
            ) : (
                <Callout title="الإرسال من موبايل مستر محمد" tone="note">
                    الطلب بيتبعت من حساب مستر محمد على واتساب. لو الزرار مش ظاهر، ابعت طلبك من اللينك اللي تحت.
                </Callout>
            )}
            <p className="co-ask-alt">
                <ButtonLink href={whatsappHref(`طلب (${employee.name})`, text)} variant="secondary" compact pill>
                    أو ابعته على واتساب
                </ButtonLink>
            </p>
            <p className="co-ask-status" role="status">
                {message}
            </p>
        </div>
    );
}

const DOC_CATS = ['امتحانات', 'مراجعات', 'ملخصات وأوراق', 'مراجع', 'فيديوهات'];
const DOC_GRADE_ORDER = uniqueGrades(DOCS.map((doc) => doc.grade));

function PaperView({
    paper,
    onClose,
    onSend,
}: {
    paper: { html: string; total: number; label: string };
    onClose: () => void;
    onSend: () => void;
}) {
    return (
        <div className="co-paper-wrap">
            <div className="co-paper-bar">
                <span className="co-paper-meta">
                    {paper.label} · {paper.total} درجة
                </span>
                <span className="co-chips">
                    <FileButton variant="primary" compact onClick={onSend}>
                        ابعتهولي PDF
                    </FileButton>
                    <FileButton variant="ghost" compact onClick={onClose}>
                        اقفل
                    </FileButton>
                </span>
            </div>
            <p className="co-build-note">الورقة جوه الصندوق ده، اسحب جوهه تشوف باقي الأسئلة.</p>
            <div className="co-paper" dir="ltr" dangerouslySetInnerHTML={{ __html: paper.html }} />
        </div>
    );
}

function LibraryScreen() {
    const employee = employeeById('exams') as Employee;
    const [gradeKey, setGradeKey] = useState('bac2');
    const [from, setFrom] = useState(1);
    const [to, setTo] = useState(3);
    const [model, setModel] = useState(0);
    const [showAns, setShowAns] = useState(false);
    const [paper, setPaper] = useState<{ html: string; total: number; label: string } | null>(null);
    const [draft, setDraft] = useState('');
    const [askKey, setAskKey] = useState(0);

    const [docGrade, setDocGrade] = useState('الكل');
    const [docCat, setDocCat] = useState('الكل');

    const bank = sortGrades(MAKTABA_GRADES);
    const grade = bank.find((item) => item.key === gradeKey) || bank[0];
    const units = unitNumbers(gradeKey);
    const maxUnit = units.length ? units[units.length - 1] : 1;

    const docs = DOCS.filter(
        (doc) => (docGrade === 'الكل' || doc.grade === docGrade) && (docCat === 'الكل' || doc.cat === docCat),
    );

    const pickGrade = (key: string) => {
        setGradeKey(key);
        setFrom(1);
        const next = unitNumbers(key);
        setTo(Math.min(3, next.length ? next[next.length - 1] : 1));
        setPaper(null);
    };

    const make = () => {
        const lo = Math.min(from, to);
        const hi = Math.max(from, to);
        const out = buildExam({ type: 'امتحان', grade: grade.grade, units: [lo, hi] }, showAns, model);
        const label = `امتحان ${gradeLabel(grade.grade)} · ${
            lo === hi ? `يونت ${lo}` : `يونت ${lo} لـ ${hi}`
        } · نموذج ${['A', 'B', 'C'][model]}${showAns ? ' بالإجابات' : ''}`;
        setPaper({ html: out.html, total: out.total, label });
        setDraft(`${label} (${out.total} درجة)، ابعتهولي PDF جاهز للطبع.`);
        setAskKey((value) => value + 1);
        requestAnimationFrame(() => {
            document.getElementById('co-paper-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    };

    return (
        <div className="ms-page">
            <header className="ms-page-head ms-factory-head">
                <h1>مصنع الامتحانات</h1>
                <p>
                    {`${DOCS.length} ملف في مكتبتك و${MAKTABA_GRADES.length} صفوف و${MAKTABA_GRADES.reduce(
                        (sum, item) => sum + item.units.length,
                        0,
                    )} يونت في بنك الأسئلة. اختار الصف والوحدات، والورقة بتتولد هنا في الصفحة على طول، من غير نت.`}
                </p>
                <div className="ms-row-actions">
                    <Link to="/maktaba" className="ms-btn ms-btn-primary">
                        مكتبتي — تصفح الملفات
                    </Link>
                    <Link to="/emp/exams" className="ms-btn ms-btn-ghost">
                        مكتب موظف المكتبة
                    </Link>
                    <Link to="/studio" className="ms-btn ms-btn-ghost">
                        استوديو التعليم
                    </Link>
                </div>
            </header>

            <div className="ms-stats">
                <div className="ms-stat ms-tone-blue">
                    <span className="ms-stat-value">{String(DOCS.length)}</span>
                    <span className="ms-stat-label">ملف في المكتبة</span>
                </div>
                <div className="ms-stat ms-tone-violet">
                    <span className="ms-stat-value">{String(MAKTABA_GRADES.length)}</span>
                    <span className="ms-stat-label">صفوف في البنك</span>
                </div>
                <div className="ms-stat ms-tone-cyan">
                    <span className="ms-stat-value">
                        {String(MAKTABA_GRADES.reduce((sum, item) => sum + item.units.length, 0))}
                    </span>
                    <span className="ms-stat-label">يونت جاهزة</span>
                </div>
            </div>

            <div className="ms-panel">
            <Group label="اعمل امتحان دلوقتي" heading>
                <div className="co-build">
                    <div className="co-field">
                        <span className="co-field-label">الصف</span>
                        <div className="co-chips">
                            {bank.map((item) => (
                                <FileButton
                                    key={item.key}
                                    variant="secondary"
                                    compact
                                    pill
                                    selected={item.key === gradeKey}
                                    onClick={() => pickGrade(item.key)}
                                >
                                    {gradeLabel(item.grade)}
                                </FileButton>
                            ))}
                        </div>
                    </div>
                    <div className="co-field">
                        <span className="co-field-label">من يونت</span>
                        <div className="co-chips">
                            {units.map((value) => (
                                <FileButton
                                    key={`from-${value}`}
                                    variant="secondary"
                                    compact
                                    selected={from === value}
                                    onClick={() => setFrom(value)}
                                >
                                    {value}
                                </FileButton>
                            ))}
                        </div>
                    </div>
                    <div className="co-field">
                        <span className="co-field-label">لـ يونت</span>
                        <div className="co-chips">
                            {units.map((value) => (
                                <FileButton
                                    key={`to-${value}`}
                                    variant="secondary"
                                    compact
                                    selected={to === value}
                                    onClick={() => setTo(value)}
                                >
                                    {value}
                                </FileButton>
                            ))}
                        </div>
                    </div>
                    <div className="co-field">
                        <span className="co-field-label">النموذج</span>
                        <div className="co-chips">
                            {['A', 'B', 'C'].map((label, index) => (
                                <FileButton
                                    key={label}
                                    variant="secondary"
                                    compact
                                    selected={model === index}
                                    onClick={() => setModel(index)}
                                >
                                    {`نموذج ${label}`}
                                </FileButton>
                            ))}
                        </div>
                    </div>
                    <div className="co-field">
                        <span className="co-field-label">النسخة</span>
                        <div className="co-chips">
                            <FileButton
                                variant="secondary"
                                compact
                                selected={!showAns}
                                onClick={() => setShowAns(false)}
                            >
                                نسخة الطالب
                            </FileButton>
                            <FileButton
                                variant="secondary"
                                compact
                                selected={showAns}
                                onClick={() => setShowAns(true)}
                            >
                                بالإجابات
                            </FileButton>
                        </div>
                    </div>
                    <div className="co-build-actions">
                        <FileButton variant="primary" onClick={make}>
                            اعمل الامتحان
                        </FileButton>
                        <span className="co-build-note">
                            {`${gradeLabel(grade.grade)} · ${units.length} وحدات · من بنك أسئلتك`}
                        </span>
                    </div>
                </div>
            </Group>
            </div>

            <div id="co-paper-anchor" />
            {paper ? (
                <Group label="الامتحان" heading>
                    <PaperView
                        paper={paper}
                        onClose={() => setPaper(null)}
                        onSend={() => {
                            document.getElementById('co-send')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                    />
                    <p className="co-build-note">
                        الورقة دي اتولدت من بنك أسئلتك جوه الصفحة. لو عايزها PDF جاهز للطبع، ابعتهالي من هنا.
                    </p>
                    <div id="co-send" />
                    <AskBox
                        key={askKey}
                        employee={employee}
                        text={draft}
                        setText={setDraft}
                        meta={{
                            type: 'library.exam',
                            params: {
                                gradeKey: grade.key,
                                units: [Math.min(from, to), Math.max(from, to)],
                                model,
                                showAns,
                            },
                        }}
                        onAccepted={() => undefined}
                        onReset={() => {
                            setAskKey((value) => value + 1);
                            setDraft('');
                        }}
                    />
                </Group>
            ) : null}

            <Group label={`مكتبتك: ${DOCS.length} ملف`} heading>
                <div className="co-chips co-lib-filter">
                    <FileButton
                        variant="secondary"
                        compact
                        pill
                        selected={docGrade === 'الكل'}
                        onClick={() => setDocGrade('الكل')}
                    >
                        كل الصفوف
                    </FileButton>
                    {DOC_GRADE_ORDER.map((value) => (
                        <FileButton
                            key={value}
                            variant="secondary"
                            compact
                            pill
                            selected={docGrade === value}
                            onClick={() => setDocGrade(value)}
                        >
                            {gradeLabel(value)}
                        </FileButton>
                    ))}
                </div>
                <div className="co-chips co-lib-filter">
                    <FileButton
                        variant="secondary"
                        compact
                        pill
                        selected={docCat === 'الكل'}
                        onClick={() => setDocCat('الكل')}
                    >
                        كل الأنواع
                    </FileButton>
                    {DOC_CATS.filter((value) => DOCS.some((doc) => doc.cat === value)).map((value) => (
                        <FileButton
                            key={value}
                            variant="secondary"
                            compact
                            pill
                            selected={docCat === value}
                            onClick={() => setDocCat(value)}
                        >
                            {`${value} ${DOCS.filter((doc) => doc.cat === value).length}`}
                        </FileButton>
                    ))}
                </div>
                <p className="co-lib-count">
                    {`${docs.length} ملف`}
                    {docGrade !== 'الكل' ? ` في ${gradeLabel(docGrade)}` : ''}
                    {docCat !== 'الكل' ? ` · ${docCat}` : ''}
                </p>
                <p className="co-build-note">القايمة جوه الصندوق ده، اسحب جوهه تشوف باقي الملفات.</p>
                <div className="co-lib-list ms-scroll">
                    {docs.map((doc) => (
                        <div className="co-lib-row" key={doc.id}>
                            <span className="co-lib-main">
                                <span className="co-lib-name">{doc.name}</span>
                                <span className="co-lib-meta">
                                    {doc.grade ? gradeLabel(doc.grade) : 'لكل الصفوف'} · {doc.cat || 'ملف'}
                                    {doc.pages ? ` · ${doc.pages} صفحة` : ''}
                                </span>
                            </span>
                            {doc.link ? (
                                <ButtonLink href={doc.link} variant="secondary" compact>
                                    افتح
                                </ButtonLink>
                            ) : null}
                        </div>
                    ))}
                </div>
                {docs.length === 0 ? <Paragraph>مفيش ملفات بالفلتر ده.</Paragraph> : null}
            </Group>
            <Callout title="المكتبة دي نسخة من مكتبتك" tone="note">
                {`${DOCS.length} ملف و${MAKTABA_GRADES.length} بنوك أسئلة، من التصدير اللي وصلك من صاحب المكتبة. الامتحانات بتتولد من نفس البنك ده جوه الصفحة، من غير نت.`}
            </Callout>
        </div>
    );
}

function Room({ employee, log, add }: { employee: Employee; log: LogMap; add: (id: string, entry: LogEntry) => void }) {
    const [draft, setDraft] = useState('');
    const [askKey, setAskKey] = useState(0);
    const entries = log[employee.id] || [];
    const waiting = waitingOn(employee);

    return (
        <>
            <div className="co-back">
                <Link className="file-button is-compact" data-variant="secondary" to="/">
                    رجوع للشركة
                </Link>
            </div>
            <Header title={employee.name} fact={employee.duty} />
            <p className="co-room-status">
                <StatusChip waiting={waiting} />
            </p>
            <Group label="رسايل الموظف" heading>
                <div className="co-thread">
                    {employee.messages.map((message) => (
                        <MessageBubble key={message.id} employee={employee} message={message} />
                    ))}
                </div>
            </Group>
            <Group label="اطلب منه" heading>
                <AskBox
                    key={askKey}
                    employee={employee}
                    text={draft}
                    setText={setDraft}
                    onAccepted={(entry) => add(employee.id, entry)}
                    onReset={() => {
                        setAskKey((value) => value + 1);
                        setDraft('');
                    }}
                />
            </Group>
            {employee.id === 'library' ? (
                <Group label="مكتبتك" heading>
                    <Paragraph>
                        {`${DOCS.length} ملف في مكتبتك: امتحانات ومراجعات وملخصات وفيديوهات، مرتبة بالصف. تقدر تفتحها من هنا أو تطلب جديد بالصف والوحدات.`}
                    </Paragraph>
                    <p className="co-lib-open">
                        <Link className="file-button" data-variant="primary" to="/library">
                            افتح المكتبة
                        </Link>
                    </p>
                </Group>
            ) : null}
            <Group label="شغله إيه" heading>
                <Bullets items={employee.does} />
            </Group>
            <Group label="محتاج منك إيه" heading>
                <Paragraph>{employee.needs}</Paragraph>
            </Group>
            <Group label="الطلبات اللي بعتها" heading>
                {entries.length ? (
                    <div className="co-log">
                        {entries.map((entry) => (
                            <div className="co-log-row" key={entry.at}>
                                <span className="co-log-text">{entry.text}</span>
                                <span className="co-log-time">{when(entry.at)}</span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <Paragraph>لسه مبعتش طلبات للموظف ده من الموبايل ده.</Paragraph>
                )}
            </Group>
        </>
    );
}

export function App() {
    const { log, add } = useRequestLog();
    const { lang, setLang } = useLang();
    const pending = pendingApprovals().length;
    /* جانب الطالب بيفتح من غير تسجيل ومن غير شريط الموظفين: صفحة لوحدها بتصميم البرنامج. */
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/play')) return <PlayApp />;
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#/staff')) return <StaffHome lang={lang} />;
    return (
        <Shell lang={lang} setLang={setLang} pending={pending}>
            <Routes>
                <Route path="/" element={<Dashboard lang={lang} log={log} />} />
                <Route path="/employees" element={<EmployeesScreen lang={lang} />} />
                <Route path="/director" element={<Director lang={lang} log={log} />} />
                <Route path="/approvals" element={<ApprovalCenter lang={lang} />} />
                <Route path="/bank" element={<BankScreen lang={lang} />} />
                <Route path="/search" element={<SearchScreen lang={lang} />} />
                <Route path="/studio" element={<EducationStudio lang={lang} />} />
                <Route path="/finance" element={<FinanceScreen lang={lang} />} />
                <Route path="/schedule" element={<ScheduleScreen lang={lang} />} />
                <Route path="/library" element={<LibraryScreen />} />
                <Route path="/students" element={<StudentsScreen lang={lang} />} />
                <Route path="/groups" element={<GroupsScreen lang={lang} />} />
                <Route path="/documents" element={<DocumentsScreen lang={lang} />} />
                <Route path="/materials" element={<MaterialsScreen lang={lang} />} />
                <Route path="/grading" element={<GradingScreen lang={lang} />} />
                <Route path="/analytics" element={<AnalyticsScreen lang={lang} />} />
                <Route path="/automation" element={<AutomationScreen lang={lang} />} />
                <Route path="/whatsapp" element={<WhatsAppScreen lang={lang} />} />
                <Route path="/maktaba" element={<MaktabaScreen lang={lang} />} />
                <Route path="/tahdir" element={<TahdirScreen lang={lang} />} />
                <Route path="/soon/:section" element={<SoonScreen lang={lang} />} />
                {employees.map((employee) => (
                    <Route
                        key={employee.id}
                        path={`/emp/${employee.id}`}
                        element={
                            employee.id === 'apps' ? (
                                <AppsAdminScreen lang={lang} />
                            ) : (
                                <Office employee={employee} lang={lang} log={log} add={add} />
                            )
                        }
                    />
                ))}
            </Routes>
        </Shell>
    );
}

function SoonScreen({ lang }: { lang: Lang }) {
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const key = path.split('/').filter(Boolean).pop() || 'education-studio';
    const map: Record<string, string> = {
        'education-studio': 'education',
        'grammar-lab': 'grammar',
        vocabulary: 'vocab',
        creative: 'creative',
        video: 'video',
        students: 'students',
        analytics: 'analytics',
        marketing: 'marketing',
    };
    return <Soon lang={lang} titleKey={map[key] || 'education'} />;
}
