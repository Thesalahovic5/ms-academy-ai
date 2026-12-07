/* مقارنة إجابة الطالب بالمفتاح: من غير حساسية لحالة الحروف، ولا للمسافات الزيادة،
   ولا للنقط والفواصل، ولا للترقيم اللي قبله زي "أ)". */

const AR_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

export function normalise(text: string): string {
    return String(text || '')
        .replace(AR_DIACRITICS, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .toLowerCase()
        .replace(/^\s*[a-d1-4]\s*[).\-:]\s*/, '')
        .replace(/[.,!?;:'"“”«»()\[\]{}\-–—]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/* «اختار اتنين» إجابتها اتنين: بنقارن المجموعة كلها، مش كل إجابة لوحدها. */
export function sameAnswer(student: string[], correct: string[]): boolean {
    const mine = student.map(normalise).filter(Boolean).sort();
    const key = correct.map(normalise).filter(Boolean).sort();
    if (!mine.length || !key.length) return false;
    return mine.join('|') === key.join('|');
}

/* نص الإجابة اللي بيتكتب في خانة واحدة: الإجابات المتعددة بينهم شرطة. */
export function splitAnswer(text: string): string[] {
    return String(text || '')
        .split(/\s*\/\s*/)
        .map((part) => part.trim())
        .filter(Boolean);
}
