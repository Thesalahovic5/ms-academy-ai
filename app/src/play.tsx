/* جانب الطالب: ألعاب من كلمات المنهج، من غير تسجيل.
   بيفتح من غير حساب، والكوينز على الجهاز. التصميم بتاع البرنامج نفسه، مش تصميم تاني. */
import React, { useEffect, useMemo, useState } from 'react';
import ownerPhoto from './photos/owner.jpg';
import logoBadge from './photos/logo-badge.png';

type WordUnit = { n: number; t: string; w: [string, string, string?][] };
type WordGrade = { g: number; ar: string; units: WordUnit[] };
type WordBook = { grades: WordGrade[] };

const COINS_KEY = 'ms-play-coins.v1';
const PROFILE_KEY = 'ms-play-profile.v1';
const DAILY_KEY = 'ms-play-daily.v1';

type Profile = { name: string; code: string };

const readCoins = () => {
    try {
        return Number(localStorage.getItem(COINS_KEY) || 0) || 0;
    } catch (_problem) {
        return 0;
    }
};

const readProfile = (): Profile | null => {
    try {
        const raw = localStorage.getItem(PROFILE_KEY);
        return raw ? (JSON.parse(raw) as Profile) : null;
    } catch (_problem) {
        return null;
    }
};

const makeCode = () => `MS${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

/* سؤال واحد: الكلمة بالإنجليزي، والتلاتة التانية معاني غلط من نفس الوحدة. */
type Question = { word: string; answer: string; options: string[] };

function buildQuestions(unit: WordUnit, count = 8): Question[] {
    const pool = unit.w.filter((row) => row[0] && row[1]).map((row) => ({ word: String(row[0]).trim(), meaning: String(row[1]).trim() }));
    if (pool.length < 4) return [];
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(count, pool.length));
    return picked.map((item) => {
        const others = pool
            .filter((row) => row.meaning !== item.meaning)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3)
            .map((row) => row.meaning);
        const options = [...others, item.meaning].sort(() => Math.random() - 0.5);
        return { word: item.word, answer: item.meaning, options };
    });
}

export function PlayApp() {
    const [book, setBook] = useState<WordBook | null>(null);
    const [route, setRoute] = useState<string>(() => (typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') || '/play' : '/play'));
    const [coins, setCoins] = useState(readCoins());
    const [profile, setProfile] = useState<Profile | null>(readProfile());
    const [nameDraft, setNameDraft] = useState('');
    const [dailyDone, setDailyDone] = useState(() => {
        try {
            return localStorage.getItem(DAILY_KEY) === new Date().toISOString().slice(0, 10);
        } catch (_problem) {
            return false;
        }
    });

    useEffect(() => {
        const onHash = () => setRoute(window.location.hash.replace(/^#/, '') || '/play');
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);

    useEffect(() => {
        fetch('./words.json')
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
            .then((data: WordBook) => setBook(data))
            .catch(() => setBook({ grades: [] }));
    }, []);

    const go = (path: string) => {
        window.location.hash = path;
        setRoute(path);
        window.scrollTo(0, 0);
    };

    const addCoins = (n: number) => {
        const next = readCoins() + n;
        try {
            localStorage.setItem(COINS_KEY, String(next));
        } catch (_problem) {
            /* مش مشكلة: الكوينز بتفضل في الذاكرة على الأقل */
        }
        setCoins(next);
    };

    const saveProfile = () => {
        const name = nameDraft.trim();
        if (!name) return;
        const next: Profile = { name, code: makeCode() };
        try {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
        } catch (_problem) {
            /* تجاهل */
        }
        setProfile(next);
    };

    const parts = route.split('/').filter(Boolean);
    const grade = parts[1] === 's' || parts[1] === 'u' ? book?.grades.find((item) => String(item.g) === parts[2]) : undefined;
    const unit = parts[1] === 'u' ? grade?.units.find((item) => String(item.n) === parts[3]) : undefined;

    const daily = useMemo(() => {
        if (!book || !book.grades.length) return null;
        const seed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
        const seen = new Set<string>();
        const flat: { word: string; meaning: string; g: number }[] = [];
        book.grades.forEach((row) =>
            row.units.forEach((unitRow) =>
                unitRow.w.forEach((word) => {
                    if (!word[0] || !word[1]) return;
                    const term = String(word[0]).trim();
                    const key = term.toLowerCase();
                    if (seen.has(key)) return;
                    seen.add(key);
                    flat.push({ word: term, meaning: String(word[1]).trim(), g: row.g });
                }),
            ),
        );
        if (flat.length < 4) return null;
        const pick = flat[seed % flat.length];
        const sameGrade = flat.filter((row) => row.g === pick.g && row.meaning !== pick.meaning);
        const pool = sameGrade.length >= 3 ? sameGrade : flat.filter((row) => row.meaning !== pick.meaning);
        const others: string[] = [];
        for (const row of pool) {
            if (others.length === 3) break;
            if (!others.includes(row.meaning)) others.push(row.meaning);
        }
        return { word: pick.word, answer: pick.meaning, options: [...others, pick.meaning].sort(() => Math.random() - 0.5) };
    }, [book]);

    const totalWords = book ? book.grades.reduce((sum, row) => sum + row.units.reduce((inner, unitRow) => inner + unitRow.w.length, 0), 0) : 0;

    return (
        <div className="ms-play">
            <header className="ms-play-head">
                <img src={logoBadge} alt="" className="ms-play-logo" />
                <div className="ms-play-id">
                    <b>إم إس أكاديمي</b>
                    <span>مستر محمد صلاح · 01555537241</span>
                </div>
                <span className="ms-play-coins">🪙 {coins}</span>
            </header>

            <main className="ms-play-body">
                {!book ? <p className="ms-note">بيحمّل…</p> : null}

                {book && parts.length <= 1 ? (
                    <>
                        <section className="ms-card ms-play-hello">
                            <p className="ms-play-hi">أهلاً يا بطل 👋</p>
                            <p className="ms-note">
                                العب من غير تسجيل. {totalWords} كلمة من المنهج، و{book.grades.length} مرحلة. الكوينز بتاعتك بتتحفظ على الجهاز ده.
                            </p>
                        </section>

                        {daily ? (
                            <DailyCard
                                question={daily}
                                done={dailyDone}
                                onAnswer={(ok) => {
                                    if (dailyDone) return;
                                    try {
                                        localStorage.setItem(DAILY_KEY, new Date().toISOString().slice(0, 10));
                                    } catch (_problem) {
                                        /* تجاهل */
                                    }
                                    setDailyDone(true);
                                    if (ok) addCoins(5);
                                }}
                            />
                        ) : null}

                        <section className="ms-card">
                            <div className="ms-card-head">
                                <h2>اختار مرحلتك</h2>
                            </div>
                            <div className="ms-play-grades">
                                {book.grades.map((row) => (
                                    <button key={row.g} type="button" className="ms-play-grade" onClick={() => go(`/play/s/${row.g}`)}>
                                        <b>{row.ar}</b>
                                        <span>{row.units.length} وحدات</span>
                                    </button>
                                ))}
                            </div>
                        </section>

                        <section className="ms-card">
                            <div className="ms-card-head">
                                <h2>حسابي</h2>
                            </div>
                            {profile ? (
                                <p className="ms-note">
                                    اسمك: <b>{profile.name}</b> · كودك: <b>{profile.code}</b> — اكتب الكود ده على أي موبايل تاني وتلاقي كوينزك.
                                </p>
                            ) : (
                                <div className="ms-play-form">
                                    <input className="ms-input" placeholder="اكتب اسمك (اختياري)" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} />
                                    <button type="button" className="ms-btn ms-btn-primary" onClick={saveProfile} disabled={!nameDraft.trim()}>
                                        افتح حسابي
                                    </button>
                                    <p className="ms-note">مش لازم — تقدر تلعب من غير حساب. الحساب بس بيحفظ كوينزك باسمك.</p>
                                </div>
                            )}
                        </section>
                    </>
                ) : null}

                {grade && !unit ? (
                    <>
                        <button type="button" className="ms-btn ms-btn-ghost ms-play-back" onClick={() => go('/play')}>
                            → رجوع
                        </button>
                        <section className="ms-card">
                            <div className="ms-card-head">
                                <h2>{grade.ar}</h2>
                            </div>
                            <div className="ms-play-units">
                                {grade.units.filter((row) => row.w.filter((word) => word[0] && word[1]).length >= 4).map((row) => (
                                    <button key={row.n} type="button" className="ms-play-unit" onClick={() => go(`/play/u/${grade.g}/${row.n}`)}>
                                        <b>{row.t}</b>
                                        <span>{row.w.length} كلمة</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    </>
                ) : null}

                {grade && unit ? <Quiz gradeAr={grade.ar} unit={unit} onBack={() => go(`/play/s/${grade.g}`)} onCoin={() => addCoins(1)} /> : null}

                {book && parts[1] === 'acc' ? (
                    <section className="ms-card">
                        <p className="ms-note">كوينزك: {coins}</p>
                    </section>
                ) : null}
            </main>
        </div>
    );
}

function DailyCard({ question, done, onAnswer }: { question: Question; done: boolean; onAnswer: (ok: boolean) => void }) {
    const [picked, setPicked] = useState<string | null>(null);
    return (
        <section className="ms-card ms-play-daily">
            <div className="ms-card-head">
                <h2>تحدي النهاردة</h2>
                <span className="ms-kind">{done ? 'خلص' : '+5 كوين'}</span>
            </div>
            <p className="ms-play-word">{question.word}</p>
            <div className="ms-play-options">
                {question.options.map((option) => {
                    const state = picked === null ? '' : option === question.answer ? ' is-right' : option === picked ? ' is-wrong' : '';
                    return (
                        <button
                            key={option}
                            type="button"
                            className={`ms-play-option${state}`}
                            disabled={picked !== null || done}
                            onClick={() => {
                                setPicked(option);
                                onAnswer(option === question.answer);
                            }}
                        >
                            {option}
                        </button>
                    );
                })}
            </div>
        </section>
    );
}

function Quiz({ gradeAr, unit, onBack, onCoin }: { gradeAr: string; unit: WordUnit; onBack: () => void; onCoin: () => void }) {
    const [seed, setSeed] = useState(0);
    const questions = useMemo(() => buildQuestions(unit), [unit, seed]);
    const [index, setIndex] = useState(0);
    const [picked, setPicked] = useState<string | null>(null);
    const [score, setScore] = useState(0);
    const [finished, setFinished] = useState(false);

    if (!questions.length) {
        return (
            <section className="ms-card">
                <p className="ms-note">الوحدة دي مافيهاش كلمات كفاية للعبة.</p>
                <button type="button" className="ms-btn ms-btn-ghost" onClick={onBack}>
                    → رجوع
                </button>
            </section>
        );
    }

    if (finished) {
        return (
            <section className="ms-card ms-play-result">
                <p className="ms-play-score">
                    {score} / {questions.length}
                </p>
                <p className="ms-note">
                    {score === questions.length ? 'كله صح! 👏' : score >= questions.length / 2 ? 'شغل حلو، كمّل.' : 'جرّب تاني، هتظبط.'}
                </p>
                <div className="ms-row-actions">
                    <button
                        type="button"
                        className="ms-btn ms-btn-primary"
                        onClick={() => {
                            setSeed((value) => value + 1);
                            setIndex(0);
                            setPicked(null);
                            setScore(0);
                            setFinished(false);
                        }}
                    >
                        العب تاني
                    </button>
                    <button type="button" className="ms-btn ms-btn-ghost" onClick={onBack}>
                        → رجوع
                    </button>
                </div>
            </section>
        );
    }

    const question = questions[index];
    return (
        <div className="ms-play-quiz">
            <div className="ms-play-quizbar">
                <button type="button" className="ms-btn ms-btn-ghost" onClick={onBack}>
                    → رجوع
                </button>
                <span className="ms-note">
                    {gradeAr} · {unit.t} · {index + 1} / {questions.length}
                </span>
            </div>
            <section className="ms-card">
                <p className="ms-play-word">{question.word}</p>
                <div className="ms-play-options">
                    {question.options.map((option) => {
                        const state = picked === null ? '' : option === question.answer ? ' is-right' : option === picked ? ' is-wrong' : '';
                        return (
                            <button
                                key={option}
                                type="button"
                                className={`ms-play-option${state}`}
                                disabled={picked !== null}
                                onClick={() => {
                                    setPicked(option);
                                    if (option === question.answer) {
                                        setScore((value) => value + 1);
                                        onCoin();
                                    }
                                }}
                            >
                                {option}
                            </button>
                        );
                    })}
                </div>
                {picked !== null ? (
                    <button
                        type="button"
                        className="ms-btn ms-btn-primary ms-play-next"
                        onClick={() => {
                            if (index + 1 >= questions.length) setFinished(true);
                            else {
                                setIndex((value) => value + 1);
                                setPicked(null);
                            }
                        }}
                    >
                        {index + 1 >= questions.length ? 'شوف النتيجة' : 'اللي بعده'}
                    </button>
                ) : null}
            </section>
        </div>
    );
}
