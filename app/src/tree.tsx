import React, { useState } from 'react';
import { Link } from '@instinct/files';
import { EmployeesScreen } from './shell';
import type { Lang } from './shell';
import { StudentsScreen } from './students';
import { ApprovalCenter, EducationStudio } from './screens';
import { FinanceScreen } from './finance';
import { MaktabaScreen } from './maktaba';

type Area = {
    key: string;
    label: string;
    render: (lang: Lang) => React.ReactNode;
};

/* ساحة الموظفين: شغل الشركة كله جوه إطاره — نفس البانل الكحلي بحدود دهبي */
const AREAS: Area[] = [
    { key: 'students', label: 'الطلاب', render: (lang) => <StudentsScreen lang={lang} /> },
    { key: 'team', label: 'الموظفين', render: (lang) => <EmployeesScreen lang={lang} /> },
    { key: 'approvals', label: 'الموافقات', render: (lang) => <ApprovalCenter lang={lang} /> },
    { key: 'studio', label: 'الاستوديو', render: (lang) => <EducationStudio lang={lang} /> },
    { key: 'library', label: 'المكتبة', render: (lang) => <MaktabaScreen lang={lang} /> },
    { key: 'money', label: 'الحسابات', render: (lang) => <FinanceScreen lang={lang} /> },
];

export function StaffHome({ lang }: { lang: Lang }) {
    const [active, setActive] = useState(AREAS[0].key);
    const area = AREAS.find((item) => item.key === active) || AREAS[0];

    return (
        <div className="ms-tree ms-staff" dir="rtl">
            <header>
                <div className="brand">
                    MS ACADEMY
                    <small>مستر محمد صلاح · 01555537241</small>
                </div>
                <Link className="ghost" to="/">
                    رجوع للبرنامج ↗
                </Link>
            </header>

            <nav className="ms-staff-nav">
                {AREAS.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        className={`ms-staff-tab${active === item.key ? ' active' : ''}`}
                        onClick={() => setActive(item.key)}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            <div className="ms-tree-body">
                <section className="panel wide show staff">
                    <div className="area-head">
                        <h2>{area.label}</h2>
                        <Link className="ghost" to={AREA_ROUTE[area.key] || '/'}>
                            الشكل الكامل ↗
                        </Link>
                    </div>
                    <div className="ms-tree-screen">{area.render(lang)}</div>
                </section>
            </div>
        </div>
    );
}

const AREA_ROUTE: Record<string, string> = {
    students: '/students',
    team: '/employees',
    approvals: '/approvals',
    studio: '/studio',
    library: '/maktaba',
    money: '/finance',
};
