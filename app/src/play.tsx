/* جانب الطالب: ألعاب من كلمات المنهج، من غير تسجيل.
   بيفتح من غير حساب، والكوينز على الجهاز. التصميم بتاع البرنامج نفسه، مش تصميم تاني. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import logoBadge from './photos/logo-badge-small.png';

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

    /* ملف الكلمات بيتجاب بس لما يفتح فرع محتاجه — الشجرة نفسها بتفتح من غيره */
    useEffect(() => {
        if (book) return;
        const path = window.location.hash.replace(/^#/, '') || '/play';
        if (path.split('/').filter(Boolean).length <= 1) return;
        fetch('./words.json')
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
            .then((data: WordBook) => setBook(data))
            .catch(() => setBook({ grades: [] }));
    }, [route, book]);

    const go = (path: string) => {
        window.location.hash = path;
        setRoute(path);
        window.scrollTo(0, 0);
    };

    /* أي صفحة غير الشجرة نفسها: ننزل بيها على طول عشان الطفل مايلفّش ورا الشجرة */
    useEffect(() => {
        if (route === '/play' || route === '') return;
        const timer = window.setTimeout(() => {
            document.querySelector('.ms-tree-body')?.scrollIntoView({ block: 'start' });
        }, 60);
        return () => window.clearTimeout(timer);
    }, [route]);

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
    const onBranch = parts.length > 1;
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

    /* نفس أرقام فروعه بالحرف من ملف برنامجه */
    const HOTSPOTS: { key: string; x: number; y: number; label: string; to: string }[] = [
        { key: 'stages', x: 20, y: 49, label: 'يلا نختار مرحلتك! 🎓', to: '/play/grades' },
        { key: 'ranking', x: 80, y: 49, label: 'نشوف الأبطال! 🏆', to: '/play/rank' },
        { key: 'games', x: 50, y: 69, label: 'يلا نلعب ونتعلم! 🎮', to: '/play/games' },
        { key: 'account', x: 20, y: 74, label: 'نشوف كوينزك! 🪙', to: '/play/acc' },
        { key: 'invite', x: 80, y: 74, label: 'هات صحابك! 🎁', to: '/play/invite' },
        { key: 'foundation', x: 42, y: 90, label: 'نقوّي الأساس! ✏️', to: '/play/f' },
    ];
    const [spot, setSpot] = useState({ x: 26, y: 89.5, active: '' });
    const [walking, setWalking] = useState(false);
    const [flip, setFlip] = useState(false);
    const [bubble, setBubble] = useState<{ show: boolean; text: string }>({ show: false, text: '' });
    const [leaving, setLeaving] = useState<null | { fromX: number; fromY: number; x: number; y: number; label: string; flip: boolean; box: { left: number; top: number; width: number; height: number } }>(null);
    const [overlayMoved, setOverlayMoved] = useState(false);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const [hop, setHop] = useState(false);
    const boyTimer = useRef<number | null>(null);

    /* دوسة على الولد: بيتلفّ وبيقول حاجة — أي دوسة لازم يبان أثرها */
    const tapBoy = () => {
        const lines = ['أنا جاهز! 👋', 'دوس على فرع يا بطل! 🎯', 'يلا نلعب! 🎮', 'إيه يا وحش؟ 💪'];
        setFlip((value) => !value);
        setBubble({ show: true, text: lines[Math.floor(Math.random() * lines.length)] });
        setHop(true);
        if (boyTimer.current) window.clearTimeout(boyTimer.current);
        boyTimer.current = window.setTimeout(() => {
            setHop(false);
            setBubble({ show: false, text: '' });
        }, 1500);
    };
    useEffect(() => {
        if (!leaving) {
            setOverlayMoved(false);
            return;
        }
        const raf = window.requestAnimationFrame(() => setOverlayMoved(true));
        const timer = window.setTimeout(() => setLeaving(null), 1500);
        return () => {
            window.cancelAnimationFrame(raf);
            window.clearTimeout(timer);
        };
    }, [leaving]);

    const gradesRef = useRef<HTMLDivElement | null>(null);

    /* الصفحة بتفتح على طول مع الدوسة، والولد بيمشي في طبقة فوقها — مش بوابة قبلها */
    const tapSpot = (spotItem: { key: string; x: number; y: number; label: string; to: string }) => {
        const nextFlip = spotItem.x < spot.x;
        setFlip(nextFlip);
        setWalking(true);
        const rect = stageRef.current ? stageRef.current.getBoundingClientRect() : null;
        setLeaving({
            fromX: spot.x,
            fromY: spot.y,
            x: spotItem.x,
            y: spotItem.y,
            label: spotItem.label,
            flip: nextFlip,
            box: rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : { left: 0, top: 0, width: 0, height: 0 },
        });
        setSpot({ x: spotItem.x, y: spotItem.y, active: spotItem.key });
        setBubble({ show: true, text: spotItem.label });
        go(spotItem.to);
    };

    return (
        <div className="ms-tree">
            <header>
                <div className="brand">
                    SAVIOR ENGLISH
                    <small>مستر محمد صلاح · 01555537241</small>
                </div>
                <div className="coins">🪙 {coins} كوين</div>
                <a className="staff-door" href="../#/staff">ساحة الموظفين</a>
                <div className="ver">جديد: البرنامج كله في لينك واحد ⭐</div>
            </header>

            {!onBranch ? (<>
            <div className="hint">👆 دوس على أي فرع، الولد هيروح له ويفتح لك صفحته. العب من غير تسجيل، والتسجيل بس عشان تحفظ كوينزك.</div>

            <div className="stage" ref={stageRef}>
                <img
                    className="bg"
                    srcSet="./program/tree-480.webp 480w, ./program/tree.webp 600w"
                    sizes="(max-width: 560px) 96vw, 480px"
                    src="./program/tree.webp"
                    alt="شجرة مستر محمد صلاح"
                />
                <div className="bloom" style={{ opacity: coins > 0 ? 1 : 0 }} />
                {/* أي دوسة في النص التحتاني من الشجرة بتحرّك الولد — مش لازم يصيب جسمه بالظبط */}
                <button type="button" className="boy-zone" aria-label="الولد" onClick={tapBoy} />
                {HOTSPOTS.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        className={`hot${spot.active === item.key ? ' active' : ''}`}
                        style={{ left: `${item.x}%`, top: `${item.y}%` }}
                        aria-label={item.label}
                        onClick={() => tapSpot(item)}
                    />
                ))}
                <div
                    className={`boy${walking ? ' walking' : ''}${flip ? ' flip' : ''}${hop ? ' hop' : ''}`}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    onClick={tapBoy}
                    role="button"
                    tabIndex={0}
                    aria-label="الولد"
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') tapBoy();
                    }}
                >
                    <div className="inner">
                        <div className="crown" style={{ display: coins >= 50 ? 'block' : 'none' }}>
                            👑
                        </div>
                        <img src="./program/boy.webp" alt="" />
                    </div>
                </div>
                <div className={`bubble${bubble.show ? ' show' : ''}`} style={{ left: `${spot.x}%`, top: `${Math.max(9, spot.y - 27)}%` }}>
                    {bubble.text}
                </div>
            </div>

            </>) : null}

            {leaving ? (
                <div className="ms-leave" aria-hidden="true">
                    <div
                        className="stage"
                        style={{
                            position: 'absolute',
                            left: `${leaving.box.left}px`,
                            top: `${leaving.box.top}px`,
                            width: `${leaving.box.width}px`,
                            height: `${leaving.box.height}px`,
                        }}
                    >
                        <img className="bg" src="./program/tree.webp" alt="" />
                        <div
                            className={`boy walking${leaving.flip ? ' flip' : ''}`}
                            style={{
                                left: `${overlayMoved ? leaving.x : leaving.fromX}%`,
                                top: `${overlayMoved ? leaving.y : leaving.fromY}%`,
                            }}
                        >
                            <div className="inner">
                                <img src="./program/boy.webp" alt="" />
                            </div>
                        </div>
                        <div className="bubble show" style={{ left: `${leaving.x}%`, top: `${Math.max(9, leaving.y - 27)}%` }}>
                            {leaving.label}
                        </div>
                    </div>
                </div>
            ) : null}



            <div className="ms-tree-body">
                {onBranch ? (
                    <button type="button" className="ms-tree-back" onClick={() => go('/play')}>
                        ← رجوع للشجرة
                    </button>
                ) : null}
                {!book ? <p className="ms-tree-note">بيحمّل…</p> : null}

                {book && parts[1] === 'grades' ? (
                    <>
                        <section className="panel show" >
                            <h2>🎓 اختار مرحلتك</h2>
                            <p>
                                {totalWords} كلمة من المنهج، و{book.grades.length} مرحلة. كل مرحلة فيها وحداتها، والوحدة لعبة من 8 أسئلة.
                            </p>
                            <div className="ms-tree-grades">
                                {book.grades.map((row) => (
                                    <button key={row.g} type="button" className="ms-tree-grade" onClick={() => go(`/play/s/${row.g}`)}>
                                        <b>{row.ar}</b>
                                        <span>{row.units.length} وحدات</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    </>
                ) : null}

                {book && parts[1] === 'games' ? (
                    <>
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

                        <section className="panel show">
                            <h2>🎮 العب على طول</h2>
                            <p>اختار مرحلتك وهاتلاقي نفسك جوه أول وحدة تلعبها.</p>
                            <div className="ms-tree-grades">
                                {book.grades.map((row) => {
                                    const first = row.units.find((unitRow) => unitRow.w.filter((word) => word[0] && word[1]).length >= 4);
                                    return (
                                        <button
                                            key={row.g}
                                            type="button"
                                            className="ms-tree-grade"
                                            disabled={!first}
                                            onClick={() => {
                                                if (first) go(`/play/u/${row.g}/${first.n}`);
                                            }}
                                        >
                                            <b>{row.ar}</b>
                                            <span>{first ? 'العب دلوقتي' : 'قريب'}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    </>
                ) : null}

                {grade && !unit ? (
                    <section className="panel show">
                        <h2>📚 {grade.ar}</h2>
                        <div className="ms-tree-units">
                            {grade.units.filter((row) => row.w.filter((word) => word[0] && word[1]).length >= 4).map((row) => (
                                <button key={row.n} type="button" className="ms-tree-unit" onClick={() => go(`/play/u/${grade.g}/${row.n}`)}>
                                    <b>{row.t}</b>
                                    <span>{row.w.length} كلمة</span>
                                </button>
                            ))}
                        </div>
                        <button type="button" className="ghost" onClick={() => go('/play/grades')}>
                            → رجوع للمراحل
                        </button>
                    </section>
                ) : null}

                {grade && unit ? (
                    <div className="ms-play">
                        <Quiz gradeAr={grade.ar} unit={unit} onBack={() => go(`/play/s/${grade.g}`)} onCoin={() => addCoins(1)} />
                    </div>
                ) : null}

                {parts[1] === 'acc' ? (
                    <section className="panel show">
                        <h2>🪙 حسابي</h2>
                        <p>كوينزك: {coins} 🪙</p>
                        {profile ? (
                            <p>
                                اسمك: <b>{profile.name}</b> · كودك: <b>{profile.code}</b> — اكتب الكود ده على أي موبايل تاني وتلاقي كوينزك.
                            </p>
                        ) : (
                            <>
                                <p>مش لازم تسجّل عشان تلعب. الحساب بس بيحفظ كوينزك باسمك.</p>
                                <input placeholder="اكتب اسمك" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} />
                                <button type="button" onClick={saveProfile} disabled={!nameDraft.trim()}>
                                    افتح حسابي
                                </button>
                            </>
                        )}
                    </section>
                ) : null}

                {parts[1] === 'invite' ? (
                    <section className="panel show">
                        <h2>🎁 هات صحابك</h2>
                        <p>ابعت اللينك لصحابك، وكل صاحب يدخل منه ياخد هدية 🎉</p>
                        <input readOnly value={typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : ''} />
                        <button
                            type="button"
                            onClick={() => {
                                const link = `${window.location.origin}${window.location.pathname}`;
                                if (navigator.share) navigator.share({ title: 'ألعاب مستر محمد صلاح', text: 'تعالى العب معانا 🎁', url: link });
                                else if (navigator.clipboard) navigator.clipboard.writeText(link);
                            }}
                        >
                            ابعت اللينك 📤
                        </button>
                    </section>
                ) : null}

                {parts[1] === 'f' ? (
                    <section className="panel show">
                        <h2>✏️ التأسيس</h2>
                        <p>امشي مرحلة مرحلة من أول المتاح لحد ما الأساس يقوى. المراحل اللي مالهاش كلمات في البرنامج لسه مش ظاهرة هنا.</p>
                        <div className="ms-tree-grades">
                            {book?.grades.slice().sort((a, b) => a.g - b.g).slice(0, 3).map((row) => (
                                <button key={row.g} type="button" className="ms-tree-grade" onClick={() => go(`/play/s/${row.g}`)}>
                                    <b>{row.ar}</b>
                                    <span>{row.units.length} وحدات</span>
                                </button>
                            ))}
                        </div>
                    </section>
                ) : null}

                {parts[1] === 'rank' ? <RankPanel /> : null}
            </div>

            <footer>Mr Mohamed Salah · Savior English · 01555537241</footer>
        </div>
    );
}


const SUPABASE_URL = 'https://nvgjoudgbycktynujbin.supabase.co';
const SUPABASE_KEY = 'sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e';

type RankRow = { name: string; score: number; grade: string; rank: number };

/* الترتيب الحقيقي من نفس قاعدة بيانات البرنامج — من غير أي أرقام متألفة */
function RankPanel() {
    const [rows, setRows] = useState<RankRow[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        fetch(`${SUPABASE_URL}/rest/v1/rpc/game_rank`, {
            method: 'POST',
            headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_code: '', p_grade: null }),
        })
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
            .then((data: { top?: RankRow[] }) => setRows(Array.isArray(data?.top) ? data.top : []))
            .catch(() => setFailed(true));
    }, []);

    return (
        <section className="panel show">
            <h2>🏆 الترتيب</h2>
            {failed ? <p>النت واقع شوية، جرّب تاني بعد شوية.</p> : null}
            {!failed && rows === null ? <p>بيحمّل…</p> : null}
            {!failed && rows && rows.length === 0 ? <p>لسه مفيش نتايج. أول ما حد يخلّص مرحلة اسمه يظهر هنا.</p> : null}
            {!failed && rows && rows.length > 0 ? (
                <ol className="ms-tree-rank">
                    {rows.map((row) => (
                        <li key={`${row.rank}-${row.name}`}>
                            <b>{row.name}</b>
                            <span>{row.score}</span>
                        </li>
                    ))}
                </ol>
            ) : null}
            <p style={{ fontSize: 13, color: '#9fe3ff' }}>اللي ظاهر هنا طلبة لعبوا فعلاً على البرنامج.</p>
        </section>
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
