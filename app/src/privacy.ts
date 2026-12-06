/* حدود الخصوصية قبل أي طلب للموظف.
   المفتاح على الخطة المجانية: شروط جوجل للخطة غير المدفوعة بتقول إن الطلبات
   ممكن تُستخدم لتحسين المنتجات وممكن يراجعها بشر. فممنوع أي حاجة تعرّف طالب
   تدخل الطلب: اسم، رقم تليفون، إيميل، رقم قومي، أو صفوف درجات وفلوس.
   الحساب في كود البرنامج، مش بسؤال الموديل. */

export const PRIVACY_NOTE_AR =
    'الطلبات اللي بتروح للموظفين بتتنفذ بموديل على خطة مجانية، فممنوع فيها اسم طالب أو رقم تليفون أو إيميل أو رقم قومي أو درجات أو فلوس. اكتب الطلب عن المنهج أو عن الشغل نفسه.';

const PATTERNS: { name: string; pattern: RegExp }[] = [
    { name: 'رقم تليفون', pattern: /(?:\+?\d[\d\s()\-]{7,}\d)/ },
    { name: 'إيميل', pattern: /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/ },
    { name: 'رقم قومي', pattern: /\b\d{14}\b/ },
];

export function privacyFindings(text: string): string[] {
    const value = String(text || '');
    return PATTERNS.filter((item) => item.pattern.test(value)).map((item) => item.name);
}

/* بيرجّع سبب المنع بالعربي، أو نص فاضي لو الطلب سليم. */
export function privacyBlockedReason(text: string): string {
    const findings = privacyFindings(text);
    if (!findings.length) return '';
    return `الطلب فيه ${findings.join(' و ')}. البيانات الشخصية مابتتبعتش للموديل على الخطة المجانية. اكتب الطلب عن المنهج أو الشغل نفسه من غير بيانات طالب.`;
}
