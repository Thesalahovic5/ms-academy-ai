// The exam and notes library, inside the company app.
// Source: his own library.json from Google Drive (43 files, exported 5 Dec 2026).
// Swapping the data layer: replace LIBRARY_ITEMS below with the library owner's export,
// or set LIBRARY_URL and the loader will fetch and merge it at runtime.

export type LibraryItem = {
    grade: string;
    cat: string;
    name: string;
    pages?: number;
    link?: string;
    curr?: 'منهج الوزارة' | 'بلس';
};

export const LIBRARY_SOURCE = {
    kind: 'drive' as const,
    file: 'library.json',
    exportedAt: '2026-12-05',
};

export const GRADES = [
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

export const GRADE_AR: Record<string, string> = {
    'Prim 3': 'تالتة ابتدائي',
    'Prim 4': 'رابعة ابتدائي',
    'Prim 5': 'خامسة ابتدائي',
    'Prim 6': 'سادسة ابتدائي',
    'Prep 1': 'أولى إعدادي',
    'Prep 2': 'تانية إعدادي',
    'Prep 3': 'تالتة إعدادي',
    'Sec 1': 'أولى ثانوي',
    'Sec 2': 'تانية ثانوي',
    'Sec 3': 'تالتة ثانوي',
};

export const CATS = ['امتحانات', 'مراجعات', 'ملخصات وأوراق', 'مراجع', 'فيديوهات'];

export const LIBRARY_ITEMS: LibraryItem[] = [
    { grade: 'Prep 1', cat: 'امتحانات', name: 'Prep 1 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1c3m_hQ6tbhxEf57m0X3c-s5w6QKENLWV/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'امتحانات', name: 'Prep 1 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1CdE5BPqAPfDDQfGrSEHgqdOAxgu2ss3Q/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'امتحانات', name: 'Prep 1 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1e39Woqheb6CR4mRM4dHXi39Cqgj6RKPN/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'مراجعات', name: 'Hello Plus - Prep 1 - Final Revision T1 2027.pdf', pages: 36, link: 'https://drive.google.com/file/d/1y33ghyRod7cJ37CsYES05OM0fzotYK2W/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'امتحانات', name: 'Prep 2 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1Sp5xV3W328C8vTwRuWSMg182838pZAi1/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'امتحانات', name: 'Prep 2 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1iomZ_luGK6isGQ-oBA4ZNCgoH_KmYF_V/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'امتحانات', name: 'Prep 2 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1kjyslr-33qkc1BqiKacNIALzIvoQfb_L/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'مراجعات', name: 'Hello Plus - Prep 2 - Final Revision T1 2027.pdf', pages: 37, link: 'https://drive.google.com/file/d/1o7py9ZHrvzWBo-Hn0Yx5A1ScB70Dv3uG/view?usp=drivesdk' },
    { grade: 'Prep 3', cat: 'امتحانات', name: 'Prep 3 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/17KhHqXtH4ij6b2oh0db7WefiDHkto77d/view?usp=drivesdk' },
    { grade: 'Prep 3', cat: 'امتحانات', name: 'Prep 3 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1HgRd5Hax6FbKZ-T1-U5vwxCmMFw-dJz9/view?usp=drivesdk' },
    { grade: 'Prep 3', cat: 'امتحانات', name: 'Prep 3 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1m8SlQ7J_vyHCfAlK-1ARApmHEVOh1xJC/view?usp=drivesdk' },
    { grade: 'Prim 3', cat: 'امتحانات', name: 'Prim 3 U3 T1.pdf', pages: 2, link: 'https://drive.google.com/file/d/1JTm85f6elZdcrwt9cmB2s-bq6VRRTYfr/view?usp=drivesdk' },
    { grade: 'Prim 3', cat: 'امتحانات', name: 'Prim 3 U4 T1.pdf', pages: 2, link: 'https://drive.google.com/file/d/17BazdXfdBaRfQYP3IVQMZtCEKA_2YaAQ/view?usp=drivesdk' },
    { grade: 'Prim 3', cat: 'امتحانات', name: 'Prim 3 U5 T1.pdf', pages: 2, link: 'https://drive.google.com/file/d/1Ky857l-GbFKDbtTUGYiQo8nWZ8UErSKh/view?usp=drivesdk' },
    { grade: 'Prim 4', cat: 'امتحانات', name: 'Prim 4 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1jsLGMQrf_qRi5aZ3wovoo75zi3rKlI-W/view?usp=drivesdk' },
    { grade: 'Prim 4', cat: 'امتحانات', name: 'Prim 4 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/17Zo4Y-oA65DMGu7MUNzbyOQX6gfOEy28/view?usp=drivesdk' },
    { grade: 'Prim 4', cat: 'امتحانات', name: 'Prim 4 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1oRCBgqGoQ-sHIT-kECSb2IR5or7BBPPF/view?usp=drivesdk' },
    { grade: 'Prim 4', cat: 'مراجعات', name: 'Connect Plus - Prim 4 - Final Revision T1 2027.pdf', pages: 32, link: 'https://drive.google.com/file/d/1keUaQUJzSqKWSWOI52pBJ30sSrN4KtGz/view?usp=drivesdk' },
    { grade: 'Prim 5', cat: 'امتحانات', name: 'Prim 5 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1r3QwuR5G5Xo5bh4Jyj1C3W0G80zBpRZp/view?usp=drivesdk' },
    { grade: 'Prim 5', cat: 'امتحانات', name: 'Prim 5 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1F3eQ5jvttaM9dzRDlIJEqsFMKb9wV68G/view?usp=drivesdk' },
    { grade: 'Prim 5', cat: 'امتحانات', name: 'Prim 5 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1uN5fKw741H_xa7Qaqx0jVdpl0lBdtTRG/view?usp=drivesdk' },
    { grade: 'Prim 5', cat: 'مراجعات', name: 'Connect Plus - Prim 5 - Final Revision T1 2027.pdf', pages: 30, link: 'https://drive.google.com/file/d/1m8ZXPCmVdio8GEZ-yDXhc2BkMoCn3wC-/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'امتحانات', name: 'Prim 6 U3 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1A7us0hdUYx2_xsjmKBc1aXVsK0bWtTxn/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'امتحانات', name: 'Prim 6 U4 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1vkVScBdpFqN9H_iqunKvaLabzyPd6rm1/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'امتحانات', name: 'Prim 6 U5 T1.pdf', pages: 4, link: 'https://drive.google.com/file/d/1nUE6ty5puRg9AJkz51Zs7S3lR8OT1xki/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'مراجعات', name: 'Connect Plus - Prim 6 - Final Revision T1 2027.pdf', pages: 27, link: 'https://drive.google.com/file/d/1YLwkl-SPibnPG4n3etYaeYdr28klhLQY/view?usp=drivesdk' },
    { grade: 'Sec 2', cat: 'امتحانات', name: 'Baccalaureate Sec 2 U1-3 Exam - Student.pdf', pages: 5, link: 'https://drive.google.com/file/d/1OESx9tVpwMizsrqF91AIu3p5n4hnusAe/view?usp=drivesdk' },
    { grade: 'Sec 2', cat: 'امتحانات', name: 'Baccalaureate Sec 2 U1-3 Exam - Answers.pdf', pages: 5, link: 'https://drive.google.com/file/d/1Cn49Jf_dN9c_Low33qAP8LU6vq_qn2qc/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'مراجعات', name: 'Prim 6 - Revision - Student.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1SY7Fysligt_6Kmc8zH7gD_11anYR1SO6/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'مراجعات', name: 'Prim 6 - Revision - Answers.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1oLBNVUoSjsJH4CuvRuF0Qay99mY2TTbv/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'مراجعات', name: 'Prim 6 - Units 1-6 Revision - Student.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1YW5r4dx-DEL_pWPPovhWIw56yLsHdIeD/view?usp=drivesdk' },
    { grade: 'Prim 6', cat: 'مراجعات', name: 'Prim 6 - Units 1-6 Revision - Answers.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1WVxZF65GAaFWTXoDQH6QyoZADWeCOqTa/view?usp=drivesdk' },
    { grade: 'Sec 2', cat: 'امتحانات', name: 'Baccalaureate - Units 1-3 - Exam - Models A B C.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1262ZpWcqSWy6hg18iNeGtC7teLJHxDYM/view?usp=drivesdk' },
    { grade: 'Sec 2', cat: 'امتحانات', name: 'Baccalaureate - Units 1-3 - Answer Key.pdf', pages: undefined, link: 'https://drive.google.com/file/d/11dkVoNpsVWfF_DJENwbM30skrvp-UjK8/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'ملخصات وأوراق', name: 'Prep 1 - Units 1+2 Quick Review Sheet.pdf', pages: undefined, link: 'https://drive.google.com/file/d/1h1ACgy-WUbVbPfLtYLwK4NakpzwHgQ83/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'فيديوهات', name: 'فيديو مراجعة يونت 1 و 2 - أولى إعدادي', pages: undefined, link: 'https://drive.google.com/file/d/1OUEUtH5bIQhfSWyxkwaEj_GognIWtLHB/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'فيديوهات', name: 'ريل مراجعة يونت 1 و 2 - أولى إعدادي', pages: undefined, link: 'https://drive.google.com/file/d/1RKRMi5KvSK6rCrHLKZwC7eAc4GN62oxI/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'فيديوهات', name: 'Prep 1 - Units 1 and 2 - Whiteboard Review', pages: undefined, link: 'https://drive.google.com/file/d/19QivE9v66rltZqAQVCQvCqND9gD9pVYs/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'فيديوهات', name: 'Prep 2 - Hello Plus - Revision', pages: undefined, link: 'https://drive.google.com/file/d/1xiQvL0lc66FhFFqEV_DCJD3VxU5alv0D/view?usp=drivesdk' },
    { grade: 'Prep 2', cat: 'فيديوهات', name: 'Prep 2 - Hello Plus - Reel', pages: undefined, link: 'https://drive.google.com/file/d/1E_GAgojbYHQNWKhSAlcKU9Tty3hdxeWc/view?usp=drivesdk' },
    { grade: 'Sec 1', cat: 'فيديوهات', name: 'Lesson 1 - Vocabulary - Present Continuous', pages: undefined, link: 'https://drive.google.com/file/d/1bns1ZXQbYlljIR_FvDKZB_Fr_XSKj43q/view?usp=drivesdk' },
    { grade: 'Prep 1', cat: 'فيديوهات', name: 'Dialogue - Whiteboard', pages: undefined, link: 'https://drive.google.com/file/d/1aNL7BQm_d_Ge_vvI0NsslzgkkSEIiIhs/view?usp=drivesdk' },
    { grade: 'Sec 2', cat: 'فيديوهات', name: 'Poetry - Whiteboard', pages: undefined, link: 'https://drive.google.com/file/d/1oX8mC8we1BNpwxMgyF2xKxSz58f820X1/view?usp=drivesdk' },
];

export function gradeLabel(grade: string) {
    return GRADE_AR[grade] || grade;
}

export function displayName(item: LibraryItem) {
    return item.name.replace(/\.pdf$/i, '');
}

export function countBy<T extends string>(list: LibraryItem[], key: (item: LibraryItem) => T) {
    const out: Record<string, number> = {};
    for (const item of list) {
        const k = key(item);
        out[k] = (out[k] || 0) + 1;
    }
    return out;
}
