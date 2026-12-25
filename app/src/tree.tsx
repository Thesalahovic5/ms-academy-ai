import React, { useRef, useState } from 'react';
import { Link } from '@instinct/files';
import { EmployeesScreen, Lang } from './shell';
import { StudentsScreen } from './students';
import { ApprovalCenter, EducationStudio } from './screens';
import { FinanceScreen } from './finance';
import { MaktabaScreen } from './maktaba';

type Area = {
    key: string;
    label: string;
    route: string;
    x: number;
    y: number;
    render: (lang: Lang) => React.ReactNode;
};

/* نفس مكان الفروع في شجرة البرنامج بالظبط */
const AREAS: Area[] = [
    { key: 'students', label: 'الطلاب', route: '/students', x: 19, y: 36, render: (lang) => <StudentsScreen lang={lang} /> },
    { key: 'exams', label: 'الامتحانات', route: '/studio', x: 82, y: 36, render: (lang) => <EducationStudio lang={lang} /> },
    { key: 'library', label: 'المكتبة', route: '/maktaba', x: 50, y: 54.5, render: (lang) => <MaktabaScreen lang={lang} /> },
    { key: 'team', label: 'الموظفين', route: '/employees', x: 18, y: 59.5, render: (lang) => <EmployeesScreen lang={lang} /> },
    { key: 'money', label: 'الحسابات', route: '/finance', x: 84, y: 59.5, render: (lang) => <FinanceScreen lang={lang} /> },
    { key: 'approvals', label: 'الموافقات', route: '/approvals', x: 68, y: 75.5, render: (lang) => <ApprovalCenter lang={lang} /> },
];

export function TreeHome({ lang }: { lang: Lang }) {
    const [active, setActive] = useState(AREAS[0].key);
    const [spot, setSpot] = useState({ x: AREAS[0].x, y: AREAS[0].y });
    const [walking, setWalking] = useState(false);
    const [flip, setFlip] = useState(false);
    const [bubble, setBubble] = useState({ show: false, text: '' });
    const timer = useRef<number | null>(null);

    const area = AREAS.find((item) => item.key === active) || AREAS[0];

    function tapSpot(item: Area) {
        if (timer.current) window.clearTimeout(timer.current);
        setFlip(item.x < spot.x);
        setSpot({ x: item.x, y: item.y });
        setWalking(true);
        setBubble({ show: true, text: item.label });
        timer.current = window.setTimeout(() => {
            setWalking(false);
            setActive(item.key);
            document.querySelector('.ms-tree-body')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 1000);
    }

    return (
        <div className="ms-tree" dir="rtl">
            <header>
                <div className="brand">
                    MS ACADEMY
                    <small>مستر محمد صلاح · 01555537241</small>
                </div>
                <div className="ver">نسخة الموظفين</div>
            </header>

            <div className="hint">👆 دوس على أي فرع، الولد هيروح له ويفتح لك شغل الفرع ده تحت الشجرة.</div>

            <div className="stage">
                <img className="bg" src="./program/tree.webp" alt="شجرة البرنامج" />
                {AREAS.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        className={`hot${active === item.key ? ' active' : ''}`}
                        style={{ left: `${item.x}%`, top: `${item.y}%` }}
                        aria-label={item.label}
                        onClick={() => tapSpot(item)}
                    />
                ))}
                <div className={`boy${walking ? ' walking' : ''}${flip ? ' flip' : ''}`} style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
                    <div className="inner">
                        <img src="./program/boy.webp" alt="" />
                    </div>
                </div>
                <div className={`bubble${bubble.show ? ' show' : ''}`} style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
                    {bubble.text}
                </div>
            </div>

            <div className="ms-tree-body">
                <section className="panel wide show">
                    <div className="area-head">
                        <h2>{area.label}</h2>
                        <Link className="ghost" to={area.route}>
                            الشكل الكامل ↗
                        </Link>
                    </div>
                    <div className="ms-tree-screen">{area.render(lang)}</div>
                </section>
            </div>
        </div>
    );
}
