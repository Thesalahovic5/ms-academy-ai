// MS ACADEMY AI — Edge Function: app-watch
//
// مدير التطبيقات: بيفحص كل برنامج في سجل الشركة ويحفظ النتيجة في app_checks.
// الفحص من السيرفر لأن المتصفح مايقدرش يقرا مواقع تانية (CORS).
// مابيغيّرش أي كود ومابينشرش أي حاجة: قراءة بس.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
/* المفتاح العام (publishable) بيتبعت من البرنامج مع الطلب، لأنه أصلاً في الصفحة.
   PostgREST بيطلبه في هيدر apikey مع توكن صاحب الحساب. */
const FALLBACK_PUBLIC_KEY = 'sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e';
const TIMEOUT_MS = 12000;

const APPS: { id: string; url: string }[] = [
    { id: 'academy', url: 'https://thesalahovic5.github.io/ms-academy-ai/' },
    { id: 'attendance', url: 'https://mr-mohamed-attendance.surge.sh' },
    { id: 'assistants', url: 'https://mr-mohamed-assistants.surge.sh' },
    { id: 'maktaba', url: 'https://mr-mohamed-maktaba.surge.sh' },
    { id: 'exams', url: 'https://mr-mohamed-exams.surge.sh' },
    { id: 'kids', url: 'https://waqt-net3alem-kids-22nov.surge.sh' },
    { id: 'beitna', url: 'https://beitna-mr-mohamed.surge.sh' },
    { id: 'mazaq', url: 'https://waqt-almazak.surge.sh' },
    { id: 'classdesk', url: 'https://classdesk-stage.surge.sh' },
    { id: 'adhkar', url: 'https://adhkar-mr-mohamed.surge.sh' },
];

const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
};

const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' } });

async function fetchWithTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        return await fetch(url, { signal: controller.signal, headers: { 'cache-control': 'no-cache' } });
    } finally {
        clearTimeout(timer);
    }
}

type Check = {
    app_id: string;
    ok: boolean;
    http_status: number | null;
    ms: number | null;
    version: string | null;
    last_modified: string | null;
    note: string | null;
};

async function checkApp(app: { id: string; url: string }): Promise<Check> {
    const started = Date.now();
    try {
        const response = await fetchWithTimeout(app.url);
        const ms = Date.now() - started;
        const lastModified = response.headers.get('last-modified');
        let version: string | null = null;
        try {
            const base = app.url.endsWith('/') ? app.url : app.url + '/';
            const v = await fetchWithTimeout(new URL('version.json', base).toString());
            if (v.ok) {
                const body = await v.json();
                version = String(body?.version || body?.versionName || '').slice(0, 40) || null;
            }
        } catch (_problem) {
            version = null;
        }
        return {
            app_id: app.id,
            ok: response.ok,
            http_status: response.status,
            ms,
            version,
            last_modified: lastModified ? new Date(lastModified).toISOString().slice(0, 10) : null,
            note: response.ok ? null : 'HTTP ' + response.status,
        };
    } catch (problem) {
        return {
            app_id: app.id,
            ok: false,
            http_status: null,
            ms: Date.now() - started,
            version: null,
            last_modified: null,
            note: String((problem as Error)?.message || problem).slice(0, 200),
        };
    }
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' && req.method !== 'GET') return json(405, { ok: false, error: 'method' });
    if (!SUPABASE_URL || !SERVICE_KEY) return json(503, { ok: false, error: 'not_configured' });

    let publicKey = FALLBACK_PUBLIC_KEY;
    try {
        const peek = await req.clone().json();
        if (peek && typeof peek.apikey === 'string' && peek.apikey) publicKey = peek.apikey;
    } catch (_problem) {
        publicKey = FALLBACK_PUBLIC_KEY;
    }
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return json(401, { ok: false, error: 'no_token' });
    let ownerId = '';
    if (token !== SERVICE_KEY) {
        const who = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { authorization: 'Bearer ' + token, apikey: SERVICE_KEY } });
        if (!who.ok) return json(401, { ok: false, error: 'bad_token' });
        ownerId = String((await who.json())?.id || '');
        if (!ownerId) return json(401, { ok: false, error: 'no_user' });
    }

    const results: Check[] = [];
    for (const app of APPS) results.push(await checkApp(app));

    if (ownerId) {
        const rows = results.map((row) => ({ ...row, owner_id: ownerId }));
        /* بنكتب بتوكن صاحب الحساب نفسه، مش بمفتاح خدمة: سياسة القاعدة بتسمح
           لصاحب الحساب بس إنه يكتب صفوفه هو. */
        const saved = await fetch(SUPABASE_URL + '/rest/v1/app_checks', {
            method: 'POST',
            headers: { apikey: publicKey, authorization: 'Bearer ' + token, 'content-type': 'application/json', prefer: 'return=minimal' },
            body: JSON.stringify(rows),
        });
        if (!saved.ok) return json(500, { ok: false, error: 'save ' + saved.status + ' ' + (await saved.text()).slice(0, 120) });
    }

    return json(200, {
        ok: true,
        checked: results.length,
        down: results.filter((row) => !row.ok).map((row) => row.app_id),
        results,
    });
});

