import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const TOKEN = Deno.env.get('WHATSAPP_TOKEN') || '';
const PHONE_ID = Deno.env.get('WHATSAPP_PHONE_ID') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const BUCKET = Deno.env.get('DELIVERY_BUCKET') || 'deliveries';
const GRAPH = 'https://graph.facebook.com/v21.0';

function json(body, status) {
  return new Response(JSON.stringify(body), { status: status || 200, headers: { 'content-type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!TOKEN || !PHONE_ID) {
    return json({ error: 'not_configured', detail: 'WHATSAPP_TOKEN and WHATSAPP_PHONE_ID must both exist' }, 503);
  }
  let body;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const to = String(body.to || '').replace(/[^\d]/g, '');
  const path = String(body.storage_path || '');
  const filename = String(body.filename || 'document.pdf');
  const caption = body.caption ? String(body.caption) : undefined;
  if (!/^\d{8,15}$/.test(to)) return json({ error: 'bad_recipient' }, 400);
  if (!path) return json({ error: 'missing_storage_path' }, 400);

  const sb = createClient(SB_URL, SB_KEY);
  const dl = await sb.storage.from(BUCKET).download(path);
  if (dl.error || !dl.data) return json({ error: 'download_failed', detail: dl.error ? dl.error.message : 'no data' }, 404);
  const mime = dl.data.type || 'application/pdf';
  const bytes = new Uint8Array(await dl.data.arrayBuffer());

  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mime);
  form.append('file', new Blob([bytes], { type: mime }), filename);
  const up = await fetch(GRAPH + '/' + PHONE_ID + '/media', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN },
    body: form,
  });
  const upJson = await up.json().catch(() => ({}));
  if (!up.ok || !upJson.id) return json({ error: 'media_upload_failed', status: up.status, detail: upJson }, 502);

  const payload = {
    messaging_product: 'whatsapp',
    to: to,
    type: 'document',
    document: { id: upJson.id, filename: filename, caption: caption },
  };
  const send = await fetch(GRAPH + '/' + PHONE_ID + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const sendJson = await send.json().catch(() => ({}));
  if (!send.ok) return json({ error: 'send_failed', status: send.status, detail: sendJson }, 502);
  const msgId = (sendJson.messages && sendJson.messages[0] && sendJson.messages[0].id) || null;
  return json({ sent: true, message_id: msgId, to: to, filename: filename, media_id: upJson.id }, 200);
});
