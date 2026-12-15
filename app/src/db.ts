import { asTemplate, docHtml, examHtml, parseExam, TemplateId } from './examdoc';
/* اتصال البرنامج بقاعدة بياناته الحقيقية (Supabase).
   المفتاح اللي هنا هو الـpublishable، آمن في المتصفح.
   الحماية الحقيقية في القاعدة نفسها: كل صف مربوط بصاحب الحساب (auth.uid)
   وسياسات RLS مابتسمحش لأي حد تاني يقرأ أو يكتب. */

export const SUPABASE_URL = 'https://nvgjoudgbycktynujbin.supabase.co';
export const FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;
export const SUPABASE_KEY = 'sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e';

const SESSION_KEY = 'ms-supabase-session.v1';

export type Session = {
    access_token: string;
    refresh_token: string;
    expires_at: number;
    email: string;
};

export function readSession(): Session | null {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const value = JSON.parse(raw) as Session;
        if (!value || !value.access_token) return null;
        return value;
    } catch (problem) {
        return null;
    }
}

function saveSession(session: Session | null) {
    if (!session) {
        localStorage.removeItem(SESSION_KEY);
        return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export class DbError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

async function failure(response: Response): Promise<DbError> {
    let code = '';
    let message = '';
    try {
        const data = (await response.json()) as { error?: string; error_code?: string; message?: string; msg?: string; hint?: string };
        code = String(data.error_code || data.error || '');
        message = String(data.message || data.msg || data.hint || '');
    } catch (problem) {
        /* الرد مش JSON */
    }
    return new DbError(response.status, code, message || `HTTP ${response.status}`);
}

export async function signIn(email: string, password: string): Promise<Session> {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
    });
    if (!response.ok) throw await failure(response);
    const data = (await response.json()) as { access_token: string; refresh_token: string; expires_in: number };
    const session: Session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000,
        email: email.trim(),
    };
    saveSession(session);
    return session;
}

export function signOut() {
    saveSession(null);
}

/* تجديد الجلسة مرة واحدة بس في نفس اللحظة.
   سبب العطل اللي وقف الشغل: أكتر من نداء بيوصلوا في نفس الثانية والتوكن خلص،
   فكل واحد بيطلب تجديد بنفس الـrefresh token. سوبابيز بتبدّل الـrefresh token
   مع أول تجديد، فالطلب التاني بيترفض ويتمسح منه الجلسة كلها — والمالك بيشوف
   «الجلسة انتهت» والشغل واقف في نصه. دلوقتي كل البرنامج بيستنى تجديد واحد. */
let refreshInFlight: Promise<string> | null = null;

async function refreshAccess(force: boolean): Promise<string> {
    const session = readSession();
    if (!session) throw new DbError(401, 'no_session', 'مفيش جلسة. سجّل الدخول الأول.');
    if (!force && Date.now() < session.expires_at) return session.access_token;
    if (!refreshInFlight) {
        refreshInFlight = (async () => {
            const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
                method: 'POST',
                headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' },
                body: JSON.stringify({ refresh_token: session.refresh_token }),
            });
            if (!response.ok) {
                /* الجلسة بتتمسح بس لما auth ترفض التوكن نفسه. لو النت قطع أو السيرفر
                   وقع، الجلسة بتفضل مكانها والشغل بيكمّل بعد ما النت يرجع. */
                if (response.status === 400 || response.status === 401 || response.status === 403) saveSession(null);
                throw await failure(response);
            }
            const data = (await response.json()) as { access_token: string; refresh_token: string; expires_in: number };
            const next: Session = {
                access_token: data.access_token,
                refresh_token: data.refresh_token,
                expires_at: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000,
                email: session.email,
            };
            saveSession(next);
            return next.access_token;
        })();
        const pending = refreshInFlight;
        void pending.finally(() => {
            if (refreshInFlight === pending) refreshInFlight = null;
        });
    }
    return refreshInFlight;
}

async function token(force = false): Promise<string> {
    return refreshAccess(force);
}

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const send = (access: string) =>
        fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
            ...init,
            headers: {
                apikey: SUPABASE_KEY,
                authorization: `Bearer ${access}`,
                'content-type': 'application/json',
                accept: 'application/json',
                ...(init.headers || {}),
            },
        });
    let response = await send(await token());
    if (response.status === 401) {
        /* التوكن كان لسه صالح لما قرأناه وانتهى في نفس الثانية: بنجدّد مرة وبنعيد النداء. */
        response = await send(await token(true));
    }
    if (!response.ok) throw await failure(response);
    if (response.status === 204) return undefined as unknown as T;
    /* PostgREST بيرجع 201 بجسم فاضي مع return=minimal — من غير السطر ده
       الـjson() بيرمي غلط بعد ما الصف يكون اتكتب فعلًا. */
    const text = await response.text();
    if (!text) return undefined as unknown as T;
    return JSON.parse(text) as T;
}

export type Student = {
    id: string;
    full_name: string;
    grade: string | null;
    academic_year: string | null;
    parent_name: string | null;
    parent_phone: string | null;
    group_name: string | null;
    enrollment_date: string | null;
    status: 'active' | 'archived';
    notes: string | null;
    created_at: string;
};

export async function listStudents(): Promise<Student[]> {
    return rest<Student[]>('students?select=*&order=created_at.desc');
}

export type StudentInput = {
    full_name: string;
    grade: string;
    parent_name: string;
    parent_phone: string;
    group_name: string;
    notes: string;
};

export async function addStudent(input: StudentInput): Promise<Student> {
    const rows = await rest<Student[]>('students', {
        method: 'POST',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify({
            full_name: input.full_name.trim(),
            grade: input.grade || null,
            parent_name: input.parent_name || null,
            parent_phone: input.parent_phone || null,
            group_name: input.group_name || null,
            notes: input.notes || null,
            status: 'active',
        }),
    });
    return rows[0];
}

export async function updateStudent(id: string, patch: Partial<StudentInput & { status: string }>): Promise<void> {
    await rest(`students?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify(patch),
    });
}

export async function archiveStudent(id: string): Promise<void> {
    await updateStudent(id, { status: 'archived' });
}

/* ——— الوظائف: المالك بيكتب الطلب، والموظف بينفذه على السيرفر ——— */

export type JobRecord = {
    id: string;
    request: string;
    status: 'queued' | 'planned' | 'running' | 'ready_for_approval' | 'approved' | 'rejected' | 'failed';
    note: string | null;
    error: string | null;
    delivery: 'none' | 'ready' | 'requested' | 'sent';
    attempts?: number;
    created_at: string;
};

export async function createJob(request: string, template: string = 'classic', employeeId: string = ''): Promise<JobRecord> {
    const rows = await rest<JobRecord[]>('jobs', {
        method: 'POST',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify(employeeId ? { request, template, employee_id: employeeId } : { request, template }),
    });
    if (!rows.length) throw new DbError(500, 'insert_failed', 'ماحصلناش على رقم الشغل.');
    return rows[0];
}

/* إعادة تشغيل نفس الطلب بعد ما وقف: بنكمّل من نفس المكان.
   لو الطلب اتقسّم قبل كده، المهام الفاشلة بترجع مستنية والطلب بيرجع «متخطّط»
   بدل ما نعيد التقسيم من الأول ونكرر الشغل. */
export async function retryJob(id: string): Promise<void> {
    const rows = await rest<{ id: string }[]>(`tasks?job_id=eq.${encodeURIComponent(id)}&select=id&limit=1`);
    const planned = rows.length > 0;
    if (planned) {
        await rest(`tasks?job_id=eq.${encodeURIComponent(id)}&status=eq.failed`, {
            method: 'PATCH',
            headers: { prefer: 'return=minimal' },
            body: JSON.stringify({ status: 'pending', error: null }),
        });
    }
    await rest(`jobs?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: planned ? 'planned' : 'queued', error: null, note: null, attempts: 0 }),
    });
}

export async function readJob(id: string): Promise<JobRecord | null> {
    const rows = await rest<JobRecord[]>(`jobs?id=eq.${encodeURIComponent(id)}&select=*`);
    return rows.length ? rows[0] : null;
}

export async function finalOutput(jobId: string): Promise<string> {
    const rows = await rest<{ content: string }[]>(
        `outputs?job_id=eq.${encodeURIComponent(jobId)}&is_final=is.true&select=content&limit=1`,
    );
    return rows.length ? rows[0].content : '';
}

/* بينادي دالة التنفيذ عشان تبدأ خطوة واحدة، وهي بتكمّل نفسها لوحدها. */
export async function startJob(functionBase: string, jobId: string): Promise<void> {
    const call = (access: string) =>
        fetch(`${functionBase.replace(/\/+$/, '')}/run-job`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${access}`, apikey: SUPABASE_KEY },
            body: JSON.stringify({ jobId }),
        });
    let response = await call(await token());
    if (response.status === 401) {
        /* الجلسة انتهت في نفس اللحظة: بنجدّد وبنعيد البدء بدل ما الشغل يوقف. */
        response = await call(await token(true));
    }
    if (!response.ok) throw await failure(response);
}

/* بينادي أي دالة تنفيذ بتوكن صاحب الحساب (مش المفتاح السري). */
export async function callFunction<T>(name: string, body: unknown): Promise<T> {
    const access = await token();
    const response = await fetch(`${FUNCTIONS_URL}/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${access}`, apikey: SUPABASE_KEY },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw await failure(response);
    const text = await response.text();
    if (!text) return undefined as unknown as T;
    return JSON.parse(text) as T;
}

/* ——— مفتاح إجابات الورقة المصوّرة ———
   المالك بيأكده مرة واحدة لكل شكل ورقة، وبعدها بيتحفظ هنا، فالطالب التاني
   بنفس الورقة بيتصحح على طول من غير ما يأكد تاني. */

export type PaperKeyRow = {
    id: string;
    paper_key: string;
    title: string | null;
    questions: { n: number; answers: string[]; confident: boolean }[];
    confirmed_at: string | null;
};

export async function readPaperKey(paperKey: string): Promise<PaperKeyRow | null> {
    const rows = await rest<PaperKeyRow[]>(
        `paper_keys?paper_key=eq.${encodeURIComponent(paperKey)}&select=id,paper_key,title,questions,confirmed_at&limit=1`,
    );
    return rows.length ? rows[0] : null;
}

export async function savePaperKey(paperKey: string, title: string, questions: unknown[]): Promise<void> {
    const rows = await rest<{ id: string }[]>(`paper_keys?paper_key=eq.${encodeURIComponent(paperKey)}&select=id&limit=1`);
    if (rows.length) {
        await rest(`paper_keys?id=eq.${encodeURIComponent(rows[0].id)}`, {
            method: 'PATCH',
            headers: { prefer: 'return=minimal' },
            body: JSON.stringify({ title, questions, confirmed_at: new Date().toISOString() }),
        });
        return;
    }
    await rest('paper_keys', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ paper_key: paperKey, title, questions, confirmed_at: new Date().toISOString() }),
    });
}

/* ——— مركز الموافقات: الملفات الجاهزة من الشغل الحقيقي ——— */

export type ApprovalRow = {
    id: string;
    job_id: string;
    output_id: string | null;
    status: 'pending' | 'approved' | 'rejected';
    created_at: string;
    decided_at: string | null;
    request: string;
    content: string;
    template: TemplateId;
};

export async function listApprovals(status: 'pending' | 'approved' | 'rejected' = 'pending'): Promise<ApprovalRow[]> {
    if (status === 'pending') await healApprovals();
    const rows = await rest<any[]>(
        `approvals?status=eq.${status}&select=id,job_id,output_id,status,created_at,decided_at,outputs(content),jobs(request,template)&order=created_at.desc&limit=30`,
    );
    return rows.map((row) => {
        const output = Array.isArray(row.outputs) ? row.outputs[0] : row.outputs;
        const job = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
        return {
            id: row.id,
            job_id: row.job_id,
            output_id: row.output_id,
            status: row.status,
            created_at: row.created_at,
            decided_at: row.decided_at ? String(row.decided_at) : null,
            request: String(job?.request || ''),
            content: String(output?.content || ''),
            template: asTemplate(job?.template),
        };
    });
}

export async function decideApproval(id: string, verdict: 'approved' | 'rejected', jobId: string, note = ''): Promise<void> {
    await rest(`approvals?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: verdict, decided_at: new Date().toISOString(), note }),
    });
    await rest(`jobs?id=eq.${encodeURIComponent(jobId)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: verdict }),
    });
    if (verdict === 'approved') await queueDelivery(jobId);
}

/* بعد الموافقة بس: الملفات الجاهزة بتتكتب في deliveries بحالة requested.
   البرنامج مابيبعتش واتساب؛ اللي بيقرا الصفوف دي ويبعتها هو الجسر. */
async function queueDelivery(jobId: string): Promise<void> {
    /* لو الصفوف اتكتبت قبل كده (دوس موافقة مرتين، أو الصفحة اتعملها refresh)، مانكررش التسليم. */
    const already = await rest<{ id: string }[]>(`deliveries?job_id=eq.${encodeURIComponent(jobId)}&select=id&limit=1`);
    if (already.length) return;
    const outs = await rest<{ content: string }[]>(`outputs?job_id=eq.${encodeURIComponent(jobId)}&is_final=is.true&select=content&limit=1`);
    if (!outs.length) return;
    const text = outs[0].content;
    /* القالب اللي الموظف/الشاشة اختاره للشغلانة دي، والافتراضي ورقة الامتحان الكلاسيك. */
    const jobRow = await rest<{ template?: string }[]>(`jobs?id=eq.${encodeURIComponent(jobId)}&select=*&limit=1`);
    const template = asTemplate(jobRow[0] && jobRow[0].template);
    const exam = parseExam(text);
    const files = exam
        ? [
              { file_name: `${exam.title} - Student.html`, mime: 'text/html', content: examHtml(exam, false, template) },
              { file_name: `${exam.title} - Teacher.html`, mime: 'text/html', content: examHtml(exam, true, template) },
          ]
        : [{ file_name: `work-${jobId.slice(0, 8)}.html`, mime: 'text/html', content: docHtml('', text, template) }];
    await rest('deliveries', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify(files.map((file) => ({ job_id: jobId, ...file }))),
    });
    await rest(`jobs?id=eq.${encodeURIComponent(jobId)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ delivery: 'requested' }),
    });
}

/* حالة التسليم بقت بتتكلم بصراحة: مطلوب → اتجهز للإرسال → اتبعت.
   «sent» معناها إن الرسالة خرجت فعلًا برقم رسالة من المزوّد، مش إن الملف اتجهز. */
export type DeliveryStatus = 'requested' | 'ready_to_send' | 'sent' | 'failed';

export type DeliveryRow = {
    id: string;
    job_id: string;
    file_name: string;
    status: DeliveryStatus;
    error: string | null;
    sent_at: string | null;
    ready_at: string | null;
    provider_message_id: string | null;
    attempts: number | null;
    created_at: string;
};

export async function listDeliveries(): Promise<DeliveryRow[]> {
    return rest<DeliveryRow[]>(
        'deliveries?select=id,job_id,file_name,status,error,sent_at,ready_at,provider_message_id,attempts,created_at&order=created_at.desc&limit=60',
    );
}

/* ——— الحضور: بيتسجل في القاعدة لكل يوم ——— */

export type AttendanceRow = {
    id: string;
    student_id: string;
    session_date: string;
    status: 'present' | 'absent' | 'late' | 'excused';
    note: string | null;
};

export async function listAttendance(date: string): Promise<AttendanceRow[]> {
    return rest<AttendanceRow[]>(`attendance?session_date=eq.${encodeURIComponent(date)}&select=*`);
}

export async function markAttendance(
    studentId: string,
    date: string,
    status: 'present' | 'absent' | 'late' | 'excused',
): Promise<void> {
    await rest('attendance?on_conflict=student_id,session_date', {
        method: 'POST',
        headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ student_id: studentId, session_date: date, status }),
    });
}

/* ——— المجموعات/الفصول ——— */

export type GroupRow = {
    id: string;
    name: string;
    grade: string | null;
    location: string | null;
    day_of_week: string | null;
    start_time: string | null;
    duration_minutes: number | null;
    created_at: string;
};

export type GroupInput = {
    name: string;
    grade: string;
    location: string;
    day_of_week: string;
    start_time: string;
    duration_minutes: number;
};

export async function listGroups(): Promise<GroupRow[]> {
    return rest<GroupRow[]>('groups?select=*&order=created_at.desc');
}

export async function addGroup(input: GroupInput): Promise<GroupRow> {
    const rows = await rest<GroupRow[]>('groups', {
        method: 'POST',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify(input),
    });
    if (!rows.length) throw new DbError(500, 'insert_failed', 'المجموعة ماتحفظتش.');
    return rows[0];
}

export async function deleteGroup(id: string): Promise<void> {
    await rest(`groups?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
}

/* لو شغل خلص وبقى جاهز للموافقة بس صف الموافقة ماتكتبش، بنكتبه هنا من المخرج النهائي الحقيقي.
   مابنخترعش حاجة: لازم يكون فيه output نهائي موجود فعلًا في القاعدة. */
async function healApprovals(): Promise<void> {
    try {
        const jobs = await rest<{ id: string; approvals: { id: string }[] }[]>(
            'jobs?status=eq.ready_for_approval&select=id,approvals(id)&limit=30',
        );
        for (const job of jobs) {
            if (job.approvals && job.approvals.length) continue;
            const outs = await rest<{ id: string }[]>(`outputs?job_id=eq.${job.id}&is_final=is.true&select=id&limit=1`);
            if (!outs.length) continue;
            await rest('approvals', {
                method: 'POST',
                headers: { prefer: 'return=minimal' },
                body: JSON.stringify({ job_id: job.id, output_id: outs[0].id, status: 'pending' }),
            });
        }
    } catch (problem) {
        /* القراءة العادية بتكمل، والخطأ الحقيقي هيظهر فيها */
    }
}

/* ——— مركز المستندات: كل الملفات النهائية اللي الموظفين أنتجوها فعلًا ——— */

export type DocRow = { id: string; job_id: string; content: string; created_at: string; request: string; jobStatus: string; delivery: string };

export async function listFinalDocs(): Promise<DocRow[]> {
    const rows = await rest<any[]>('outputs?is_final=is.true&select=id,job_id,content,created_at,jobs(request,status,delivery)&order=created_at.desc&limit=60');
    return rows.map((row) => {
        const job = Array.isArray(row.jobs) ? row.jobs[0] : row.jobs;
        return {
            id: row.id,
            job_id: row.job_id,
            content: String(row.content || ''),
            created_at: row.created_at,
            request: String(job?.request || ''),
            jobStatus: String(job?.status || ''),
            delivery: String(job?.delivery || 'none'),
        };
    });
}

/* ——— أرقام التحليلات: عدّ بس من صفوف حقيقية ——— */

export async function attendanceSince(date: string): Promise<{ status: string; session_date: string }[]> {
    return rest(`attendance?session_date=gte.${encodeURIComponent(date)}&select=status,session_date&limit=5000`);
}

export async function jobStatuses(): Promise<{ status: string }[]> {
    return rest('jobs?select=status&limit=1000');
}

/* ——— تفاصيل الطالب: حضوره ورسومه (اللي هو دخلها بنفسه) ——— */

export async function attendanceFor(studentId: string): Promise<AttendanceRow[]> {
    return rest<AttendanceRow[]>(`attendance?student_id=eq.${encodeURIComponent(studentId)}&select=*&order=session_date.desc&limit=200`);
}

export type FeeRow = {
    id: string;
    student_id: string;
    amount: number;
    currency: string;
    due_date: string | null;
    note: string | null;
    status: 'due' | 'paid';
    confirmed_at: string | null;
    created_at: string;
};

export async function listFees(studentId: string): Promise<FeeRow[]> {
    return rest<FeeRow[]>(`student_fees?student_id=eq.${encodeURIComponent(studentId)}&select=*&order=created_at.desc`);
}

export async function addFee(studentId: string, amount: number, dueDate: string, note: string): Promise<void> {
    await rest('student_fees', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ student_id: studentId, amount, due_date: dueDate || null, note: note || null }),
    });
}

/* التحصيل بيتسجل بس لما هو يأكده بنفسه. */
export async function confirmFee(id: string): Promise<void> {
    await rest(`student_fees?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'paid', confirmed_at: new Date().toISOString() }),
    });
}

export async function deleteFee(id: string): Promise<void> {
    await rest(`student_fees?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
}

/* ——— تصحيح الأوراق: الدرجة بتتحسب في الكود، والصف بيتحفظ في القاعدة ——— */

export type GradeMark = { n: number; correct: boolean; marks: number; answer: string };

export type GradeRow = {
    id: string;
    student_id: string | null;
    student_name: string;
    exam_title: string;
    exam_total: number;
    score: number;
    marks: GradeMark[];
    note: string | null;
    graded_at: string;
};

export async function listGrades(): Promise<GradeRow[]> {
    const rows = await rest<any[]>('grades?select=*&order=graded_at.desc&limit=300');
    return rows.map((row) => ({
        id: row.id,
        student_id: row.student_id || null,
        student_name: String(row.student_name || ''),
        exam_title: String(row.exam_title || ''),
        exam_total: Number(row.exam_total || 0),
        score: Number(row.score || 0),
        marks: Array.isArray(row.marks) ? row.marks : [],
        note: row.note || null,
        graded_at: String(row.graded_at || row.created_at || ''),
    }));
}

export async function addGrade(input: {
    student_id: string | null;
    student_name: string;
    exam_title: string;
    exam_total: number;
    score: number;
    marks: GradeMark[];
    note: string;
}): Promise<void> {
    await rest('grades', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({
            student_id: input.student_id || null,
            student_name: input.student_name.trim(),
            exam_title: input.exam_title,
            exam_total: input.exam_total,
            score: input.score,
            marks: input.marks,
            note: input.note || null,
        }),
    });
}

export async function deleteGrade(id: string): Promise<void> {
    await rest(`grades?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
}

/* ——— التذكيرات: محفوظة في القاعدة، مش على الجهاز ——— */

export type ReminderRow = {
    id: string;
    title: string;
    due_date: string;
    due_time: string | null;
    done: boolean;
    done_at: string | null;
    created_at: string;
};

export async function listReminders(): Promise<ReminderRow[]> {
    return rest<ReminderRow[]>('reminders?select=id,title,due_date,due_time,done,done_at,created_at&order=due_date.asc&limit=200');
}

export async function addReminder(title: string, dueDate: string, dueTime: string): Promise<void> {
    await rest('reminders', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ title: title.trim(), due_date: dueDate, due_time: dueTime || null }),
    });
}

export async function setReminderDone(id: string, done: boolean): Promise<void> {
    await rest(`reminders?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ done, done_at: done ? new Date().toISOString() : null }),
    });
}

export async function deleteReminder(id: string): Promise<void> {
    await rest(`reminders?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
}

/* آخر شغل اتسجل — من جدول المهام الحقيقي، مش من ذاكرة الجهاز. */
export type TaskRow = { id: string; employee_name: string; title: string | null; status: 'pending' | 'running' | 'done' | 'failed'; created_at: string };

/* آخر شغل خلص: الشغلانة بعنوانها وملفها النهائي، مش اسم الموظف وحالته بس. */
export type RecentJob = {
    id: string;
    request: string;
    status: string;
    created_at: string;
    template: TemplateId;
    employees: string[];
    content: string;
};

export async function listRecentJobs(limit = 3): Promise<RecentJob[]> {
    const rows = await rest<any[]>(
        `jobs?status=in.(ready_for_approval,approved)&select=id,request,status,created_at,template,tasks(employee_name),outputs(content,is_final,created_at)&order=created_at.desc&limit=${limit}`,
    );
    return rows.map((row) => {
        const tasks = Array.isArray(row.tasks) ? row.tasks : [];
        const finals = (Array.isArray(row.outputs) ? row.outputs : []).filter((item: any) => item && item.is_final);
        const final = finals.sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        return {
            id: String(row.id),
            request: String(row.request || ''),
            status: String(row.status || ''),
            created_at: String(row.created_at || ''),
            template: asTemplate(row.template),
            employees: [...new Set(tasks.map((task: any) => String(task.employee_name || '')).filter(Boolean))] as string[],
            content: String(final?.content || ''),
        };
    });
}

export async function listRecentTasks(limit = 6): Promise<TaskRow[]> {
    return rest<TaskRow[]>(`tasks?select=id,employee_name,title,status,created_at&order=created_at.desc&limit=${limit}`);
}

/* مهام شغل واحد: مين الموظف اللي أخده وإيه حالته. */
export async function listJobTasks(jobId: string): Promise<TaskRow[]> {
    return rest<TaskRow[]>(
        `tasks?job_id=eq.${encodeURIComponent(jobId)}&select=id,employee_name,title,status,created_at&order=created_at.asc`,
    );
}

export async function countJobsWaiting(): Promise<number> {
    const rows = await rest<{ id: string }[]>('jobs?status=eq.ready_for_approval&select=id&limit=200');
    return rows.length;
}


/* ——— مواد المالك المرجعية ———
   الملفات بتتخزن في مخزن سوبابيز في فولدر باسم صاحب الحساب، والقاعدة بتحتفظ
   بالاسم والنوع والحجم بس. كل حد بيشوف ملفاته هو بس، عن طريق سياسات القاعدة. */
export type Material = {
    id: string;
    name: string;
    mime: string;
    size_bytes: number;
    storage_path: string;
    created_at: string;
};

export const MATERIAL_LIMIT_BYTES = 15 * 1024 * 1024;
export const MATERIAL_ACCEPT = 'image/*,application/pdf,.doc,.docx,.txt,.md,.csv,.ppt,.pptx,.xls,.xlsx';

/* صاحب الحساب من التوكن نفسه: مش محتاجين نداء زيادة للسيرفر. */
function sessionUserId(): string {
    const session = readSession();
    if (!session) return '';
    try {
        const payload = session.access_token.split('.')[1] || '';
        const text = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
        const data = JSON.parse(text) as { sub?: string };
        return String(data.sub || '');
    } catch (_problem) {
        return '';
    }
}

export async function listMaterials(): Promise<Material[]> {
    return rest<Material[]>('materials?select=id,name,mime,size_bytes,storage_path,created_at&order=created_at.desc');
}

/* الرفع بيتبعت للمخزن على طول، وبعد ما ينجح بنسجل صف في القاعدة.
   لو الصف فشل، الملف بيتمسح من المخزن عشان مايفضلش زبالة من غير سجل. */
export async function uploadMaterial(file: File): Promise<Material> {
    if (file.size > MATERIAL_LIMIT_BYTES) {
        throw new DbError(413, 'too_large', 'الملف أكبر من ١٥ ميجا. اضغطه أو قسّمه وجرّب تاني.');
    }
    const uid = sessionUserId();
    if (!uid) throw new DbError(401, 'no_session', 'محتاج تسجّل الدخول الأول.');
    const safe = file.name.replace(/[^\w.\-\u0600-\u06FF ]+/g, '_').slice(-80);
    const path = `${uid}/${Date.now()}-${safe}`;
    const access = await token();
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/materials/${encodeURI(path)}`, {
        method: 'POST',
        headers: {
            apikey: SUPABASE_KEY,
            authorization: `Bearer ${access}`,
            'content-type': file.type || 'application/octet-stream',
            'x-upsert': 'false',
        },
        body: file,
    });
    if (!response.ok) throw await failure(response);
    try {
        const rows = await rest<Material[]>('materials', {
            method: 'POST',
            headers: { prefer: 'return=representation' },
            body: JSON.stringify({
                name: file.name,
                mime: file.type || 'application/octet-stream',
                size_bytes: file.size,
                storage_path: path,
            }),
        });
        return rows[0];
    } catch (problem) {
        await fetch(`${SUPABASE_URL}/storage/v1/object/materials/${encodeURI(path)}`, {
            method: 'DELETE',
            headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${access}` },
        }).catch(() => undefined);
        throw problem;
    }
}

export async function deleteMaterial(row: Material): Promise<void> {
    const access = await token();
    await fetch(`${SUPABASE_URL}/storage/v1/object/materials/${encodeURI(row.storage_path)}`, {
        method: 'DELETE',
        headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${access}` },
    });
    await rest(`materials?id=eq.${encodeURIComponent(row.id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
}

/* لينك موقّت لفتح الملف أو تحميله، ساعة بس. */
export async function materialLink(row: Material): Promise<string> {
    const access = await token();
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/materials/${encodeURI(row.storage_path)}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${access}`, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: 3600 }),
    });
    if (!response.ok) throw await failure(response);
    const data = (await response.json()) as { signedURL?: string };
    return data.signedURL ? `${SUPABASE_URL}/storage/v1${data.signedURL}` : '';
}

export function humanSize(bytes: number): string {
    if (!bytes) return '0';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
