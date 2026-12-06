/* ترتيب الصفوف الدراسية زي ما بيتدرّسوا: ابتدائي ثم إعدادي ثم ثانوي.
   أي قايمة صفوف في البرنامج بتترتب من هنا، مش من ترتيب ملف التصدير. */

export const GRADE_ORDER = [
    'Prim 3',
    'Prim 4',
    'Prim 5',
    'Prim 6',
    'Prep 1',
    'Prep 2',
    'Prep 3',
    'Sec 1',
    'Sec 2',
    'Sec 3',
];

export function gradeRank(grade: string) {
    const index = GRADE_ORDER.indexOf(grade);
    return index === -1 ? GRADE_ORDER.length + 1 : index;
}

export function sortGrades<T extends { grade: string }>(rows: T[]): T[] {
    return [...rows].sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade));
}

export function uniqueGrades(values: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const value of values) {
        if (!value || seen.has(value)) continue;
        seen.add(value);
        out.push(value);
    }
    return out.sort((a, b) => gradeRank(a) - gradeRank(b));
}
