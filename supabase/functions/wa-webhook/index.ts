const VERIFY = Deno.env.get('WA_VERIFY_TOKEN') || '';
const APP_SECRET = Deno.env.get('WA_APP_SECRET') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

function json(body, status) {
  return new Response(JSON.stringify(body), { status: status || 200, headers: { 'content-type': 'application/json' } });
}

async function hmacHex(secret, raw) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge') || '';
    if (mode === 'subscribe' && VERIFY && token === VERIFY) {
      return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } });
    }
    return new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const raw = await req.text();
  if (!APP_SECRET) {
    console.error('WA_APP_SECRET is not set: refusing to process an unverifiable webhook');
    return json({ error: 'app_secret_not_configured' }, 500);
  }
  const header = req.headers.get('x-hub-signature-256') || '';
  const expected = 'sha256=' + (await hmacHex(APP_SECRET, raw));
  if (header !== expected) return json({ error: 'bad_signature' }, 401);
  let payload;
  try { payload = JSON.parse(raw); } catch { return json({ error: 'bad_json' }, 400); }

  const hasCalls=(payload.entry||[]).some((e)=>(e.changes||[]).some((c)=>c.field==='calls')); if(hasCalls){try{const r=await fetch(SB_URL+'/functions/v1/wa-call',{method:'POST',headers:{'content-type':'application/json','x-wa-internal':VERIFY},body:raw});const d=await r.json().catch(()=>({ok:false}));return json(d,r.ok?200:502);}catch(e){console.error('wa-call forward',String(e));return json({error:'wa_call_forward_failed'},502);}} const rows = [];
  for (const entry of payload.entry || []) {
    const wabaId = entry.id || null;
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const meta = value.metadata || {};
      const contacts = value.contacts || [];
      for (const m of value.messages || []) {
        rows.push({
          waba_id: wabaId,
          phone_number_id: meta.phone_number_id || null,
          from_wa_id: m.from || null,
          contact_name: (contacts[0] && contacts[0].profile && contacts[0].profile.name) || null,
          message_id: m.id || null,
          msg_type: m.type || null,
          body: (m.text && m.text.body) || (m.button && m.button.text) || (m[m.type] && m[m.type].caption) || null,
          media_id: (m[m.type] && m[m.type].id) || null,
          media_type: (m[m.type] && m[m.type].id) ? m.type : null,
          media_mime: (m[m.type] && m[m.type].mime_type) || null,
          media_filename: (m[m.type] && m[m.type].filename) || null,
          media_caption: (m[m.type] && m[m.type].caption) || null,
          media_bucket: null,
          media_path: null,
          media_summary: null,
          media_status: (m[m.type] && m[m.type].id) ? 'received' : null,
          verified: true,
          raw: m,
        });
      }
      for (const s of value.statuses || []) {
        rows.push({
          waba_id: wabaId,
          phone_number_id: meta.phone_number_id || null,
          from_wa_id: s.recipient_id || null,
          message_id: (s.id || '') + ':status:' + (s.status || ''),
          msg_type: 'status:' + (s.status || ''),
          body: null,
          media_id: null,
          media_type: null,
          media_mime: null,
          media_filename: null,
          media_caption: null,
          media_bucket: null,
          media_path: null,
          media_summary: null,
          media_status: null,
          verified: true,
          raw: s,
        });
      }
    }
  }
  if (rows.length && SB_URL && SB_KEY) {
    const res = await fetch(SB_URL + '/rest/v1/wa_messages?on_conflict=message_id', {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + SB_KEY,
        'content-type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify(rows), signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error('insert failed', res.status, await res.text());
  }

  /* الرد التلقائي: بنسيب ميتا تاخد 200 على طول، والشغل بيكمل في الخلفية (EdgeRuntime.waitUntil).
     لو wa-bot وقع، الرسالة نفسها متسجلة عادي — مفيش حاجة بتضيع. */
  const inbound = rows.filter((r) => !String(r.msg_type || '').startsWith('status:'));
  if (inbound.length && SB_URL && SB_KEY) {
    const work = Promise.all(
      inbound.map((r) =>
        fetch(SB_URL + '/functions/v1/wa-bot', {
          method: 'POST',
          headers: { authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json' },
          body: JSON.stringify({ message_id: r.message_id }), signal: AbortSignal.timeout(120000),
        })
          .then(async (reply) => {
            if (!reply.ok) console.error('wa-bot failed', reply.status, (await reply.text()).slice(0, 300));
          })
          .catch((problem) => console.error('wa-bot call failed', String(problem))),
      ),
    );
    const runtime = (globalThis as any).EdgeRuntime;
    if (runtime && typeof runtime.waitUntil === 'function') runtime.waitUntil(work);
    else await work;
  }

  return json({ received: rows.length }, 200);
});

