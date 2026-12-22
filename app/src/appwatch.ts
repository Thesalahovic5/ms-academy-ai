/* مدير التطبيقات: سجل كل برامج الشركة، والفحص الحقيقي بتاعها، والاقتراحات.
   الفحص نفسه بيتعمل على السيرفر (دالة app-watch) لأن المتصفح ماينفعش يقرا
   مواقع تانية من غير CORS. الصفحة بتقرا آخر نتيجة من الجدول. */
import { FUNCTIONS_URL, readSession, SUPABASE_KEY, SUPABASE_URL } from './db';

export type WatchedApp = {
    id: string;
    name: string;
    url: string | null;
    what: string;
    /* web = صفحة على النت، apk = تطبيق أندرويد بيتنزّل ويتثبت، مفيش لينك يتفحص. */
    kind: 'web' | 'apk';
};

/* سجل البرامج: كل برنامج عملناه ليه، ولينكه الحقيقي. */
export const WATCHED_APPS: WatchedApp[] = [
    { id: 'academy', name: 'MS ACADEMY', url: 'https://thesalahovic5.github.io/ms-academy-ai/', what: 'البرنامج ده نفسه: الموظفين والملفات والموافقات', kind: 'web' },
    { id: 'attendance', name: 'برنامج الحضور والطلاب', url: 'https://mr-mohamed-attendance.surge.sh', what: 'المجموعات والطلاب والحضور والفلوس', kind: 'web' },
    { id: 'assistants', name: 'برنامج المساعدين', url: 'https://mr-mohamed-assistants.surge.sh', what: 'شغل المساعدين والمتابعة', kind: 'web' },
    { id: 'maktaba', name: 'المكتبة', url: 'https://mr-mohamed-maktaba.surge.sh', what: 'الامتحانات والمذكرات والملفات', kind: 'web' },
    { id: 'exams', name: 'موقع الامتحانات', url: 'https://mr-mohamed-exams.surge.sh', what: 'الامتحانات الأونلاين للطلبة', kind: 'web' },
    { id: 'kids', name: 'المنقذ (الولاد)', url: 'https://waqt-net3alem-kids-22nov.surge.sh', what: 'تعلم الولاد باللعب والامتحانات', kind: 'web' },
    { id: 'beitna', name: 'بيتنا', url: 'https://beitna-mr-mohamed.surge.sh', what: 'برنامج البيت والمنهج', kind: 'web' },
    { id: 'mazaq', name: 'المذاق', url: 'https://waqt-almazak.surge.sh', what: 'برنامج المذاق', kind: 'web' },
    { id: 'classdesk', name: 'ClassDesk', url: 'https://classdesk-stage.surge.sh', what: 'النسخة اللي تتباع لمدرسين تانيين', kind: 'web' },
    { id: 'adhkar', name: 'رفيق الذكر', url: 'https://adhkar-mr-mohamed.surge.sh', what: 'أذكار ومواقيت', kind: 'web' },
    { id: 'lostworlds', name: 'لعبة الطلبة', url: 'https://files.instinct.com/fa1e23w9rbuo-the-lost-worlds', what: 'لعبة المغامرات اللي بتتفتح من اللينك', kind: 'web' },
    { id: 'router', name: 'الراوتر', url: null, what: 'إعدادات شبكة البيت والتحكم فيها', kind: 'apk' },
];

export type AppCheck = {
    app_id: string;
    ok: boolean;
    http_status: number | null;
    ms: number | null;
    version: string | null;
    last_modified: string | null;
    note: string | null;
    checked_at: string;
};

export type AppProposal = {
    id: string;
    app_id: string;
    title: string;
    reason: string;
    status: 'proposed' | 'handed' | 'done';
    created_at: string;
    handed_at: string | null;
};

function authHeaders(): Record<string, string> {
    const session = readSession();
    return {
        apikey: SUPABASE_KEY,
        authorization: `Bearer ${session ? session.access_token : SUPABASE_KEY}`,
        'content-type': 'application/json',
    };
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...authHeaders(), ...(init?.headers || {}) } });
    if (!response.ok) throw new Error(`${response.status}: ${(await response.text()).slice(0, 200)}`);
    const text = await response.text();
    return (text ? JSON.parse(text) : null) as T;
}

/* آخر فحص لكل برنامج: بنقرا آخر ٢٠٠ صف وناخد الأحدث لكل app_id. */
export async function listChecks(): Promise<Record<string, AppCheck>> {
    const rows = await api<AppCheck[]>('app_checks?select=app_id,ok,http_status,ms,version,last_modified,note,checked_at&order=checked_at.desc&limit=200');
    const latest: Record<string, AppCheck> = {};
    for (const row of rows) if (!latest[row.app_id]) latest[row.app_id] = row;
    return latest;
}

export async function listProposals(): Promise<AppProposal[]> {
    return api<AppProposal[]>('app_proposals?select=id,app_id,title,reason,status,created_at,handed_at&order=created_at.desc&limit=100');
}

export async function addProposal(appId: string, title: string, reason: string): Promise<void> {
    await api('app_proposals', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ app_id: appId, title: title.trim(), reason: reason.trim() }),
    });
}

export async function handProposal(id: string): Promise<void> {
    await api(`app_proposals?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'handed', handed_at: new Date().toISOString() }),
    });
}

/* الفحص: بينادي الدالة اللي بتقرا المواقع فعليًا وبتحفظ النتيجة. */
export async function runCheck(): Promise<{ checked: number; down: string[] }> {
    const session = readSession();
    const response = await fetch(`${FUNCTIONS_URL}/apps-watch`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${session ? session.access_token : SUPABASE_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ apikey: SUPABASE_KEY }),
    });
    const body = (await response.json().catch(() => ({}))) as { ok?: boolean; checked?: number; down?: string[]; error?: string };
    if (!response.ok || body.ok === false) throw new Error(body.error || `app-watch ${response.status}`);
    return { checked: Number(body.checked || 0), down: body.down || [] };
}

export type AppRequest = {
    id: string;
    app_id: string;
    body: string;
    detail: string;
    status: 'received' | 'handed' | 'shipped';
    created_at: string;
    handed_at: string | null;
    shipped_at: string | null;
};

export async function listRequests(): Promise<AppRequest[]> {
    return api<AppRequest[]>('app_requests?select=id,app_id,body,detail,status,created_at,handed_at,shipped_at&order=created_at.desc&limit=100');
}

export async function addRequest(appId: string, body: string, detail: string): Promise<void> {
    await api('app_requests', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ app_id: appId, body: body.trim(), detail: detail.trim() }),
    });
}

export async function handRequest(id: string): Promise<void> {
    await api(`app_requests?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'handed', handed_at: new Date().toISOString() }),
    });
}

export const appById = (id: string) => WATCHED_APPS.find((app) => app.id === id);
