/* تصحيح ورقة مصوّرة — الطريقة اللي بيصحح بيها فعلًا: بيصوّر الورقة بالموبايل.
   الخطوات:
   1) صورة (أو أكتر) للورقة → البرنامج بيقرا الأسئلة والاختيارات وإجابة الطالب.
   2) البرنامج بيحلّ الأسئلة بنفسه ويوريه المفتاح مرة واحدة، وأي سؤال مش متأكد منه
      بيتعلّم بالأحمر، وهو يصلّحه ويأكده. المفتاح بيتحفظ للورقة دي ومش بيتأكد تاني.
   3) التصحيح نفسه بيتحسب في الكود (مش في الموديل)، والورقة بتطلع بشكلها الثابت:
      ✓ أو ✗ جنب كل سؤال، إجابة الطالب بالأحمر، الصح جنبها لو غلط،
      وسطر أحمر قصير بيقول ليه غلط، وصندوق الدرجة. مفيش كلام للمدرس على الورقة.
   أي حاجة الصورة مش واضحة فيها بتتعلّم «مش واضح» ومبتتخمّنش. */

import React, { useMemo, useRef, useState } from 'react';
import { Lang } from './shell';
import { addGrade, callFunction, listStudents, PaperKeyRow, readPaperKey, savePaperKey, Student } from './db';
import { ExamData, ExamQ, GradeMark, gradedHtml } from './examdoc';
import { sameAnswer, splitAnswer } from './answers';

type ReadQ = { n: number; text: string; options: string[]; answers: string[]; readable: boolean };
type KeyEntry = { n: number; answers: string[]; confident: boolean };
type PageRead = { title: string; questions: ReadQ[]; notes: string };

/* بنصغّر الصورة قبل ما تروح للموديل: أسرع، وأرخص، وواضحة زي ما هي. */
async function shrink(file: File): Promise<{ data: string; mime: string }> {
    const bitmap = await createImageBitmap(file);
    const max = 1600;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('image');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.72);
    return { data: url.replace(/^data:[^,]*,/, ''), mime: 'image/jpeg' };
}

/* نفس الورقة = نفس الأسئلة. بنعمل بصمة من نص الأسئلة، والمفتاح بيتحفظ عليها. */
function paperKeyOf(questions: ReadQ[]): string {
    const text = questions.map((item) => String(item.text || '').replace(/\s+/g, ' ').trim().slice(0, 90)).join('|');
    let hash = 5381;
    for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
    return `p${(hash >>> 0).toString(36)}-${text.length.toString(36)}`;
}

function mergeQuestions(pages: PageRead[]): ReadQ[] {
    const map = new Map<number, ReadQ>();
    pages.forEach((page) => {
        page.questions.forEach((item) => {
            if (!Number.isFinite(item.n) || item.n <= 0) return;
            if (!map.has(item.n)) map.set(item.n, item);
        });
    });
    return [...map.values()].sort((a, b) => a.n - b.n);
}

/* عنوان الورقة من الصفحة، من غير أي اسم مدرس أو رقم تليفون يبان على ورقة الطالب. */
function safeTitle(pages: PageRead[]): string {
    const first = pages.map((page) => page.title).find(Boolean) || '';
    const clean = String(first)
        .replace(/(?:Mr\.?|Mrs\.?|مستر|أستاذ|استاذ|أ\.)\s*[A-Za-z\u0600-\u06FF]+(?:\s+[A-Za-z\u0600-\u06FF]+)?/g, '')
        .replace(/\d{6,}/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 60);
    return clean || 'ورقة الطالب';
}

function download(name: string, text: string) {
    const blob = new Blob([text], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
}

function explain(problem: unknown, ar: boolean): string {
    const message = String((problem as Error)?.message || problem || '');
    if (/no_session|401|unauthorized|signin/i.test(message)) {
        return ar ? 'الجلسة خلصت. سجّل الدخول من صفحة الطلاب وجرّب تاني.' : 'Session expired. Sign in again from the students page.';
    }
    if (/could not find the table|relation|PGRST205/i.test(message)) {
        return ar
            ? 'جدول مفاتيح الأوراق مش موجود في القاعدة. شغّل ملف schema-paper-keys.sql من SQL Editor.'
            : 'The paper keys table is missing. Run schema-paper-keys.sql in the SQL editor.';
    }
    if (/busy/i.test(message)) {
        return ar ? 'الموديل مشغول دلوقتي. جرّب تاني بعد لحظة.' : 'The model is busy right now. Try again in a moment.';
    }
    if (/image_too_large/i.test(message)) {
        return ar ? 'الصورة كبيرة أوي. صوّرها تاني من بعيد شوية.' : 'The photo is too large. Take it again from a bit further.';
    }
    if (/privacy_blocked/i.test(message)) {
        return ar ? 'الصورة فيها رقم تليفون أو إيميل. قصّه وصوّر تاني.' : 'The photo has a phone number or email in it. Crop it and try again.';
    }
    /* أي خطأ تقني مش مفهوم للمالك مبيطلعش على الشاشة بنصه الخام. */
    return ar ? 'حصلت مشكلة في القراية. جرّب تاني — لو تكررت صوّر الورقة أوضح.' : 'Something went wrong while reading. Try again; if it repeats, take a clearer photo.';
}

export function PhotoGrading({ lang }: { lang: Lang }) {
    const ar = lang === 'ar';
    const picker = useRef<HTMLInputElement | null>(null);

    const [stage, setStage] = useState<'idle' | 'reading' | 'key' | 'sheet'>('idle');
    const [step, setStep] = useState('');
    const [note, setNote] = useState('');
    const [pages, setPages] = useState<PageRead[]>([]);
    const [label, setLabel] = useState('');
    const [key, setKey] = useState<KeyEntry[]>([]);
    const [savedKey, setSavedKey] = useState(false);
    const [typed, setTyped] = useState<Record<number, string>>({});
    const [manual, setManual] = useState<Record<number, boolean>>({});
    const [perMark, setPerMark] = useState(1);
    const [marksMap, setMarksMap] = useState<Record<number, number>>({});
    const [studentName, setStudentName] = useState('');
    const [students, setStudents] = useState<Student[]>([]);
    const [sheet, setSheet] = useState('');
    const [savedGrade, setSavedGrade] = useState('');
    const [busy, setBusy] = useState(false);

    const questions = useMemo(() => mergeQuestions(pages), [pages]);
    const byN = useMemo(() => {
        const map = new Map<number, KeyEntry>();
        key.forEach((row) => map.set(row.n, row));
        return map;
    }, [key]);

    const answerText = (item: ReadQ) => (typed[item.n] !== undefined ? typed[item.n] : (item.answers || []).join(' / '));
    const correctText = (item: ReadQ) => ((byN.get(item.n)?.answers || []) as string[]).join(' / ');
    const isOpen = (item: ReadQ) => !(item.options && item.options.length);

    const isRight = (item: ReadQ): boolean => {
        const correct = byN.get(item.n)?.answers || [];
        if (isOpen(item)) return Boolean(manual[item.n]);
        return sameAnswer(splitAnswer(answerText(item)), correct);
    };
    const unresolved = (item: ReadQ) => isOpen(item) && !Object.prototype.hasOwnProperty.call(manual, item.n);

    /* درجة كل سؤال: الافتراضي اللي فوق، وكل سؤال ليه خانته لو الورقة مش متساوية. */
    const markOf = (n: number) => {
        const value = marksMap[n];
        return Number.isFinite(value) && (value as number) > 0 ? (value as number) : perMark;
    };
    const score = questions.reduce((total, item) => total + (isRight(item) ? markOf(item.n) : 0), 0);
    const totalMarks = questions.reduce((total, item) => total + markOf(item.n), 0);

    const reset = () => {
        setStage('idle');
        setPages([]);
        setKey([]);
        setTyped({});
        setManual({});
        setMarksMap({});
        setSheet('');
        setSavedGrade('');
        setNote('');
        setSavedKey(false);
        setLabel('');
    };

    const start = async (files: FileList | null) => {
        if (!files || !files.length) return;
        const chosen = Array.from(files).slice(0, 4);
        setBusy(true);
        setNote('');
        setSheet('');
        setSavedGrade('');
        setTyped({});
        setManual({});
        setKey([]);
        setStage('reading');
        try {
            if (!students.length) setStudents(await listStudents().catch(() => [] as Student[]));
            const read: PageRead[] = [];
            const keys: KeyEntry[] = [];
            for (let i = 0; i < chosen.length; i += 1) {
                setStep(ar ? `بقرا الصفحة ${i + 1} من ${chosen.length}…` : `Reading page ${i + 1} of ${chosen.length}…`);
                const shot = await shrink(chosen[i]);
                if (i) await new Promise((resolve) => setTimeout(resolve, 1200));
                const data = await callFunction<{ page?: string; questions?: ReadQ[]; key?: KeyEntry[]; notes?: string }>('grade-paper', {
                    mode: 'open',
                    image: shot.data,
                    mime: shot.mime,
                });
                if (Array.isArray(data?.key)) {
                    data!.key!.forEach((row) => {
                        if (row && Number(row.n) > 0) keys.push({ n: Number(row.n), answers: (row.answers || []).map(String), confident: row.confident !== false });
                    });
                }
                read.push({
                    title: String(data?.page || ''),
                    notes: String(data?.notes || ''),
                    questions: (Array.isArray(data?.questions) ? data!.questions : []).map((item) => ({
                        n: Number(item?.n || 0),
                        text: String(item?.text || ''),
                        options: Array.isArray(item?.options) ? item.options.map(String) : [],
                        answers: Array.isArray(item?.answers) ? item.answers.map(String) : [],
                        readable: item?.readable !== false,
                    })),
                });
            }
            const merged = mergeQuestions(read);
            if (!merged.length) {
                setNote(ar ? 'مقدرتش أقرا أسئلة من الصورة. صوّرها أوضح، وخلّي الورقة كلها في الكادر.' : 'I could not read any questions. Take a clearer photo with the whole page in frame.');
                setStage('idle');
                return;
            }
            setPages(read);
            const title = safeTitle(read);
            setLabel(title);

            const saved = await readPaperKey(paperKeyOf(merged)).catch(() => null as PaperKeyRow | null);
            const savedRows = saved && Array.isArray(saved.questions) ? saved.questions : [];
            if (savedRows.length) {
                setKey(
                    savedRows.map((row) => ({
                        n: Number(row.n),
                        answers: (Array.isArray(row.answers) ? row.answers : []).map(String),
                        confident: row.confident !== false,
                    })),
                );
                setSavedKey(true);
                setStage('sheet');
                return;
            }

            /* القراءة والحلّ بقوا في نداء واحد: طلب واحد للموديل بدل اتنين. */
            const rows = keys;
            setKey(
                merged.map((item) => {
                    const row = rows.find((entry) => Number(entry.n) === item.n);
                    return {
                        n: item.n,
                        answers: row && Array.isArray(row.answers) ? row.answers.map(String) : [],
                        confident: Boolean(row && row.confident !== false && row.answers && row.answers.length) && item.readable,
                    };
                }),
            );
            setStage('key');
        } catch (problem) {
            setNote(explain(problem, ar));
            setStage('idle');
        } finally {
            setStep('');
            setBusy(false);
            if (picker.current) picker.current.value = '';
        }
    };

    const setKeyAnswer = (n: number, value: string) => {
        const next = key.map((row) => (row.n === n ? { ...row, answers: splitAnswer(value), confident: true } : row));
        if (!next.some((row) => row.n === n)) next.push({ n, answers: splitAnswer(value), confident: true });
        setKey(next);
    };

    const confirmKey = async () => {
        setBusy(true);
        setNote('');
        try {
            await savePaperKey(paperKeyOf(questions), label, key);
            setSavedKey(true);
            setStage('sheet');
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const buildSheet = async () => {
        setBusy(true);
        setNote('');
        setSavedGrade('');
        try {
            const wrong = questions.filter((item) => !isRight(item));
            const reasons: Record<number, string> = {};
            if (wrong.length) {
                setStep(ar ? 'بكتب سبب الغلط لكل سؤال…' : 'Writing the reason for each wrong answer…');
                try {
                    const data = await callFunction<{ reasons?: { n: number; why: string }[] }>('grade-paper', {
                        mode: 'why',
                        items: wrong.map((item) => ({
                            n: item.n,
                            q: item.text,
                            student: answerText(item),
                            correct: correctText(item),
                        })),
                    });
                    (data?.reasons || []).forEach((row) => {
                        if (row && row.why) reasons[Number(row.n)] = String(row.why);
                    });
                } catch (problem) {
                    /* السبب مش أساسي: الورقة بتطلع بالعلامات والدرجة حتى لو السطر مش جاي. */
                }
            }
            const marks: GradeMark[] = questions.map((item) => {
                const ok = isRight(item);
                const why = ok
                    ? undefined
                    : reasons[item.n] ||
                      (item.readable ? '' : ar ? 'الإجابة مش واضحة، اكتبها بخط أوضح.' : 'The answer is not clear. Write it more clearly.');
                return { n: item.n, correct: ok, marks: markOf(item.n), answer: answerText(item), why };
            });
            const exam = toExam(questions, label, markOf, byN);
            setSheet(gradedHtml(exam, { studentName: studentName.trim(), marks, score, note: '' }));
            if (!savedKey) {
                await savePaperKey(paperKeyOf(questions), label, key).catch(() => undefined);
                setSavedKey(true);
            }
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setStep('');
            setBusy(false);
        }
    };

    const keepGrade = async () => {
        if (!studentName.trim()) return;
        setBusy(true);
        setNote('');
        try {
            const student = students.find((row) => row.full_name.trim() === studentName.trim());
            const marks: GradeMark[] = questions.map((item) => ({
                n: item.n,
                correct: isRight(item),
                marks: markOf(item.n),
                answer: answerText(item),
                why: isRight(item) ? undefined : undefined,
            }));
            await addGrade({
                student_id: student ? student.id : null,
                student_name: studentName.trim(),
                exam_title: label,
                exam_total: totalMarks,
                score,
                marks,
                note: '',
            });
            setSavedGrade(ar ? 'الدرجة اتحفظت في القاعدة.' : 'Grade saved.');
        } catch (problem) {
            setNote(explain(problem, ar));
        } finally {
            setBusy(false);
        }
    };

    const fileName = `${label} - ${studentName.trim() || (ar ? 'طالب' : 'student')} - graded.html`;

    return (
        <section className="ms-card">
            <div className="ms-card-head">
                <h2>{ar ? 'صحح ورقة بصورة' : 'Grade a photo of a paper'}</h2>
                {stage !== 'idle' ? (
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={reset} disabled={busy}>
                        {ar ? 'ورقة تانية' : 'Another paper'}
                    </button>
                ) : null}
            </div>

            <p className="ms-note">
                {ar
                    ? 'صوّر ورقة الطالب. البرنامج بيقرا الأسئلة وإجاباته، ويحلّها بنفسه، ويوريك المفتاح مرة واحدة تأكده، وبعد كده بيصحح ويطلع الورقة بالأحمر والدرجة.'
                    : 'Photograph the student paper. The app reads the questions and the student answers, works out the key for you to confirm once, then grades and prints the sheet.'}
            </p>

            <input
                ref={picker}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                style={{ display: 'none' }}
                onChange={(event) => start(event.target.files)}
            />

            {stage === 'idle' ? (
                <div className="ms-row-actions">
                    <button type="button" className="ms-btn ms-btn-primary" onClick={() => picker.current?.click()} disabled={busy}>
                        {ar ? 'صوّر الورقة' : 'Photograph the paper'}
                    </button>
                </div>
            ) : null}

            {stage === 'reading' ? <p className="ms-note">{step || (ar ? 'بيشتغل…' : 'Working…')}</p> : null}
            {note ? <p className="ms-note ms-note-bad">{note}</p> : null}

            {stage === 'key' ? (
                <>
                    <p className="ms-note">
                        {ar
                            ? `المفتاح ده البرنامج حلّه لوحده. راجعه مرة واحدة — صلّح أي حاجة غلط — وأكّده، وبيتحفظ للورقة دي خلاص. الأسئلة اللي مش متأكد منها بالأحمر.`
                            : 'The app worked out this key itself. Check it once, fix anything wrong, and confirm; it is saved for this paper. Questions it is unsure about are marked in red.'}
                    </p>
                    <div className="ms-bank-list">
                        {questions.map((item) => {
                            const row = byN.get(item.n);
                            const unsure = !item.readable || !row || row.confident === false;
                            return (
                                <article className={`ms-bank-item${unsure ? ' is-bad' : ' is-ok'}`} key={item.n}>
                                    <div className="ms-bank-top">
                                        <span className="ms-bank-q">
                                            <b className="ms-grade-sign">{unsure ? '؟' : '✓'}</b>
                                            <span dir="ltr">{`${item.n}. ${item.text}`}</span>
                                        </span>
                                        {unsure ? <span className="ms-kind">{ar ? 'مش متأكد' : 'unsure'}</span> : null}
                                    </div>
                                    {item.options && item.options.length ? (
                                        <p className="ms-bank-unit" dir="ltr">
                                            {item.options.map((option, index) => `${'abcdef'[index] || index + 1}) ${option}`).join('   ')}
                                        </p>
                                    ) : null}
                                    <div className="ms-row-actions">
                                        <input
                                            className="ms-input"
                                            value={(row?.answers || []).join(' / ')}
                                            onChange={(event) => setKeyAnswer(item.n, event.target.value)}
                                            placeholder={ar ? 'الإجابة الصح' : 'Correct answer'}
                                        />
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                    <div className="ms-row-actions">
                        <button type="button" className="ms-btn ms-btn-primary" onClick={confirmKey} disabled={busy}>
                            {ar ? 'المفتاح صح — كمّل' : 'Key is right — continue'}
                        </button>
                    </div>
                </>
            ) : null}

            {stage === 'sheet' ? (
                <>
                    <div className="ms-form-grid">
                        <label className="ms-field">
                            <span className="ms-field-label">{ar ? 'اسم الطالب' : 'Student name'}</span>
                            <input
                                className="ms-input"
                                list="ms-photo-students"
                                value={studentName}
                                onChange={(event) => setStudentName(event.target.value)}
                                placeholder={ar ? 'اكتب اسم الطالب' : 'Student name'}
                            />
                            <datalist id="ms-photo-students">
                                {students.map((student) => (
                                    <option key={student.id} value={student.full_name} />
                                ))}
                            </datalist>
                        </label>
                        <label className="ms-field">
                            <span className="ms-field-label">{ar ? 'درجة كل سؤال' : 'Mark per question'}</span>
                            <input
                                className="ms-input"
                                type="number"
                                min={1}
                                max={20}
                                value={perMark}
                                onChange={(event) => setPerMark(Math.max(1, Math.min(20, Number(event.target.value) || 1)))}
                            />
                        </label>
                    </div>

                    {savedKey ? (
                        <p className="ms-note">
                            {ar ? 'المفتاح محفوظ للورقة دي من قبل، فمفيش تأكيد تاني.' : 'This paper already has a saved key, so there is nothing to confirm again.'}
                        </p>
                    ) : null}

                    <div className="ms-bank-list">
                        {questions.map((item) => {
                            const ok = isRight(item);
                            const open = isOpen(item);
                            return (
                                <article className={`ms-bank-item${unresolved(item) ? '' : ok ? ' is-ok' : ' is-bad'}`} key={item.n}>
                                    <div className="ms-bank-top">
                                        <span className="ms-bank-q">
                                            <b className="ms-grade-sign">{unresolved(item) ? '؟' : ok ? '✓' : '✗'}</b>
                                            <span dir="ltr">{`${item.n}. ${item.text}`}</span>
                                        </span>
                                        {!item.readable ? <span className="ms-kind">{ar ? 'مش واضح' : 'unclear'}</span> : null}
                                    </div>
                                    {item.options && item.options.length ? (
                                        <p className="ms-bank-unit" dir="ltr">
                                            {item.options.map((option, index) => `${'abcdef'[index] || index + 1}) ${option}`).join('   ')}
                                        </p>
                                    ) : null}
                                    <div className="ms-row-actions">
                                        <input
                                            className="ms-input"
                                            value={answerText(item)}
                                            onChange={(event) => setTyped({ ...typed, [item.n]: event.target.value })}
                                            placeholder={ar ? 'إجابة الطالب' : 'Student answer'}
                                        />
                                        <input
                                            className="ms-input ms-mark-input"
                                            type="number"
                                            min={1}
                                            max={20}
                                            value={markOf(item.n)}
                                            onChange={(event) =>
                                                setMarksMap({ ...marksMap, [item.n]: Math.max(1, Math.min(20, Number(event.target.value) || 1)) })
                                            }
                                            title={ar ? 'درجة السؤال' : 'Marks for this question'}
                                        />
                                        {open ? (
                                            <>
                                                <button
                                                    type="button"
                                                    className={`ms-btn ${ok ? 'ms-btn-primary' : 'ms-btn-ghost'}`}
                                                    onClick={() => setManual({ ...manual, [item.n]: true })}
                                                >
                                                    {ar ? 'صح' : 'Right'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`ms-btn ${!ok ? 'ms-btn-primary' : 'ms-btn-ghost'}`}
                                                    onClick={() => setManual({ ...manual, [item.n]: false })}
                                                >
                                                    {ar ? 'غلط' : 'Wrong'}
                                                </button>
                                            </>
                                        ) : null}
                                    </div>
                                    <p className="ms-bank-unit">
                                        {ar ? 'الصح: ' : 'Answer: '}
                                        {correctText(item) || '—'}
                                    </p>
                                </article>
                            );
                        })}
                    </div>

                    <div className="ms-score-bar">
                        <span className="ms-score-value" dir="ltr">{`${score} / ${totalMarks}`}</span>
                        <span className="ms-score-label">{ar ? 'الدرجة' : 'Score'}</span>
                    </div>

                    <div className="ms-row-actions">
                        <button type="button" className="ms-btn ms-btn-primary" onClick={buildSheet} disabled={busy}>
                            {ar ? 'طلّع الورقة المصححة' : 'Build the graded sheet'}
                        </button>
                        {sheet ? (
                            <button type="button" className="ms-btn ms-btn-ghost" onClick={() => download(fileName, sheet)}>
                                {ar ? 'نزّل الورقة' : 'Download the sheet'}
                            </button>
                        ) : null}
                        <button type="button" className="ms-btn ms-btn-ghost" onClick={keepGrade} disabled={busy || !studentName.trim()}>
                            {ar ? 'احفظ الدرجة' : 'Save grade'}
                        </button>
                    </div>
                    {step ? <p className="ms-note">{step}</p> : null}
                    {savedGrade ? <p className="ms-note ms-note-ok">{savedGrade}</p> : null}
                    {sheet ? (
                        <iframe className="ms-preview" title="graded sheet" srcDoc={sheet} />
                    ) : null}
                </>
            ) : null}
        </section>
    );
}

/* الورقة المصححة بتحتاج نفس شكل الامتحان: مجموعات ودرجات. الأسئلة اللي
   باختيارات تتحسب «اختار»، واللي بإجابة مفتوحة تتحسب «اكتب». */
function toExam(questions: ReadQ[], label: string, markOf: (n: number) => number, byN: Map<number, KeyEntry>): ExamData {
    const rows: ExamQ[] = questions.map((item) => ({
        n: item.n,
        type: item.options && item.options.length ? 'mcq' : 'short',
        q: item.text || `سؤال ${item.n}`,
        options: item.options && item.options.length ? item.options : undefined,
        answer: (byN.get(item.n)?.answers || []).join(' / '),
        marks: markOf(item.n),
    }));
    return { title: label, grade: '', questions: rows, vocabulary: [], total: rows.reduce((sum, row) => sum + row.marks, 0) };
}
