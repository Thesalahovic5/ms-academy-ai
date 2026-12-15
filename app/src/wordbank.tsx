/* كلمات المنهج من تطبيق المستر: بتتحمّل مرة واحدة بس لما الشاشة تفتح،
   وبتدخل الطلب كامل بدل ما المالك يكتب الكلمات بإيده.
   الملف نفسه words.json جنب الصفحة، فمابيزوّدش حجم البرنامج. */
import React, { useEffect, useState } from 'react';

type WordUnit = { n: number; t: string; w: [string, string][] };
type WordGrade = { g: number; ar: string; units: WordUnit[] };
type WordBook = { grades: WordGrade[] };

let cache: WordBook | null = null;
let inFlight: Promise<WordBook> | null = null;

async function loadWords(): Promise<WordBook> {
    if (cache) return cache;
    if (!inFlight) {
        inFlight = fetch('./words.json')
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
            .then((data: WordBook) => {
                cache = data;
                return data;
            })
            .finally(() => {
                inFlight = null;
            });
    }
    return inFlight;
}

export function WordBank({ lang, onUse }: { lang: 'ar' | 'en'; onUse: (text: string) => void }) {
    const ar = lang === 'ar';
    const [book, setBook] = useState<WordBook | null>(cache);
    const [grade, setGrade] = useState(0);
    const [unit, setUnit] = useState(0);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (cache) return;
        let alive = true;
        loadWords()
            .then((data) => {
                if (!alive) return;
                setBook(data);
                const first = data.grades.find((item) => item.g === 11);
                setGrade(first ? first.g : data.grades[0].g);
            })
            .catch(() => {
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
        };
    }, []);

    if (failed) return null;
    if (!book) return <p className="ms-note">{ar ? 'بنجهّز كلمات المنهج…' : 'Loading curriculum words…'}</p>;

    const currentGrade = book.grades.find((item) => item.g === grade) || book.grades[0];
    const currentUnit = currentGrade.units.find((item) => item.n === unit) || currentGrade.units[0];
    const words = currentUnit ? currentUnit.w : [];
    const shown = words.slice(0, 60);

    const use = () => {
        const list = words.slice(0, 40).map((word) => (word[1] ? `${word[0]} (${word[1]})` : word[0]));
        const head = ar
            ? `اعمل تدريب مفردات على ${currentUnit.t} — ${currentGrade.ar} بالكلمات دي من المنهج، وحط معانيها بالعربي في الإجابات: `
            : `Build a vocabulary exercise on ${currentUnit.t} — ${currentGrade.ar} using these curriculum words, with Arabic meanings in the key: `;
        onUse(head + list.join('، '));
    };

    return (
        <div className="ms-wordbank">
            <div className="ms-wordbank-head">
                <b>{ar ? 'كلمات المنهج' : 'Curriculum words'}</b>
                <span className="ms-note">{ar ? 'من تطبيق المستر — نفس الوحدات اللي بتدرّسها' : 'From El-Moasser — the units you teach'}</span>
            </div>
            <div className="ms-wordbank-picks">
                <select
                    value={currentGrade.g}
                    onChange={(event) => {
                        setGrade(Number(event.target.value));
                        setUnit(0);
                    }}
                >
                    {book.grades.map((item) => (
                        <option value={item.g} key={item.g}>
                            {item.ar}
                        </option>
                    ))}
                </select>
                <select value={currentUnit ? currentUnit.n : 0} onChange={(event) => setUnit(Number(event.target.value))}>
                    {currentGrade.units.map((item) => (
                        <option value={item.n} key={item.n}>
                            {item.t}
                        </option>
                    ))}
                </select>
            </div>
            <div className="ms-wordbank-list">
                {shown.map((word, index) => (
                    <span className="ms-wordbank-word" key={`${word[0]}-${index}`}>
                        <b>{word[0]}</b>
                        {word[1] ? <i>{word[1]}</i> : null}
                    </span>
                ))}
            </div>
            <p className="ms-note">
                {ar
                    ? `${words.length} كلمة في ${currentUnit ? currentUnit.t : ''}. أول ${Math.min(40, words.length)} هما اللي بينزلوا في الطلب.`
                    : `${words.length} words in ${currentUnit ? currentUnit.t : ''}. The first ${Math.min(40, words.length)} go into the request.`}
            </p>
            <button type="button" className="ms-btn ms-btn-ghost" onClick={use} disabled={!words.length}>
                {ar ? 'حط الكلمات دي في الطلب' : 'Put these words in the request'}
            </button>
        </div>
    );
}
