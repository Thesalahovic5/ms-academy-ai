// MS ACADEMY AI — Edge Function: send-delivery
//
// بياخد صفوف التسليم اللي حالتها requested ويبعتها لصاحب الحساب على واتساب
// (WhatsApp Cloud API الرسمي). مابيبعتش لحد تاني: رقم المالك بييجي من سر
// OWNER_WHATSAPP مش من الداتابيز، فالدالة مش قادرة تبعت لرقم غيره.
//
// من غير الأسرار (WHATSAPP_TOKEN و WHATSAPP_PHONE_ID) الدالة مابتعملش حاجة
// وبترجع not_configured — يعني الكود موجود وشغال، بس مش مفعّل لحد ما المالك يوافق.
//
// PDF أهم من HTML: لو الجسر رفع PDF في الـstorage باسم <delivery_id>.pdf
// بنبعت الـPDF. لو لسه مرفعوش بنستنى PDF_WAIT_MIN دقيقة، وبعدها بنبعت HTML
// كملف احتياطي عشان الملف مايعلقش للأبد.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const TOKEN = Deno.env.get('WHATSAPP_TOKEN') || '';
const PHONE_ID = Deno.env.get('WHATSAPP_PHONE_ID') || '';
const OWNER = (Deno.env.get('OWNER_WHATSAPP') || '').replace(/[^\d]/g, '');
const TICK = Deno.env.get('DELIVER_TICK') || '';
const BUCKET = Deno.env.get('DELIVERY_BUCKET') || 'deliveries';
const GRAPH = 'https://graph.facebook.com/v21.0';
const MAX_PER_RUN = 3;
const PDF_WAIT_MIN = 15;

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

/* رفع الملف لميتا وبعدين إرساله كـdocument. بيرجّع message id. */
async function sendDocument(bytes: Blob, filename: string, caption: string): Promise<string> {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', bytes.type || 'application/octet-stream');
    form.append('file', bytes, filename);
    const up = await fetch(`${GRAPH}/${PHONE_ID}/media`, {
        method: 'POST',
        headers: { authorization: `Bearer ${TOKEN}` },
        body: form,
    });
    const upBody = await up.json().catch(() => ({}));
    if (!up.ok || !upBody.id) throw new Error(`media_upload_failed: ${up.status} ${JSON.stringify(upBody).slice(0, 300)}`);

    const send = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: OWNER,
            type: 'document',
            document: { id: upBody.id, filename, caption: caption.slice(0, 900) },
        }),
    });
    const sendBody = await send.json().catch(() => ({}));
    if (!send.ok) throw new Error(`send_failed: ${send.status} ${JSON.stringify(sendBody).slice(0, 300)}`);
    return String(sendBody?.messages?.[0]?.id || '');
}

Deno.serve(async (req) => {
    if (req.method !== 'POST' && req.method !== 'GET') return json(405, { ok: false, error: 'method' });
    if (TICK && req.headers.get('x-tick') !== TICK) return json(401, { ok: false, error: 'bad_tick' });
    if (!TOKEN || !PHONE_ID || !OWNER) return json(200, { ok: true, skipped: 'not_configured' });

    const { data: rows, error } = await db
        .from('deliveries')
        .select('id, job_id, file_name, mime, content, created_at')
        .eq('status', 'requested')
        .order('created_at', { ascending: true })
        .limit(MAX_PER_RUN);
    if (error) return json(500, { ok: false, error: error.message });
    if (!rows || !rows.length) return json(200, { ok: true, sent: 0, pending: 0 });

    const done: string[] = [];
    const failed: { id: string; error: string }[] = [];
    const waiting: string[] = [];

    for (const row of rows) {
        const id = String(row.id);
        try {
            /* ١) الـPDF اللي الجسر رفعه (PDF أهم من HTML). */
            const pdf = await db.storage.from(BUCKET).download(`${id}.pdf`);
            const baseName = String(row.file_name || 'file').replace(/\.html?$/i, '');
            if (pdf.data) {
                const msgId = await sendDocument(pdf.data, `${baseName}.pdf`, baseName);
                await db.from('deliveries').update({ status: 'sent', sent_at: new Date().toISOString(), error: msgId ? `wa:${msgId}` : null }).eq('id', id);
                done.push(id);
                continue;
            }
            /* ٢) مفيش PDF لسه: بنستنى شوية، وبعد كده HTML كاحتياطي. */
            const ageMin = (Date.now() - new Date(String(row.created_at)).getTime()) / 60000;
            if (ageMin < PDF_WAIT_MIN) {
                waiting.push(id);
                continue;
            }
            const html = new Blob([String(row.content || '')], { type: String(row.mime || 'text/html') });
            const msgId = await sendDocument(html, String(row.file_name || `${baseName}.html`), baseName);
            await db.from('deliveries').update({ status: 'sent', sent_at: new Date().toISOString(), error: msgId ? `wa:${msgId}` : null }).eq('id', id);
            done.push(id);
        } catch (problem) {
            const message = String((problem as Error)?.message || problem).slice(0, 500);
            await db.from('deliveries').update({ status: 'failed', error: message }).eq('id', id);
            failed.push({ id, error: message });
        }
    }
    return json(200, { ok: true, sent: done.length, failed, waiting });
});
