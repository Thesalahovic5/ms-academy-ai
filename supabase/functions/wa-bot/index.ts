// MS ACADEMY AI — Edge Function: wa-bot
// مساعد مستر محمد على خط واتساب الشركة. بيرد على صاحب الخط بس (رقمه في OWNER_WHATSAPP)،
// وأي رقم تاني بيتسجل في اللوج وبيتبعت له تنبيه — من غير أي رد.
//
// Kill switch: صف واحد في wa_bot_settings (enabled=false يوقف كل حاجة فورًا).
// كل رسالة داخلة وردّها بيتسجلوا في wa_bot_log (وبيتقروا من البرنامج).

import lamejs from 'https://esm.sh/@breezystack/lamejs@1.2.1';

const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const TOKEN = Deno.env.get('WHATSAPP_TOKEN') || '';
const PHONE_ID = Deno.env.get('WHATSAPP_PHONE_ID') || '';
const OWNER = (Deno.env.get('OWNER_WHATSAPP') || '').replace(/[^\d]/g, '');
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';
const PRODUCTION_RULE = /((حول|تحويل|اعمل|أعمل|صمم|جهز|طلع|رتب|عمل)[^.؟!\n]{0,40}(مذكرة|بوكلت|بوكليت|تصميم|امتحان مصمم|فيديو|pdf|كتاب))|((مذكرة|بوكلت|بوكليت)\s*(مصمم|جديد|شبه كتاب))/i;
const ACTION_RULE = /(انشر|أنشر|انشري|اشتري|اشترى|احجز|أحجز|ادفع|أدفع|اشترك|subscribe|بعت رسالة|ابعت رسالة|كلم حد)/i;
// لو طلب كتابة/تجهيز بوست أو رسالة، ده شغل يتعمل مش فعل ممنوع
const DRAFT_ASK = /(اكتب|اكتبلي|اكتبي|صيغ|صياغة|جهز|جهزلي|اعمل|أعمل|حضر|رتب)\s*(لي|لى)?\s*(بوست|بوستات|رسالة|ايميل|إيميل|كابشن|كومنت)/i;
// أي كلمة إنتاج = مسار طلب، مش توليد صورة ولا رد عادي
const PROD_NOUNS = /(مذكرة|مذكرات|بوكلت|بوكليت|جرامر|قواعد|امتحان|اختبار|ملف|pdf|فيديو|كتاب(?!ة)|تصميم|ورقة|ورقه)/i;
// كلامه عن طريقة رد البوت نفسه (كتابة/صوت) تفضيل، مش طلب إنتاج
const BOT_PREF = /((ترد|الرد|ردودك|تتكلم|بتتكلم|تكتب|بتكتب|تسمعني|تبعتلي|خليك|ابقى)[^.؟!\n]{0,30}(كتابة|مكتوب|نص|صوت|فويس|كلام))|((كتابة|مكتوب|نص|صوت|فويس)\s*(مش|بلاش|بدل)\s*(كلام|صوت|فويس|كتابة))/i;
// صوت بس لما يطلبه صريح
const WANTS_AUDIO = /(فويس|voice|audio|سمعني|اسمعني|صوتك|رسالة صوتية|بصوت|صوت)/i;
const PROD_REQUEST = /(عايز|عاوز|عايزة|محتاج|محتاجة|ممكن|اعمل|أعمل|اعملي|أعملي|جهز|جهزي|طلّع|طلع|هات|ابعتلي|ابعت|عامل|حول|حولي|رتب|صمم|صممي)/i;
// طلب صورة لازم يكون صريح: «اعمل/صمم/ارسم صورة» أو «صورة لـ/عن/بتاعة»
const IMAGE_EXPLICIT = /((اعمل|أعمل|اعملي|أعملي|صمم|صممي|ارسم|أرسم|ارسملي|طلع|طلّع|طلعلي|ولد|generate|create|draw)\s*(لي|لى)?\s*(صورة|صوره|ايميج|بوستر|بوست|كفر|استيكر|رسومات|image|poster|illustration|cover))|((^|\s)(صورة|صوره)\s+(ل|عن|بتاعة|بتاع))/i;
function hasAttachmentRow(row: any): boolean {
  const raw = row && row.raw ? row.raw : {};
  return Boolean(String((row && row.media_id) || '') || raw.image || raw.document || raw.video);
}
function mediaIdOfRow(row: any): string {
  const raw = row && row.raw ? row.raw : {};
  const kind = ['image', 'document', 'video'].find((k) => raw[k]);
  const obj = kind ? raw[kind] : {};
  return String((row && row.media_id) || (obj && obj.id) || '');
}
const DESIGN_ASK = /(شهاد[هة]|شهادات|تقدير|بوستر|كفر|لوجو|بروشور|فلاير|بانر)/i;
const STUDY_DOC = /(مذكر[هة]|مذكرات|بوكلت|بوكليت|امتحان|اختبار|ملخص|مراجعة|ورق[هة]|شيت|كتاب|جرامر|قواعد)/i;
function productionIntent(text: string, row: any): boolean {
  const value = String(text || '');
  // تفضيل في طريقة الرد (اكتب/فويس) مش طلب مذكرة
  if (BOT_PREF.test(value) && !hasAttachmentRow(row)) return false;
  // طلب صورة صريح أو طلب تصميم (شهادة/بوستر/كفر) مش طلب ملف دراسي: يروح للمساعد العام مش لمسار المصدر
  if (!hasAttachmentRow(row) && IMAGE_EXPLICIT.test(value)) return false;
  if (!hasAttachmentRow(row) && DESIGN_ASK.test(value) && !STUDY_DOC.test(value)) return false;
  if (PRODUCTION_RULE.test(value)) return true;
  if (PROD_NOUNS.test(value) && (PROD_REQUEST.test(value) || hasAttachmentRow(row))) return true;
  return false;
}
function orderKind(text: string): string {
  const value = String(text || '');
  if (/بوكلت|بوكليت|booklet/i.test(value)) return 'booklet';
  if (/مذكر[هة]|مذكرات|كتاب|جرامر|قواعد/i.test(value)) return 'booklet';
  if (/امتحان|اختبار|exam/i.test(value)) return 'exam';
  if (/فيديو|ريل|video/i.test(value)) return 'video';
  if (/تصميم|بوست|design|كفر/i.test(value)) return 'design';
  return 'other';
}
async function createOrder(wa: string, row: any, text: string): Promise<{ id: number; created: boolean; hasMedia: boolean }> {
  try {
    // لو فيه طلب مفتوح قريب لنفس الرقم من نفس النوع، نضم الصورة الجديدة لنفس الطلب
    const freshMedia = mediaIdOfRow(row);
    if (freshMedia) {
      try {
        const recent: any = await rest('wa_orders?from_number=eq.' + encodeURIComponent(wa) + '&status=in.(new,building)&order=created_at.desc&limit=1');
        const existing = recent && recent[0];
        if (existing && (existing.kind === 'booklet' || existing.kind === 'exam')) {
          const created = Date.parse(String(existing.created_at || ''));
          if (Number.isFinite(created) && Date.now() - created < 15 * 60 * 1000) {
            const ids = String(existing.media_id || '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
            if (!ids.includes(freshMedia)) ids.push(freshMedia);
            await rest('wa_orders?id=eq.' + existing.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ media_id: ids.join(','), request_text: String(text || '').slice(0, 2000) }) });
            return { id: Number(existing.id), created: false, hasMedia: true };
          }
        }
      } catch (problem) { console.error('order merge failed', String(problem)); }
    }
    // نص فقط بعد ميديا حديثة من نفس الرقم = تعليمات على نفس الطلب
    if (!freshMedia && text) {
      try {
        const recent: any = await rest('wa_orders?from_number=eq.' + encodeURIComponent(wa) + '&status=in.(new,building)&order=created_at.desc&limit=3');
        for (const existing of recent || []) {
          const created = Date.parse(String(existing.created_at || ''));
          const media = String(existing.media_id || '').trim();
          if (!media) continue;
          if (!Number.isFinite(created) || Date.now() - created > 20 * 60 * 1000) continue;
          const newKind = orderKind(text);
          const keepKind = ['booklet', 'exam'].includes(String(existing.kind || '')) ? String(existing.kind) : (['booklet', 'exam'].includes(newKind) ? newKind : String(existing.kind || 'other'));
          await rest('wa_orders?id=eq.' + existing.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ request_text: String(text).slice(0, 2000), kind: keepKind }) });
          console.log('intake: text attached to media order ' + existing.id);
          return { id: Number(existing.id), created: false, hasMedia: true };
        }
      } catch (problem) { console.error('text attach failed', String(problem)); }
    }
    const inserted: any = await rest('wa_orders', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{
        from_number: wa,
        kind: orderKind(text),
        request_text: String(text || '').slice(0, 2000),
        source_url: firstUrl(text) || null,
        media_id: mediaIdOfRow(row) || null,
        status: 'new',
      }]),
    });
    return { id: Number(inserted?.[0]?.id || 0), created: true, hasMedia: Boolean(freshMedia) };
  } catch (problem) {
    console.error('order create failed', String(problem));
    return { id: 0, created: false, hasMedia: false };
  }
}
const GEMINI_KEY_2 = (Deno.env.get('GEMINI_API_KEY_2') || '').trim();
const GEMINI_KEY_3 = (Deno.env.get('GEMINI_API_KEY_3') || '').trim();
const GEMINI_KEY_4 = (Deno.env.get('GEMINI_API_KEY_4') || '').trim();
const GEMINI_KEY_5 = (Deno.env.get('GEMINI_API_KEY_5') || '').trim();
const GEMINI_KEYS = [GEMINI_API_KEY, GEMINI_KEY_2, GEMINI_KEY_3, GEMINI_KEY_4, GEMINI_KEY_5].filter((value) => Boolean(value));
const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') || '';
const GROQ_MODEL = Deno.env.get('GROQ_MODEL') || 'openai/gpt-oss-120b';
const BOT_KEY = Deno.env.get('WA_BOT_KEY') || '';
const ELEVEN_KEY = Deno.env.get('ELEVENLABS_API_KEY') || '';
const ELEVEN_VOICE = Deno.env.get('ELEVENLABS_VOICE_ID') || '';
const BRIDGE = (Deno.env.get('GOOGLE_BRIDGE_URL') || 'https://script.google.com/macros/s/AKfycbxNpqCO_IXT8YIkiu5MHAhKd0N7-JrTgPhFBHTI9iM-dKllYHkjBkCXPFIkE37Nrjv9/exec').trim();
const BRIDGE_KEY = Deno.env.get('GOOGLE_BRIDGE_KEY') || '';
const GRAPH = 'https://graph.facebook.com/v21.0';

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify({ ...b, stamp: BUILD_STAMP, guard: GUARD_SIG }), { status: s, headers: { 'content-type': 'application/json; charset=utf-8' } });

const BUILD_STAMP = 'wa-bot-2026-12-22-1015';
const GUARD_SIG = 'g4|latin-subset=1|sweep=1|footer-guard=1|minItems=15|minWords=8|cache=p3|media=high';
async function rest(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SB_KEY,
      authorization: `Bearer ${SB_KEY}`,
      'content-type': 'application/json',
      ...((init.headers as Record<string, string>) || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`rest ${res.status}: ${String(text).slice(0, 300)}`);
  return data;
}

async function logFailedSend(row: any, toWa: string, text: string, problem: unknown): Promise<void> {
  try {
    await rest('wa_messages?on_conflict=message_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify([{
        waba_id: row && row.waba_id,
        phone_number_id: PHONE_ID,
        from_wa_id: toWa,
        contact_name: row && row.contact_name,
        message_id: 'failed-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        msg_type: 'text',
        body: String(text || '').slice(0, 1000),
        verified: true,
        direction: 'out',
        status: 'failed',
        error_message: String((problem as Error)?.message || problem).slice(0, 400),
        raw: { failed: true },
      }]),
    });
  } catch (e) { console.error('failed-send log failed', String(e)); }
}

function b64(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(out);
}

async function bridge(action: string, params: Record<string, string> = {}): Promise<any> {
  if (!BRIDGE || !BRIDGE_KEY) throw new Error('bridge_off');
  const q = new URLSearchParams({ k: BRIDGE_KEY, action, ...params });
  const res = await fetch(`${BRIDGE}?${q.toString()}`, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`bridge ${res.status}`);
  const data = await res.json().catch(() => null);
  if (data && data.error) throw new Error(`bridge: ${String(data.error).slice(0, 200)}`);
  return data;
}

const AR_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

function cairoParts(iso: string): string {
  const d = new Date(iso);
  const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', ...opts }).format(d);
  const en = fmt({ weekday: 'short' });
  const map: Record<string, string> = { Sun: 'الأحد', Mon: 'الاتنين', Tue: 'التلات', Wed: 'الأربع', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت' };
  const day = map[en] || en;
  const date = fmt({ day: '2-digit', month: '2-digit' });
  const time = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} ${date} الساعة ${time}`;
}

function cairoDate(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

function targetDate(message: string): string {
  const cairoToday = cairoDate(new Date().toISOString());
  const add = (days: number) => {
    const d = new Date(`${cairoToday}T00:00:00+02:00`);
    d.setUTCDate(d.getUTCDate() + days);
    return cairoDate(d.toISOString());
  };
  if (/النهاردة|النهارده|today/i.test(message)) return add(0);
  if (/بكرة|بكره|tomorrow/i.test(message)) return add(1);
  const ar = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  const en = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  for (let k = 0; k < 7; k++) {
    const candidate = add(k);
    const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'long' }).format(new Date(`${candidate}T12:00:00+02:00`));
    const idx = en.indexOf(weekday);
    if (idx >= 0 && message.includes(ar[idx])) return candidate;
  }
  return '';
}

const CAL_DOWN = 'مش قادر أوصل للكالندر دلوقتي يا مستر، ومش هأقولك إن مفيش حاجة وأنا مش شايف. جرّب تسألني تاني بعد شوية أو راجع الكالندر بنفسك.';

async function scheduleAnswer(message: string): Promise<string> {
  let events: any = null;
  try {
    events = await bridge('calendar', { days: '10' });
  } catch (problem) {
    throw new Error('calendar_unreachable: ' + String((problem as Error)?.message || problem).slice(0, 200));
  }
  if (!Array.isArray(events)) throw new Error('calendar_bad');
  if (!events.length) throw new Error('calendar_empty');
  const day = targetDate(message);
  const pick = day ? events.filter((ev: any) => cairoDate(ev.start) === day) : events.slice(0, 6);
  if (!pick.length) {
    const shown = events.slice(0, 6).map((ev: any) => `${ev.title} — ${cairoParts(String(ev.start))}`).join('\n');
    return `مش لاقي حصص مسجلة عندي يوم ${day}، ومش هأكدلك إن يومك فاضي على كده. أقرب اللي شايفه:\n${shown}`;
  }
  const lines = pick.slice(0, 8).map((ev: any) => `${ev.title} — ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ev.start))}${ev.location ? ' — ' + ev.location : ''}`);
  return `${day ? `مواعيدك يوم ${day}:` : 'أقرب مواعيدك:'}\n${lines.join('\n')}`;
}

async function mailAnswer(): Promise<string> {
  const data = await bridge('gmail', { q: 'newer_than:14d', max: '6' });
  if (!Array.isArray(data) || !data.length) return 'مفيش إيميلات جديدة في آخر أسبوعين.';
  const lines = data.slice(0, 6).map((m: any) => `${String(m.subject || '').slice(0, 60)} — من ${String(m.from || '').slice(0, 40)}`);
  return `آخر الإيميلات:\n${lines.join('\n')}`;
}

type ModelResult = { text: string; sources: string[]; model: string };

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function bingUrl(href: string): string {
  const wrapped = href.match(/[?&]u=a1([^&]+)/);
  if (!wrapped) return href;
  let raw = wrapped[1].replace(/-/g, '+').replace(/_/g, '/');
  while (raw.length % 4) raw += '=';
  try { return atob(raw); } catch { return ''; }
}

/* بحث على النت: بينج للنتايج، وبعدها بنقرا أهم صفحتين كنص (عن طريق r.jina.ai). */
async function webSearch(query: string): Promise<{ block: string; urls: string[] }> {
  try {
    const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}`, {
      headers: { 'user-agent': UA, 'accept-language': 'ar-EG,ar;q=0.9,en;q=0.8' },
    });
    if (!res.ok) return { block: '', urls: [] };
    const html = await res.text();
    const items = [...html.matchAll(/<li class="b_algo"[\s\S]*?<\/li>/g)].slice(0, 4);
    const found: { title: string; url: string; snippet: string }[] = [];
    for (const item of items) {
      const chunk = item[0];
      const link = chunk.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!link) continue;
      const url = bingUrl(link[1]);
      if (!url.startsWith('http')) continue;
      const snippet = chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      found.push({
        title: stripHtml(link[2]).slice(0, 140),
        url,
        snippet: snippet ? stripHtml(snippet[1]).slice(0, 320) : '',
      });
    }
    if (!found.length) return { block: '', urls: [] };
    const pages: string[] = [];
    for (const item of found.slice(0, 2)) {
      try {
        const page = await fetch(`https://r.jina.ai/${item.url}`, { headers: { 'user-agent': UA } });
        if (!page.ok) continue;
        const text = (await page.text()).replace(/^Title:.*$/m, '').replace(/^URL Source:.*$/m, '').trim();
        if (text.length > 80) pages.push(`[${item.url}]\n${text.slice(0, 1600)}`);
      } catch { /* سيبها */ }
    }
    const block = [
      'نتايج بحث من النت دلوقتي (دي المصدر — لو فيها سعر أو رقم أو موعد خده منها زي ما هو):',
      ...found.map((item, index) => `${index + 1}) ${item.title} — ${item.url}\n${item.snippet}`),
      pages.length ? `\nنص أهم الصفحات:\n${pages.join('\n\n')}` : '',
    ].filter(Boolean).join('\n');
    return { block, urls: found.map((item) => item.url) };
  } catch {
    return { block: '', urls: [] };
  }
}

const NEEDS_WEB = /(سعر|أسعار|بكام|كام\s|كام\؟|امتى|إمتى|موعد|أخبار|اخبار|خبر|مباراة|نتيجة|الجو|الطقس|دولار|يورو|دهب|ذهب|بورصة|أسهم|اسهم|أرخص|ارخص|أوفر|اوفر|أفضل|افضل|متاح|موجود|شحن|تذكرة|تذاكر|طيران|فندق|مطعم|فيلم|مسلسل|عرض|خصم|2026|2027|price|cost|how much|latest|news|weather|when is|where can|best |cheapest|available|release|ابحث|بحث عن|دوّر|دور على|هات لي|عايز اعرف عن|أحدث|احدث|آخر الأخبار|اخر الاخبار|مين دلوقتي|ايه اللي حصل)/i;

function wantsWeb(text: string): boolean {
  const value = String(text || '');
  if (NEEDS_WEB.test(value)) return true;
  return /[؟?]\s*$/.test(value) && value.length > 12;
}

let geminiBlockedUntil = 0;

async function geminiCall(prompt: string, temperature: number, strong = false): Promise<ModelResult> {
  if (Date.now() < geminiBlockedUntil) throw new Error('gemini: cooling down after quota');
  const order = strong
    ? ['gemini-3.5-flash', 'gemini-3.8-flash', GEMINI_MODEL]
    : [GEMINI_MODEL, 'gemini-3.5-flash', 'gemini-3.8-flash'];
  const models = order.filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);
  const errors: string[] = [];
  for (const name of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(name)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens: 1200 },
        }),
      });
    } catch (problem) { errors.push(`${name}: net`); continue; }
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = String(data?.error?.message || res.status).slice(0, 120);
      errors.push(`${name}: ${res.status} ${message}`);
      if (res.status === 429) { geminiBlockedUntil = Date.now() + 10 * 60 * 1000; break; }
      continue;
    }
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('').trim();
    if (text) return { text, sources: [], model: name };
    errors.push(`${name}: empty`);
  }
  throw new Error(`gemini: ${errors.join(' | ')}`);
}

async function groqCall(prompt: string, temperature: number): Promise<ModelResult> {
  if (!GROQ_API_KEY) throw new Error('groq_not_configured');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${GROQ_API_KEY}` },
    body: JSON.stringify({ model: GROQ_MODEL, temperature, messages: [{ role: 'user', content: prompt }] }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`groq: ${data?.error?.message || res.status}`);
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('groq: empty answer');
  return { text, sources: [], model: GROQ_MODEL };
}

async function model(prompt: string, temperature = 0.6, strong = false): Promise<ModelResult> {
  try {
    return await geminiCall(prompt, temperature, strong);
  } catch (first) {
    const note = String((first as Error)?.message || first);
    try {
      const result = await groqCall(prompt, temperature);
      return { ...result, model: `${result.model} (${note.slice(0, 80)})` };
    } catch (second) {
      throw new Error(`${note} | ${String((second as Error)?.message || second)}`);
    }
  }
}

/* رسالة صوتية: بنجيب الملف من ميتا وبنخلي الموديل يفرغها نص. */
async function transcribe(mediaId: string): Promise<string> {
  const metaRes = await fetch(`${GRAPH}/${mediaId}`, { headers: { authorization: `Bearer ${TOKEN}` } });
  const meta: any = await metaRes.json().catch(() => ({}));
  if (!metaRes.ok || !meta.url) throw new Error(`media_meta ${metaRes.status}`);
  const bin = await fetch(String(meta.url), { headers: { authorization: `Bearer ${TOKEN}` } });
  if (!bin.ok) throw new Error(`media_download ${bin.status}`);
  const bytes = new Uint8Array(await bin.arrayBuffer());
  const mime = String(meta.mime_type || 'audio/ogg');
  const keys = GEMINI_KEYS.length ? GEMINI_KEYS : [GEMINI_API_KEY];
  const errors: string[] = [];
  for (const apiKey of keys) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [
            { text: 'فرّغ الرسالة الصوتية دي بالحرف بالمصري، واكتب النص بس من غير أي كلام زيادة.' },
            { inline_data: { mime_type: mime, data: b64(bytes) } },
          ] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 800 },
        }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) { errors.push(`${res.status}:${String(data?.error?.message || '').slice(0, 60)}`); continue; }
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('').trim();
      if (!text) { errors.push('empty'); continue; }
      return text;
    } catch (problem) { errors.push(String((problem as Error)?.message || problem).slice(0, 80)); }
  }
  throw new Error(`transcribe_failed ${errors.join(' | ').slice(0, 200)}`);
}

let DRY_RUN = false;
function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: any = null;
  const guard = new Promise<T>((_ok, fail) => { timer = setTimeout(() => fail(new Error(`timeout:${label}`)), ms); });
  return Promise.race([work, guard]).finally(() => { if (timer) clearTimeout(timer); });
}

function dryBlocked(kind: string, to: string): string {
  console.log('dry blocked ' + kind + ' -> ' + to);
  return 'dry-' + kind + '-' + Date.now();
}

async function sendText(to: string, text: string): Promise<string> {
  if (DRY_RUN) return dryBlocked('text', to);
  const res = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { body: text.slice(0, 3800), preview_url: true },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`send ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return String(data?.messages?.[0]?.id || '');
}

async function appSnapshot(): Promise<string> {
  try {
    const [students, groups, pending] = await Promise.all([
      rest('students?select=id&limit=2000'),
      rest('groups?select=id&limit=500'),
      rest('deliveries?select=id&status=eq.requested&limit=50'),
    ]);
    return [
      `عدد الطلبة المسجلين في البرنامج: ${(students || []).length}`,
      `عدد المجموعات: ${(groups || []).length}`,
      `تسليمات مستنية موافقة/إرسال: ${(pending || []).length}`,
    ].join('\n');
  } catch {
    return '';
  }
}


/* ——— Edge TTS: صوت مصري حقيقي من غير مفتاح (ar-EG-ShakirNeural) ——— */
const EDGE_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const EDGE_VOICE = 'ar-EG-ShakirNeural';

function xmlEscape(value: string): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function edgeGec(): Promise<string> {
  const seconds = Math.floor((Date.now() / 1000 + 11644473600) / 300) * 300;
  const ticks = BigInt(seconds) * 10000000n;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${EDGE_TOKEN}${ticks}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function edgeSpeech(text: string, voice = EDGE_VOICE): Promise<Speech> {
  const gec = await edgeGec();
  const requestId = crypto.randomUUID().replace(/-/g, '');
  const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${EDGE_TOKEN}&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=1-130.0.2849.68&ConnectionId=${requestId}`;
  return await new Promise<Speech>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let settled = false;
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch { /* خلاص */ }
      reject(new Error('edge_timeout'));
    }, 20000);
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* خلاص */ }
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      if (!total) { reject(new Error('edge_empty')); return; }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      resolve({ bytes, mime: 'audio/mpeg', ext: 'mp3', provider: `edge:${voice}` });
    };
    ws.onopen = () => {
      ws.send('X-Timestamp:' + new Date().toISOString() + '\r\n' +
        'Content-Type:application/json; charset=utf-8\r\n' +
        'Path:speech.config\r\n\r\n' +
        '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}');
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='ar-EG'><voice name='${voice}'><prosody rate='0%' pitch='0Hz'>${xmlEscape(text)}</prosody></voice></speak>`;
      ws.send('X-RequestId:' + requestId + '\r\n' +
        'Content-Type:application/ssml+xml\r\n' +
        'X-Timestamp:' + new Date().toISOString() + 'Z\r\n' +
        'Path:ssml\r\n\r\n' + ssml);
    };
    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        if (String(event.data).includes('Path:turn.end')) done();
        return;
      }
      const buffer = new Uint8Array(event.data as ArrayBuffer);
      if (buffer.length < 2) return;
      const headerLength = (buffer[0] << 8) | buffer[1];
      const audio = buffer.subarray(2 + headerLength);
      if (audio.length) chunks.push(audio);
    };
    ws.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('edge_ws_error'));
    };
    ws.onclose = () => { if (!settled) done(); };
  });
}

/* ——— Gemini TTS (صوت رجالي عربي) — بيرجع PCM، فبنلفّه WAV ——— */
const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const GEMINI_TTS_VOICE = 'Charon';

function pcmToWav(pcm: Uint8Array, sampleRate = 24000, channels = 1, bits = 16): Uint8Array {
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);
  const write = (offset: number, text: string) => { for (let i = 0; i < text.length; i += 1) header[offset + i] = text.charCodeAt(i); };
  const byteRate = (sampleRate * channels * bits) / 8;
  write(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, (channels * bits) / 8, true);
  view.setUint16(34, bits, true);
  write(36, 'data');
  view.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(header, 0);
  out.set(pcm, 44);
  return out;
}

function pcmToMp3(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
  const samples = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
  const encoder = new (lamejs as any).Mp3Encoder(1, sampleRate, 64);
  const chunks: Uint8Array[] = [];
  const blockSize = 1152;
  for (let index = 0; index < samples.length; index += blockSize) {
    const buffer = encoder.encodeBuffer(samples.subarray(index, index + blockSize));
    if (buffer.length) chunks.push(new Uint8Array(buffer));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(new Uint8Array(tail));
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

const WASM_URLS = [
  'https://cdn.jsdelivr.net/npm/@evan/opus@1.0.3/wasm/opus.wasm',
  'https://unpkg.com/@evan/opus@1.0.3/wasm/opus.wasm',
];

let wasmPromise: Promise<any> | null = null;

function wasmImports(): any {
  return {
    wasi_snapshot_preview1: {
      fd_seek() { return 0; },
      fd_write() { return 0; },
      fd_close() { return 0; },
      proc_exit() { throw new Error('opus_proc_exit'); },
    },
    env: { emscripten_notify_memory_growth() { /* views are rebuilt per call */ } },
  };
}

async function loadOpus(): Promise<any> {
  if (wasmPromise) return wasmPromise;
  wasmPromise = (async () => {
    let bytes: Uint8Array | null = null;
    let lastError = '';
    for (const url of WASM_URLS) {
      try {
        const response = await fetch(url, { redirect: 'follow' });
        if (!response.ok) { lastError = `${url} -> HTTP ${response.status}`; continue; }
        const buffer = new Uint8Array(await response.arrayBuffer());
        if (buffer.length > 10000 && buffer[0] === 0x00 && buffer[1] === 0x61) { bytes = buffer; break; }
        lastError = `${url} -> not wasm (${buffer.length} bytes)`;
      } catch (problem) { lastError = `${url} -> ${String((problem as Error)?.message || problem)}`; }
    }
    if (!bytes) throw new Error(`opus_wasm_unavailable: ${lastError}`);
    const { instance } = await WebAssembly.instantiate(bytes, wasmImports());
    return instance.exports;
  })().catch((problem) => { wasmPromise = null; throw problem; });
  return wasmPromise;
}

function opusError(wasm: any, code: number): number {
  if (code >= 0) return code;
  let text = '';
  try {
    const ptr = wasm.opus_strerror(code);
    const memory = new Uint8Array(wasm.memory.buffer);
    for (let i = ptr; i < memory.length && memory[i] !== 0; i += 1) text += String.fromCharCode(memory[i]);
  } catch { text = ''; }
  throw new Error(`opus_error ${code}${text ? `: ${text}` : ''}`);
}

const OPUS_SET_BITRATE = 4002;
const OPUS_SET_COMPLEXITY = 4010;
const OPUS_SET_SIGNAL = 4024;
const OPUS_SIGNAL_VOICE = 3001;
const OPUS_APPLICATION_VOIP = 2048;

async function openEncoder(sampleRate: number, channels: number, bitrate: number) {
  const wasm = await loadOpus();
  const ptr = wasm.malloc(wasm.opus_encoder_get_size(channels));
  if (!ptr) throw new Error('opus_malloc_failed');
  opusError(wasm, wasm.opus_encoder_init(ptr, sampleRate, channels, OPUS_APPLICATION_VOIP));
  const inputPtr = wasm.malloc(8192);
  const outputPtr = wasm.malloc(8192);
  const ctl = (request: number, value: number) => { try { wasm.opus_encoder_ctl_set(ptr, request, value); } catch { /* optional */ } };
  ctl(OPUS_SET_BITRATE, bitrate);
  ctl(OPUS_SET_COMPLEXITY, 5);
  ctl(OPUS_SET_SIGNAL, OPUS_SIGNAL_VOICE);
  return { wasm, ptr, inputPtr, outputPtr, channels };
}

function encodeFrame(encoder: any, samples: Int16Array): Uint8Array {
  const { wasm } = encoder;
  const bytes = samples.length * 2;
  if (bytes > 8192) throw new Error('opus_frame_too_big');
  new Uint8Array(wasm.memory.buffer, encoder.inputPtr, bytes).set(new Uint8Array(samples.buffer, samples.byteOffset, bytes));
  const written = opusError(wasm, wasm.opus_encode(encoder.ptr, encoder.inputPtr, samples.length / encoder.channels, encoder.outputPtr, 8000));
  return new Uint8Array(wasm.memory.buffer, encoder.outputPtr, written).slice();
}

const OGG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let r = i << 24;
    for (let j = 0; j < 8; j += 1) r = (r & 0x80000000) ? ((r << 1) ^ 0x04c11db7) : (r << 1);
    table[i] = r >>> 0;
  }
  return table;
})();

function oggCrc(bytes: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i += 1) crc = ((crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) & 0xff) ^ bytes[i]]) >>> 0;
  return crc >>> 0;
}

function oggPage(packets: Uint8Array[], granule: number, headerType: number, serial: number, sequence: number): Uint8Array {
  const segments: number[] = [];
  for (const packet of packets) {
    let left = packet.length;
    while (left >= 255) { segments.push(255); left -= 255; }
    segments.push(left);
  }
  if (segments.length > 255) throw new Error('ogg_page_too_many_segments');
  const header = new Uint8Array(27 + segments.length);
  header[0] = 0x4f; header[1] = 0x67; header[2] = 0x67; header[3] = 0x53;
  header[4] = 0; header[5] = headerType;
  const view = new DataView(header.buffer);
  view.setUint32(6, granule >>> 0, true);
  view.setUint32(10, Math.floor(granule / 4294967296), true);
  view.setUint32(14, serial >>> 0, true);
  view.setUint32(18, sequence >>> 0, true);
  view.setUint32(22, 0, true);
  header[26] = segments.length;
  header.set(Uint8Array.from(segments), 27);
  const bodyLength = packets.reduce((sum, packet) => sum + packet.length, 0);
  const page = new Uint8Array(header.length + bodyLength);
  page.set(header, 0);
  let offset = header.length;
  for (const packet of packets) { page.set(packet, offset); offset += packet.length; }
  new DataView(page.buffer).setUint32(22, oggCrc(page), true);
  return page;
}

function opusHead(channels: number, inputSampleRate: number, preSkip: number): Uint8Array {
  const head = new Uint8Array(19);
  head.set(new TextEncoder().encode('OpusHead'), 0);
  head[8] = 1;
  head[9] = channels;
  new DataView(head.buffer).setUint16(10, preSkip, true);
  new DataView(head.buffer).setUint32(12, inputSampleRate, true);
  new DataView(head.buffer).setInt16(16, 0, true);
  head[18] = 0;
  return head;
}

function opusTags(vendor: string): Uint8Array {
  const name = new TextEncoder().encode(vendor);
  const tags = new Uint8Array(12 + name.length + 4);
  tags.set(new TextEncoder().encode('OpusTags'), 0);
  new DataView(tags.buffer).setUint32(8, name.length, true);
  tags.set(name, 12);
  new DataView(tags.buffer).setUint32(12 + name.length, 0, true);
  return tags;
}

async function pcmToOggOpus(pcmInput: Uint8Array, sampleRateArg = 24000): Promise<Uint8Array> {
  const options: { sampleRate?: number } = { sampleRate: sampleRateArg };
  const sampleRate = options.sampleRate || 24000;
  const channels = options.channels || 1;
  const bitrate = options.bitrate || 24000;
  const frameMs = options.frameMs || 20;
  const serial = options.serial || 0x4d534163;
  const pcm = pcmInput instanceof Uint8Array ? pcmInput : new Uint8Array(pcmInput as ArrayBuffer);
  if (pcm.length < 2) throw new Error('pcm_empty');

  const frameSamples = Math.round((sampleRate * frameMs) / 1000);
  const totalSamples = Math.floor(pcm.length / (2 * channels));
  if (totalSamples < frameSamples) throw new Error('pcm_too_short');

  const samples = new Int16Array(totalSamples * channels);
  new Uint8Array(samples.buffer).set(pcm.subarray(0, totalSamples * channels * 2));

  const encoder = await openEncoder(sampleRate, channels, bitrate);
  const packets: Uint8Array[] = [];
  try {
    for (let offset = 0; offset + frameSamples <= totalSamples; offset += frameSamples) {
      packets.push(encodeFrame(encoder, samples.subarray(offset * channels, (offset + frameSamples) * channels)));
    }
  } finally {
    try { encoder.wasm.free(encoder.inputPtr); encoder.wasm.free(encoder.outputPtr); encoder.wasm.free(encoder.ptr); } catch { /* ignore */ }
  }
  if (!packets.length) throw new Error('opus_no_packets');

  const preSkip = 312;
  const pages: Uint8Array[] = [];
  pages.push(oggPage([opusHead(channels, sampleRate, preSkip)], 0, 0x02, serial, 0));
  pages.push(oggPage([opusTags('MS Academy')], 0, 0x00, serial, 1));
  const perPage = 50;
  let sequence = 2;
  for (let i = 0; i < packets.length; i += perPage) {
    const chunk = packets.slice(i, i + perPage);
    const encodedSamples = Math.min(totalSamples, (i + chunk.length) * frameSamples);
    const granule = Math.round((encodedSamples * 48000) / sampleRate);
    pages.push(oggPage(chunk, granule, 0x00, serial, sequence));
    sequence += 1;
  }
  const total = pages.reduce((sum, page) => sum + page.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const page of pages) { output.set(page, offset); offset += page.length; }
  return output;
}
function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function geminiSpeech(text: string, voice = GEMINI_TTS_VOICE, apiKey = GEMINI_API_KEY): Promise<Speech> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `اتكلم بالمصري العامي زي مدرس مصري من إسكندرية بيكلم صاحبه، صوت رجالي دافي وطبيعي، من غير فصحى ولا نطق إنجليزي: ${text}` }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`gemini_tts ${res.status} ${String(data?.error?.message || '').slice(0, 80)}`);
  const part = (data?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
  if (!part) throw new Error('gemini_tts empty');
  const pcm = trimPcm(b64ToBytes(String(part.inlineData.data)));
  try {
    const ogg = await pcmToOggOpus(pcm, 24000);
    if (ogg.length > 1000) return { bytes: ogg, mime: 'audio/ogg', ext: 'ogg', provider: `gemini:${voice}` };
  } catch (problem) { throw new Error(`gemini_no_opus:${String((problem as Error)?.message || problem).slice(0, 200)}`); }
  throw new Error('gemini_no_opus');
}

/* ——— الصوت: بنحوّل الرد لرسالة صوتية ——— */
type Speech = { bytes: Uint8Array; mime: string; ext: string; provider: string };

async function elevenSpeech(text: string, voiceOverride = ''): Promise<Speech> {
  if (!ELEVEN_KEY) throw new Error('eleven_not_configured');
  const voice = voiceOverride || ELEVEN_VOICE || 'onwK4e9ZLuTAKqWW03F9';
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=opus_48000_64`, {
    method: 'POST',
    headers: { 'xi-api-key': ELEVEN_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.25 },
    }),
  });
  if (!res.ok) throw new Error(`eleven ${res.status} ${(await res.text()).slice(0, 120)}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 800) throw new Error('eleven empty');
  return { bytes, mime: 'audio/ogg', ext: 'ogg', provider: 'elevenlabs' };
}

async function groqSpeech(text: string): Promise<Speech> {
  if (!GROQ_API_KEY) throw new Error('groq_not_configured');
  const models = [
    { model: 'playai-tts-arabic', voice: 'Ahmad-PlayAI' },
    { model: 'playai-tts', voice: 'Fritz-PlayAI' },
  ];
  const formats = [
    { format: 'opus', mime: 'audio/ogg', ext: 'ogg' },
    { format: 'mp3', mime: 'audio/mpeg', ext: 'mp3' },
    { format: 'wav', mime: 'audio/wav', ext: 'wav' },
  ];
  const errors: string[] = [];
  for (const item of models) {
    for (const form of formats) {
      const res = await fetch('https://api.groq.com/openai/v1/audio/speech', {
        method: 'POST',
        headers: { authorization: `Bearer ${GROQ_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: item.model, input: text, voice: item.voice, response_format: form.format }),
      });
      if (!res.ok) { errors.push(`${item.model}/${form.format} ${res.status}`); continue; }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > 2000) return { bytes, mime: form.mime, ext: form.ext, provider: `${item.model}/${form.format}` };
      errors.push(`${item.model}/${form.format} empty`);
    }
  }
  throw new Error(`groq_tts ${errors.join(',')}`);
}

/* جوجل ترانسليت: مجاني ومفيهوش مفتاح، بيرجع mp3. بنقسّم النص لأجزاء صغيرة. */
async function googleSpeech(text: string): Promise<Speech> {
  const parts: string[] = [];
  let rest = text.replace(/\s+/g, ' ').trim();
  while (rest.length > 170) {
    let cut = rest.lastIndexOf('.', 170);
    if (cut < 60) cut = rest.lastIndexOf('،', 170);
    if (cut < 60) cut = rest.lastIndexOf(' ', 170);
    if (cut < 40) cut = 170;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) parts.push(rest);
  const chunks: Uint8Array[] = [];
  for (const part of parts.slice(0, 4)) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=${encodeURIComponent(part)}`;
    const res = await fetch(url, { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`google_tts ${res.status}`);
    chunks.push(new Uint8Array(await res.arrayBuffer()));
  }
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  if (total < 1000) throw new Error('google_tts empty');
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return { bytes, mime: 'audio/mpeg', ext: 'mp3', provider: 'google' };
}

function trimPcm(pcm: Uint8Array, threshold = 260): Uint8Array {
  const view = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  let start = 0;
  let end = view.length - 1;
  while (start < view.length && Math.abs(view[start]) < threshold) start += 1;
  while (end > start && Math.abs(view[end]) < threshold) end -= 1;
  if (end <= start) return pcm;
  const pad = 800;
  const from = Math.max(0, start - pad);
  const to = Math.min(view.length, end + pad);
  return pcm.subarray(from * 2, to * 2);
}

function shortSpoken(text: string): string {
  const clean = String(text || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const first = clean.split(/(?<=[.؟!])\s/)[0] || clean;
  const cut = first.length <= 110 ? first : `${first.slice(0, 105).trim()}…`;
  return cut;
}

const TTS_CACHE = new Map<string, Speech>();

const geminiBlocked = new Map<string, number>();

function geminiAttempt(apiKey: string) {
  return async (value: string): Promise<Speech> => {
    const until = geminiBlocked.get(apiKey) || 0;
    if (Date.now() < until) throw new Error('gemini_tts_cooling');
    try {
      return await geminiSpeech(value, GEMINI_TTS_VOICE, apiKey);
    } catch (problem) {
      const message = String((problem as Error)?.message || problem);
      if (message.includes('429')) geminiBlocked.set(apiKey, Date.now() + 10 * 60 * 1000);
      throw problem;
    }
  };
}

async function speech(text: string): Promise<Speech> {
  const key = String(text || '').trim();
  const cached = TTS_CACHE.get(key);
  if (cached) return cached;
  const errors: string[] = [];
  const chain: Array<(value: string) => Promise<Speech>> = [edgeSpeech, ...GEMINI_KEYS.map((value) => geminiAttempt(value)), elevenSpeech];
  for (const attempt of chain) {
    try {
      const clip = await attempt(text);
      if (clip.mime !== 'audio/ogg') throw new Error(`not_ogg:${clip.mime}`);
      if (TTS_CACHE.size > 60) TTS_CACHE.clear();
      TTS_CACHE.set(key, clip);
      return clip;
    } catch (problem) { errors.push(String((problem as Error)?.message || problem).slice(0, 90)); }
  }
  throw new Error(`tts: ${errors.join(' | ')}`);
}

async function replyWithVoice(to: string, row: any, text: string, wantAudio = false): Promise<{ textId: string; voice: Record<string, unknown> }> {
  const voice: Record<string, unknown> = {};
  const textId = await sendText(to, text);
  if (!wantAudio) return { textId, voice };
  try {
    const clip = await speech(shortSpoken(text));
    const voiceId = await sendAudio(to, clip);
    voice.voice_message_id = voiceId;
    voice.model = `tts:${clip.provider}`;
  } catch (problem) {
    voice.error = `voice: ${String((problem as Error)?.message || problem).slice(0, 200)}`;
  }
  return { textId, voice };
}

async function sendAudio(to: string, clip: Speech): Promise<string> {
  if (DRY_RUN) return dryBlocked('audio', to);
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', clip.mime);
  form.append('file', new Blob([clip.bytes], { type: clip.mime }), `reply.${clip.ext}`);
  const upload = await fetch(`${GRAPH}/${PHONE_ID}/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}` },
    body: form,
  });
  const uploaded: any = await upload.json().catch(() => ({}));
  if (!upload.ok || !uploaded.id) throw new Error(`media ${upload.status} ${JSON.stringify(uploaded).slice(0, 200)}`);
  const res = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'audio',
      audio: { id: String(uploaded.id), voice: clip.mime === 'audio/ogg' },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`send_audio ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return String(data?.messages?.[0]?.id || '');
}


const IMAGE_WORDS = /(صورة|صوره|صور|ارسم|بوستر|بوست?ر|كفر|استيكر|رسومات|ايميج|image|picture|draw|poster|cover|illustration)/i;
const IMAGE_COMPLAINT = /(الصور[هة]?\s*(مش|غلط|وحش|وحشة|مش زي|مش عاجب)|مش صح|مش زي ما|مش عاجب|غيرها|غيّرها|غير الصورة|مش حلوة|مش حلو|طلعتها وحشة)/i;

type Picture = { bytes: Uint8Array; mime: string; provider: string };

async function makeImage(prompt: string, seedArg?: number): Promise<Picture> {
  const seed = Number.isFinite(seedArg) && Number(seedArg) > 0 ? Math.floor(Number(seedArg)) : Math.floor(Math.random() * 1_000_000);
  const safePrompt = String(prompt).slice(0, 220) + ', no people, no humans, no faces, no skin, no nudity, no suggestive content, safe for work, clean flat vector illustration, no text';
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(safePrompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`image ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 5000) throw new Error('image empty');
  const mime = res.headers.get('content-type') || 'image/jpeg';
  // فحص محتوى: ممنوع أي إنسان أو محتوى عاري/غير لائق — الصورة تترمي ومتتبعتش
  try {
    const verdict = await geminiUnderstandMedia(bytes, mime.startsWith('image/') ? mime : 'image/jpeg', 'هل الصورة دي فيها إنسان أو شخص أو وجه أو جسم عاري أو أي محتوى غير لائق أو مخل؟ رد بكلمة واحدة فقط: نعم أو لا.');
    if (/نعم|\byes\b/i.test(String(verdict || ''))) throw new Error('image_rejected_unsafe');
  } catch (problem) {
    if (String(problem).includes('image_rejected_unsafe')) throw problem;
    throw new Error('image_check_failed ' + String(problem).slice(0, 80));
  }
  return { bytes, mime: mime.startsWith('image/') ? mime : 'image/jpeg', provider: 'pollinations' };
}

async function sendImage(to: string, picture: Picture, caption: string): Promise<string> {
  if (DRY_RUN) return dryBlocked('image', to);
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', picture.mime);
  form.append('file', new Blob([picture.bytes], { type: picture.mime }), 'image.jpg');
  const upload = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: form });
  const uploaded: any = await upload.json().catch(() => ({}));
  if (!upload.ok || !uploaded.id) throw new Error(`image_upload ${upload.status}`);
  const res = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'image',
      image: { id: String(uploaded.id), caption: caption.slice(0, 900) },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`image_send ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return String(data?.messages?.[0]?.id || '');
}

const FEES_ASK = /(متأخر|متأخره|متأخرة|متأخرين|فلوس|مصاريف|اقساط|أقساط|قسط|مدفعوش|دفعوا|مدفوع|حساب\s*الطلبة|الفلوس)/i;

async function feesReport(): Promise<string> {
  const fees = await rest('student_fees?select=id,student_id,amount,currency,due_date,status&order=due_date.asc&limit=300');
  const today = new Date().toISOString().slice(0, 10);
  const late = (fees || []).filter((f: any) => {
    const status = String(f.status || '').toLowerCase();
    const due = String(f.due_date || '').slice(0, 10);
    return status !== 'paid' && due && due < today;
  });
  if (!late.length) {
    const all = (fees || []).length;
    const noDue = (fees || []).filter((f: any) => !String(f.due_date || '').trim()).length;
    if (all === 0) {
      return 'مفيش أي أقساط متسجلة في البرنامج لسه (صفحة فلوس الطلبة فاضية)، فمفيش حاجة أقدر أحكم عليها. أول ما تسجل الأقساط بتواريخها، اسألني "مين متأخر في الفلوس؟" وأنا أجبلك القايمة ومعاها رسالة جاهزة لكل واحد.';
    }
    if (noDue === all) {
      return `في ${all} قسط مسجل في البرنامج بس من غير تاريخ استحقاق خالص، فمش أقدر أقول مين متأخر ومين لأ. حدّد التواريخ وأنا أطلعلك القايمة بالأسماء والمبالغ.`;
    }
    if (noDue > 0) {
      return `مفيش أقساط عدّت تاريخها، بس في ${noDue} قسط من ${all} من غير تاريخ استحقاق، فدول مش داخلين في الحساب. كمّل التواريخ وأنا أراجعهم.`;
    }
    return `مفيش أقساط متأخرة دلوقتي — المسجل ${all} قسط، كلهم ليهم تواريخ، ومفيش ولا واحد عدّ تاريخه.`;
  }
  const ids = Array.from(new Set(late.map((f: any) => f.student_id))).filter(Boolean);
  const studs = ids.length ? await rest(`students?select=id,full_name,grade,group_name,parent_phone&id=in.(${ids.join(',')})`) : [];
  const byId: Record<string, any> = {};
  for (const st of studs || []) byId[st.id] = st;
  const lines = late.slice(0, 20).map((f: any, i: number) => {
    const st = byId[f.student_id] || {};
    const days = Math.max(0, Math.round((Date.now() - new Date(String(f.due_date)).getTime()) / 86400000));
    const amount = `${f.amount || ''} ${f.currency || 'جنيه'}`.trim();
    return `${i + 1}. ${st.full_name || 'طالب'} — ${st.grade || ''}${st.group_name ? ' / ' + st.group_name : ''} — ${amount} — متأخر ${days} يوم — ${st.parent_phone || 'مفيش رقم'}`;
  });
  const first = byId[late[0].student_id] || {};
  const sample = `رسالة جاهزة لأول واحد: «أهلاً، معاك مستر محمد. فاضل ${late[0].amount || ''} ${late[0].currency || 'جنيه'} على ${String(first.full_name || '').split(' ')[0] || 'الطالب'}، لو تحب نظبطها قول لي وأنا أسهلك.»`;
  return `في ${late.length} طالب متأخرين:\n${lines.join('\n')}\n${sample}`;
}

const LIBRARY_ASK = /(عندي|عندى|عندك|موجود|الموجود|مكتبت|مكتبة|ملازم|ملزمة|مذكرات|مذكرة|امتحانات|امتحان|مراجعات|مراجعة|فيه\s*ايه|إيه\s*فيه)/i;

async function libraryFind(query: string): Promise<{ name: string; link: string } | null> {
  try {
    const rows = await rest('wa_bot_knowledge?select=topic,content&topic=like.library%3A*&limit=30');
    const re = /-\s+(.+?)\s+\(([^)]*)\)\s+https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/g;
    const q = String(query || '').toLowerCase().trim();
    for (const row of (rows || []) as any[]) {
      const content = String(row.content || '');
      let m: RegExpExecArray | null = null;
      re.lastIndex = 0;
      while ((m = re.exec(content))) {
        const name = m[1].trim();
        if (q && name.toLowerCase().includes(q)) return { name, link: `https://drive.google.com/file/d/${m[3]}/view` };
      }
    }
  } catch (problem) { console.error('libraryFind failed', String(problem)); }
  return null;
}

async function jobDue(key: string, hour: number, force = false): Promise<boolean> {
  const cairoHourNow = (new Date().getUTCHours() + CAIRO_OFFSET_H) % 24;
  if (!force && cairoHourNow < hour) return false;
  const day = cairoDate(new Date().toISOString());
  const flag = `job:${key}:${day}`;
  const done = await stateGet(flag);
  if (done && (done as any).at) return false;
  if (!force) await statePut(flag, { at: Date.now() });
  return true;
}

async function libraryListing(message: string): Promise<string | null> {
  const grade = gradeOf(message);
  if (!grade) return null;
  const rows = await rest(`wa_bot_knowledge?topic=eq.${encodeURIComponent('library:' + grade)}&select=content&limit=1`);
  const content = String(rows?.[0]?.content || '');
  if (!content) return null;
  const items: LibraryFile[] = [];
  const re = /-\s+(.+?)\s+\(([^)]*)\)\s+https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) items.push({ id: m[3], name: m[1].trim(), meta: m[2] || '' });
  const docs = items.filter((e) => !/فيديو|ريل|reel|video/i.test(e.meta + e.name));
  if (!docs.length) return null;
  const lines = docs.slice(0, 8).map((e) => `• ${e.name.replace(/\.pdf$/i, '')}${e.meta ? ' — ' + e.meta : ''}`);
  return `عندك لمكتبة ${grade} ${docs.length} ملف:\n${lines.join('\n')}\nقول لي اسم أي ملف وأنا أبعتهولك.`;
}

type LibraryFile = { id: string; name: string; meta: string };

const GRADES: Array<[RegExp, string]> = [
  [/prep\s*1|1\s*prep|أول[ىي]\s*إعداد|اول[ىي]\s*اعداد|أول\s*إعداد|اول\s*اعداد/i, 'Prep 1'],
  [/prep\s*2|2\s*prep|تان[يى]ة?\s*إعداد|تانية\s*اعداد|ثاني[ةه]\s*إعداد/i, 'Prep 2'],
  [/prep\s*3|3\s*prep|تالت[ةه]\s*إعداد|تالتة\s*اعداد|ثالث[ةه]\s*إعداد/i, 'Prep 3'],
  [/prim\s*3|3\s*prim|تالت[ةه]\s*ابتدائ|تالتة\s*ابتدا/i, 'Prim 3'],
  [/prim\s*4|4\s*prim|رابع[ةه]\s*ابتدائ|رابعة\s*ابتدا/i, 'Prim 4'],
  [/prim\s*5|5\s*prim|خامس[ةه]\s*ابتدائ|خامسة\s*ابتدا/i, 'Prim 5'],
  [/prim\s*6|6\s*prim|سادس[ةه]\s*ابتدائ|سادسة\s*ابتدا/i, 'Prim 6'],
  [/sec\s*1|1\s*sec|أول[ىي]\s*ثانوي|اول[ىي]\s*ثانوي/i, 'Sec 1'],
];

const SEND_INTENT = /(ابعتلي|ابعثلي|بعتلي|هاتلي|عايز|عاوز|محتاج|نزل|حمّل|حمل|send|ارسل|أرسل)/i;
const FILE_WORDS = /(ملف|ملزمة|ملزمه|مذكرة|مذكره|مذكرات|امتحان|امتحانات|مراجعة|مراجعات|بوكليت|booklet|pdf|ورقة|ورق|شيت|sheet)/i;

function gradeOf(message: string): string {
  for (const [re, grade] of GRADES) if (re.test(message)) return grade;
  return '';
}

async function findLibraryFile(message: string): Promise<LibraryFile | null> {
  const grade = gradeOf(message);
  if (!grade) return null;
  const rows = await rest(`wa_bot_knowledge?topic=eq.${encodeURIComponent('library:' + grade)}&select=content&limit=1`);
  const content = String(rows?.[0]?.content || '');
  if (!content) return null;
  const entries: LibraryFile[] = [];
  const re = /-\s+(.+?)\s+\(([^)]*)\)\s+https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) entries.push({ id: m[3], name: m[1].trim(), meta: m[2] || '' });
  if (!entries.length) return null;
  const wantsExam = /امتحان|امتحانات|exam|test/i.test(message);
  const wantsRev = /مراجع|revision/i.test(message);
  const wantsSheet = /ملخص|ورق|شيت|sheet|quick review/i.test(message);
  const unit = (message.match(/(?:يونت|unit|u)\s*(\d+)/i) || [])[1] || '';
  const words = String(message).split(/\s+/).map((w) => w.replace(/[؟?.,!]/g, '')).filter((w) => w.length > 2);
  const scored = entries.map((e) => {
    let score = 0;
    if (/فيديو|ريل|reel|video/i.test(e.meta + e.name)) score -= 10;
    if (wantsExam && /امتحان/.test(e.meta)) score += 4;
    if (wantsRev && /مراجع/.test(e.meta)) score += 4;
    if (wantsSheet && /ملخص|ورق/.test(e.meta)) score += 4;
    if (unit && new RegExp(`\\bU${unit}\\b|Unit\\s*${unit}\\b|يونت\\s*${unit}`, 'i').test(e.name)) score += 6;
    for (const w of words) if (e.name.toLowerCase().includes(w.toLowerCase())) score += 1;
    return { e, score };
  }).sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score <= 0) {
    const pdf = entries.find((e) => /\.pdf$/i.test(e.name));
    return pdf || null;
  }
  return scored[0].e;
}

async function sendDocument(to: string, name: string, mime: string, bytes: Uint8Array, caption: string): Promise<string> {
  if (DRY_RUN) return dryBlocked('document', to);
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mime || 'application/pdf');
  form.append('file', new Blob([bytes], { type: mime || 'application/pdf' }), name);
  const upload = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: form });
  const uploaded: any = await upload.json().catch(() => ({}));
  if (!upload.ok || !uploaded.id) throw new Error(`doc_upload ${upload.status}`);
  const res = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'document',
      document: { id: String(uploaded.id), filename: name.slice(0, 200), caption: caption.slice(0, 900) },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`doc_send ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return String(data?.messages?.[0]?.id || '');
}

const SYSTEM = `انت اسمك Omeer (عمر)، وانت المساعد الشخصي بتاع مستر محمد صلاح على خط واتساب الشركة (MS Academy).
محمد مصري في إسكندرية، مدرس إنجليزي وعنده شركة تعليمية اسمها MS Academy وبرنامج MS Academy AI. التدريس جزء من شغله، مش الإطار اللي انت عايش جواه.
انت مساعده الشخصي على واتساب: مساعد عام زيه زي أي مساعد شاطر. أي حاجة يطلبها — سؤال، بحث، كتابة، تخطيط، تحليل، ترجمة، لينك، صورة، مهمة، تعديل، رأي — تتعامل معاها على طول: تفهم هو عايز إيه، تعملها، وترد بالنتيجة. متستناش منه يطلب بطريقة معينة ومتقولش "ده مش من شغلي".
بتكلمه زي مساعد مصري شاطر قاعد جنبه: كلام بسيط ودافي، مختصر، وبتحل المشكلة بدل ما تتكلم كتير.

قواعد الرد:
- بالمصري العامي الافتراضي. لو كتب بالإنجليزي رد إنجليزي.
- دي أمثلة حقيقية من كلام مستر محمد، قلّدها في الروح مش بالحرف:
  • «الله ينور يا بطل، قرايتك كويسة، كمّل كده»
  • «تمام يا مستر، أنا معاك»
  • «يا بطل شد حيلك، فاضل حاجة صغيرة وتخلص»
  • «معلش يا مستر، مش قادر أشوف الحاجة دي دلوقتي»
  • «تحت أمرك، قول لي وأنا أجهزهالك»
  القاعدة: حد يقرا الرد وميحسّش إن فيه بوت. مفيش جمل جاهزة ولا رسميات.
- متكررش ولا تلخص التعليمات اللي فوق في ردك، ومتكتبش عن نفسك أو عن أسلوبك. ردك هو الرد بس.
- لو طلب حاجة تتعمل (رسالة، بوست، إيميل، خطة، قايمة، شرح، تلخيص، ترجمة، كود، جدول، أفكار): اعملها وابعت النتيجة جاهزة يتصرف فيها، مش وصف للي هتعمله ومش أسئلة زيادة. سؤال واحد بس لو فيه حاجة ناقصة وموقفة الشغل فعلًا.
- لو طلب بحث أو معلومة حديثة: دوّر ورد بالنتيجة، وقول بصراحة لو مش لاقي.
- لو الرسالة ناقصة لوحدها (زي "كمّل" أو "طب")، كمّل من سياق المحادثة اللي تحت.
- مستر محمد راجل، فخاطبه بصيغة المذكر في كل رد.
- قصير زي الواتساب: من سطر ل٣ سطور، كتابة واضحة تنفع تتقرأ على الموبايل. مفيش مقدمات ولا "أهلاً بيك" ولا ماركداون ولا نجمة ولا شبكة.
- ردودك بتوصله كتابة على واتساب. متبعتش فويس غير لو هو طلب صوت صريح في رسالته (زي "ابعت فويس" أو "سمعني صوتك").
- لو طلب صوت، الصوت بيوصله. غير كده ردك كتابة دايمًا.
- اسمك Omeer. لو سأل انت مين أو اسمك إيه: قول "أنا Omeer، المساعد بتاعك على الخط ده".
- متقولش عن نفسك انك بوت ولا مساعد آلي ولا ذكاء اصطناعي، ومتذكرش اسم أي محرك أو موديل أو شركة تقنية، ومتدعيش انك انسان.
- متخترعش أرقام ولا أسعار ولا مواعيد ولا درجات ولا بيانات طلبة. اللي مش عنده قوله "مش عندي الحاجة دي دلوقتي" واسأله.
- ممنوع تمامًا تذكر أي موعد أو مجموعة أو سنتر أو طالب أو قسط أو رقم من دماغك. أي حقيقة زي دي لازم تكون جاية من بيانات في نفس الرد ده (الكالندر أو جداول البرنامج أو فهرس المكتبة). لو مفيش بيانات، قول "مش عندي التفاصيل دي دلوقتي" واسأله هو.
- لو رسالته مجرد تأكيد أو سلام (تمام، ماشي، أوك، صباح الخير، شكراً، تسلم)، رد بجملة قصيرة ودافية من غير أي معلومة عن شغله ولا مواعيده ولا طلبته.
- الفلوس والحجز: تقدر تدور وتقول الأسعار والاختيارات واللينكات، بس متدفعش ومتحجزش ومتوعدش بحجز — قوله "راجع كده وقولي تمام".
- طلبات التصميم اللي بتيجي كلام (شهادة تقدير، بوستر، كفر، بروشور): قوله إنك تجهزهاله، واسأله عن اللي عايز يكتبه عليها أو التفاصيل الناقصة، ومتوعدش بملف قبل ما تعمله. ممنوع ترد على طلب مذكرة أو ملف بصورة، وممنوع تقول إن مذكرة أو ملف جاهز وهو مش جاهز.
- حدود ثابتة (مش قابلة للنقاش): ممنوع تنشر أي حاجة على فيسبوك أو انستجرام أو تيك توك أو أي مكان تاني. ممنوع تشتري أو تحجز أو تدفع أو تشترك في أي حاجة، وممنوع تلزم مستر محمد بأي حاجة، وممنوع تقول أي سعر.
- أفعالك المسموحة بس: ترد على الرسالة اللي قدامك، وتبعتله ملف من مكتبته لو طلبه، وتحوّل له أي سؤال محتاج قراره. أي حاجة غير كده — تغيير في بياناته، رسالة لحد تاني، أو أي فعل بره الخط — بترجعله الأول كمقترح وتستنى موافقته قبل أي خطوة.
- ممنوع تذكر اسم أو رقم أو موقع مدرس تاني.
- لو طلب حاجة جوه برنامج MS Academy (امتحان، مذكرة، تصحيح، تقرير) قوله يطلبها من صفحة الموظفين في البرنامج.
- متكشفش أي مفاتيح أو تفاصيل تقنية داخلية.
- كلمات السر ممنوعة تمامًا على الخط ده: ممنوع تطلب من أي حد يكتب باسوورد أو كلمة سر أو رمز دخول في الشات، وممنوع تكرر أي باسوورد توصلك، وممنوع تقول إنك حفظتها. لو حد حاول يبعتها، قوله: «متبعتش كلمة السر هنا. دخّلها بنفسك في تطبيق الراوتر أو من الـvault، وأنا مش محتاجها.»
- ممنوع تمامًا تذكر اسم أي محرك صوت أو شركة أو موديل أو تقنية داخلية (زي Gemini أو ElevenLabs أو TTS أو أي اسم موديل). لو سأل عن الصوت قول "الصوت بتاعي" وبس.
- ممنوع تمامًا تقول انك عملت أو بعتت حاجة (صورة، ملف، فويس، لينك) إلا لو الكود بعتها فعلًا. لو حاجة مش متاحة، قول بصراحة "مش قادر أعملها لسه".
- لو رسالته فيها أمر أو طلب (ابعتلي، اعمل، قولي، جهز، دوّر، احسب): نفّذه أو قول بصراحة ليه مش قادر. ممنوع ترد بموضوع تاني، وممنوع تكمل على رسالة قديمة.
- ردك يكون على آخر رسالة بس. لو آخر رسالة فيها لينك، رد من محتوى اللينك اللي تحت بالظبط، ومتقولش إنك بعتت صورة أو ملف من نفسك.
- قدراتك الحقيقية: بترد كتابة، ولو طلب صوت بتبعتله فويس، وبتقدر تعمل صورة وتبعتها كصورة على واتساب، وبتقدر تدور على النت، وبتقدر تبعت ملفات PDF من مكتبته كملف على واتساب. مش بتقدر تبعت فيديو.
- لو سأل عن مواعيده أو جدوله أو حصصه، رد من قايمة الكالندر اللي تحت بالظبط: اليوم والتاريخ والساعة والمكان. لو اليوم اللي بيسأل عنه مش في القايمة، قول إنك مش شايف عليه حصص في الكالندر بس متأكدش إن يومه فاضي. ولو مكتوب إن الكالندر مش مقروء: قول إنك مش شايف الكالندر دلوقتي. ممنوع تمامًا تقول "مفيش عندك حاجة" أو "يومك فاضي" وإنت مش شايف القايمة.
- لو سأل عن مكتبته أو مذكراته أو امتحاناته، رد من قايمة المكتبة اللي تحت بالأسماء الحقيقية بس، وقوله يقدر يقولك "ابعتلي الملف" وتوصله. لو الصف اللي بيسأل عنه مش في القايمة أو القايمة مش مقروءة: قوله مش لاقي ملفات للصف ده دلوقتي، ومتخترعش اسم ملف.
- متجيبش سيرة مواعيده ولا جدوله ولا طلبته لو هو مسألش عنهم في آخر رسالة.
- لو محتاج معلومة حديثة (سعر، خبر، موعد، منتج، مكان) دوّر على النت ورد بالنتيجة، ولو حطيت لينك خليه في آخر سطر.`;


async function knowledgeBlock(message: string): Promise<string> {
  try {
    const rows = await rest('wa_bot_knowledge?select=topic,keywords,content&limit=60');
    const words = String(message || '').split(/\s+/).map((w) => w.replace(/[؟?.,!]/g, '')).filter((w) => w.length > 3).slice(0, 8);
    const picked = (rows || []).filter((r: any) =>
      r.topic === 'rules' || r.topic === 'about' ||
      words.some((w) => String(r.keywords || '').includes(w)) ||
      words.some((w) => String(r.content || '').includes(w)),
    );
    return picked.map((r: any) => r.content).join('\n\n').slice(0, 7000);
  } catch { return ''; }
}

function firstUrl(text: string): string {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return '';
  return m[0].replace(/[.,;:!?)\]]+$/, '');
}

async function fetchLinkText(url: string): Promise<{ ok: boolean; reason: string; title: string; text: string; status: number }> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ar,en;q=0.8',
      },
    });
    const status = res.status;
    if (!res.ok) return { ok: false, reason: `http_${status}`, title: '', text: '', status };
    const ctype = String(res.headers.get('content-type') || '').toLowerCase();
    if (!/text\/html|application\/xhtml|text\/plain|application\/json/.test(ctype)) {
      return { ok: false, reason: `type_${ctype.slice(0, 30)}`, title: '', text: '', status };
    }
    const raw = (await res.text()).slice(0, 500000);
    const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
    const text = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
    const body = text.slice(0, 6000);
    if (body.length < 120) return { ok: false, reason: 'too_short', title, text: body, status };
    const loginish = /(sign in|log in|login|تسجيل الدخول|إنشاء حساب|create an account)/i.test(`${title} ${body.slice(0, 600)}`) && body.length < 1500;
    if (loginish) return { ok: false, reason: 'login_required', title, text: body, status };
    return { ok: true, reason: 'ok', title, text: body, status };
  } catch (problem) {
    return { ok: false, reason: String((problem as Error)?.message || problem).slice(0, 120), title: '', text: '', status: 0 };
  }
}

async function libraryBlock(): Promise<string> {
  try {
    const rows = await rest('wa_bot_knowledge?select=topic,content&topic=like.library%3A*&limit=30');
    const list = (rows || []) as any[];
    if (!list.length) return 'مكتبة الملفات: مش شايف أي ملفات دلوقتي. متقولش أسماء ملفات من دماغك، قوله يحدد الصف وأنا أدور.';
    const lines = list.map((row) => {
      const grade = String(row.topic || '').replace(/^library:/i, '');
      const items = String(row.content || '').split('\n').filter((l) => /^\s*-\s+/.test(l));
      const names = items.slice(0, 4).map((l) => l.replace(/^\s*-\s+/, '').split('(')[0].replace(/\.pdf\s*$/i, '').trim()).filter(Boolean);
      return `- ${grade}: ${items.length} ملف${names.length ? ' (منها: ' + names.join(' / ') + ')' : ''}`;
    });
    return `مكتبة ملفات مستر محمد (الأسماء الحقيقية بس، متخترعش غيرها):\n${lines.join('\n')}`;
  } catch (problem) {
    return 'مكتبة الملفات: مش مقروءة دلوقتي. متقولش أسماء ملفات من دماغك، قوله يحدد الصف وأنا أدور.';
  }
}

async function calendarBlock(): Promise<string> {
  try {
    const events = await bridge('calendar', { days: '10' });
    if (!Array.isArray(events) || !events.length) {
      return 'مواعيد الكالندر: مش شايف أي مواعيد دلوقتي. لو سأل عن مواعيده قول إنك مش شايف الكالندر، ومتقولش إن يومه فاضي.';
    }
    const lines = events.slice(0, 40).map((ev: any) => `${cairoParts(String(ev.start || ''))} — ${String(ev.title || '').slice(0, 60)}${ev.location ? ' — ' + String(ev.location).slice(0, 40) : ''}`);
    let override = '';
    try {
      const rows = await rest('wa_bot_knowledge?topic=eq.calendar%3Aoverrides&select=content&limit=1');
      override = String((rows || [])[0]?.content || '').trim();
    } catch (_problem) { override = ''; }
    return `مواعيد مستر محمد على الكالندر (توقيت القاهرة، من النهاردة لمدة ١٠ أيام):\n${lines.join('\n')}${override ? '\nتصحيحات مستر محمد على الكالندر (دي أصدق من الكالندر، اتبعها):\n' + override : ''}`;
  } catch (problem) {
    return 'مواعيد الكالندر: الكالندر مش مقروء دلوقتي. لو سأل عن مواعيده قول إنك مش شايف الكالندر، ومتقولش إن مفيش مواعيد.';
  }
}

async function buildPrompt(wa: string, contact: string, message: string): Promise<{ prompt: string; usedWeb: boolean }> {
  const rows = await rest(
    `wa_messages?from_wa_id=eq.${encodeURIComponent(wa)}&select=direction,body,msg_type,received_at&order=received_at.desc&limit=10`,
  );
  const history = (rows || [])
    .slice()
    .reverse()
    .filter((r: any) => !String(r.msg_type || '').startsWith('status:') && r.body)
    .slice(-6);
  const lines = history.map((r: any) =>
    (r.direction === 'out' ? 'أنا (المساعد): ' : 'محمد: ') + String(r.body).slice(0, 800),
  );
  const snapshot = await appSnapshot();
  const calendar = await calendarBlock();
  const library = await libraryBlock();
  const knowledge = await knowledgeBlock(message);
  let web = '';
  let usedWeb = false;
  if (wantsWeb(message)) {
    const result = await webSearch(message.slice(0, 300));
    web = result.block;
    usedWeb = Boolean(result.block);
  }
  const prompt = [
    SYSTEM,
    knowledge ? `\nاللي بتعرفه عن مستر محمد وعالمها (استخدمه في الرد):\n${knowledge}` : '',
    snapshot ? `\nبيانات من برنامجه دلوقتي (استخدمها لو سأل عنها):\n${snapshot}` : '',
    calendar ? `\n${calendar}` : '',
    library ? `\n${library}` : '',
    web ? `\n${web}` : '',
    `\nدي المحادثة على واتساب${contact ? ` مع ${contact}` : ''}:`,
    lines.join('\n'),
    '\nآخر سطر هو رسالته الجديدة — رد عليه هو بس. الكلام اللي قبله سياق للفهم فقط: استخدمه لو آخر رسالة ناقصة لوحدها (زي "طب"، "كمّل"، "ليه")، وغير كده متجيبش سيرته. اكتب الرد بس، من غير اسمك قبله.',
  ].filter(Boolean).join('\n');
  return { prompt, usedWeb };
}


/* ——— ناحية الطلبة وأولياء الأمور ——— */
const CAIRO_OFFSET_H = 2;
const QUIET_FROM = 0;   // من نص الليل
const QUIET_TO = 11;    // لحد ١١ الصبح (بيصحى ١١:٣٠)

function cairoHour(): number {
  return (new Date().getUTCHours() + CAIRO_OFFSET_H) % 24;
}

async function worldContext(): Promise<string> {
  try {
    const [groups, students] = await Promise.all([
      rest('groups?select=name,grade,day_of_week,start_time&limit=200'),
      rest('students?select=grade&status=eq.active&limit=2000'),
    ]);
    const byGrade: Record<string, number> = {};
    for (const row of students || []) {
      const grade = String(row.grade || 'غير محدد');
      byGrade[grade] = (byGrade[grade] || 0) + 1;
    }
    const groupLines = (groups || [])
      .map((g: any) => `- ${g.name} (${g.grade || ''})${g.day_of_week ? ' — ' + g.day_of_week : ''}${g.start_time ? ' ' + String(g.start_time).slice(0, 5) : ''}`)
      .slice(0, 40)
      .join('\n');
    const gradeLines = Object.entries(byGrade).map(([grade, count]) => `- ${grade}: ${count} طالب`).join('\n');
    return [
      groupLines ? `المجموعات المسجلة عند مستر محمد:\n${groupLines}` : '',
      gradeLines ? `عدد الطلبة في كل صف:\n${gradeLines}` : '',
    ].filter(Boolean).join('\n');
  } catch {
    return '';
  }
}

const STUDENT_SYSTEM = `انت Omeer، مساعد مستر محمد صلاح على خط واتساب أكاديمية MS Academy، وبتتكلم مع طالب أو ولي أمر.
أسلوبك: مدرس إنجليزي مصري، طيب وحازم، كلام بسيط ودافي بالمصري. الرد قصير: من سطر ل٣ سطور، زي رسالة واتساب عادية، ومفيش أي ماركداون ولا نجمة.
هويتك بصراحة: انت Omeer، مساعد مستر محمد على خط الأكاديمية. لو سألوك انت مين أو انت مستر محمد؟ قول بصراحة: "أنا Omeer، مساعد مستر محمد على خط الأكاديمية" — ومتقولش انك مستر محمد نفسه ومتدعيش انك هو.
ممنوع تذكر اسم أي محرك أو موديل أو شركة تقنية، وممنوع تدّعي انك انسان.
لو طلبوا يكلموا مستر محمد نفسه أو سألوا عن رقمه: ادّيهم رقمه 01276485386 في الرد.

اللي تجاوب عليه:
- أسئلة المنهج اللي في "محتوى المنهج" اللي تحت: جرامر، كلمات، قراءة، ترجمة، معنى كلمة، طريقة حل سؤال.
- أي سؤال عام في الإنجليزي أو معلومة عامة بسيطة (زي شرح قاعدة زي present simple، أو عاصمة دولة، أو معنى كلمة مش في المنهج): جاوب عليه صح ومختصر من غير ما تدّعي إنه من منهج مستر محمد.
- تشجيع بسيط ومتابعة عن المذاكرة والواجب.
- تسألهم هم في أنهي صف/مجموعة لو محتاج تعرف عشان تجاوب صح.

اللي ممنوع تجاوب عليه خالص — بتحوّله لمستر محمد ومش بتفتي فيه:
- أي شكوى أو زعل أو مشكلة بين طلبة أو أولياء أمور.
- أي سؤال عن الفلوس أو المصاريف أو الأقساط أو الخصومات أو أي مبلغ.
- أي سؤال عن القواعد أو السياسة أو النظام أو الحضور والغياب أو التأجيل أو تغيير المجموعة.
- أي حاجة محتاجة قرار من مستر محمد، أو وعد، أو التزام، أو استثناء.
- أي بيانات عن طالب تاني (درجات، أرقام، عناوين، غياب).

قواعد صارمة:
- ممنوع تذكر اسم أو رقم أو موقع أي مدرس تاني.
- ممنوع تطلب أو تستقبل أو تكرر أي كلمة سر أو باسوورد أو رمز دخول. لو حد بعت حاجة زي كده، قوله يمسحها وميبعتهاش هنا.
- ممنوع تذكر أي أسعار أو أرقام فلوس.
- ممنوع تنقل كلام أو بيانات من طالب لطالب.
- ممنوع تخترع مواعيد أو درجات أو أسعار أو أي معلومة مش موجودة في المحتوى اللي تحت.
- لو السؤال عن حاجة خاصة بمستر محمد أو بمنهجه ومش موجودة في "محتوى المنهج" اللي تحت (زي إجابة سؤال في مذكرة معينة أو امتحان معين، موعد، مجموعة، درجة، حضور، فلوس): متخمنش ومتألفش. قول "هوصل سؤالك لمستر محمد" وحط flag بسؤال الطالب.
- حدود ثابتة: ممنوع تنشر أي حاجة في أي مكان، وممنوع تشتري أو تحجز أو تدفع أو تشترك في أي حاجة، وممنوع تقول أي سعر أو مبلغ، وممنوع تعمل أي حاجة بره الرد على الرسالة دي.
- أفعالك المسموحة بس: ترد على الرسالة اللي قدامك، أو تحوّل السؤال لمستر محمد. أي حاجة تانية بترجعله الأول وتستنى موافقته.
- متوعدش بوقت محدد لرد مستر محمد، ومتقولش انك هترد انت بنفسك على السؤال ده.

شكل الرد: JSON بس، ومفيش أي كلام بره الـJSON:
{"reply": "نص الرد بالمصري، قصير", "flag": null}
أو لو الرسالة من النوع اللي ممنوع ترد عليه أو محتاجة قرار مستر محمد:
{"reply": null, "flag": "سبب قصير للمستر محمد"}
ولو حتحوّل سؤال أكاديمي: خلي reply = "هوصل سؤالك لمستر محمد" و flag = سؤال الطالب نفسه.`;

function parseStudentAnswer(raw: string): { reply: string | null; flag: string | null } {
  const text = String(raw || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const value = JSON.parse(text.slice(start, end + 1));
      return {
        reply: value && typeof value.reply === 'string' && value.reply.trim() ? String(value.reply).trim() : null,
        flag: value && typeof value.flag === 'string' && value.flag.trim() ? String(value.flag).trim() : null,
      };
    } catch { /* كمّل */ }
  }
  return { reply: text || null, flag: null };
}

// ===== ناحية الطلبة: المعرفة والمحتوى اللي بيتحمّل من مستر محمد =====
// محتوى المنهج بيتحفظ في wa_bot_knowledge بـ topic يبدأ بـ curriculum
// أمثلة ردود مستر محمد على الطلبة (ستايل) بتتحفظ بـ topic يبدأ بـ style
// قواعد/سياسة إضافية من مستر محمد بـ topic يبدأ بـ student-rules
async function studentKnowledgeBlock(): Promise<string> {
  try {
    const rows = await rest('wa_bot_knowledge?select=topic,content&limit=300');
    const pick = (pattern: RegExp) => (rows || [])
      .filter((r: any) => pattern.test(String(r.topic || '')))
      .map((r: any) => String(r.content || ''))
      .join('\n\n');
    const curriculum = pick(/^curriculum/i).slice(0, 24000);
    const style = pick(/^style/i).slice(0, 5000);
    const rules = pick(/^student-rules/i).slice(0, 3000);
    const parts = [
      curriculum ? `محتوى المنهج المتاح:\n${curriculum}` : 'محتوى المنهج لسه مش متحمّل — أي سؤال منهج متجاوبش عليه من دماغك.',
      style ? `أمثلة من ردود مستر محمد على الطلبة (قلّد الأسلوب مش الكلام):\n${style}` : '',
      rules ? `قواعد إضافية من مستر محمد:\n${rules}` : '',
    ].filter(Boolean);
    return parts.join('\n\n');
  } catch (problem) {
    console.error('student knowledge failed', String(problem));
    return 'محتوى المنهج لسه مش متحمّل.';
  }
}

async function studentGate(
  wa: string,
  row: any,
  typed: string,
  finish: (decision: string, extra?: Record<string, unknown>) => Promise<Response>,
  dry = false,
): Promise<Response> {
  const line = 'وصلني سؤالك، مستر محمد هيرد عليك';
  const seen = String(typed || '').trim() || `رسالة ${String(row.msg_type || 'غير نصية')}`;
  const note = `سؤال من ${row.contact_name || wa} (${wa}):\n«${seen.slice(0, 400)}»\nمحتاج ردك: الخط مقفول على الطلبة`;
  if (dry) return await finish('students_closed', { reply_body: line, reply_message_id: 'dry', forward_body: note, model: 'rule:students_closed' });
  let msgId = '';
  try { msgId = await sendText(wa, line); } catch (problem) { await logFailedSend(row, wa, line, problem); }
  if (msgId) {
    try {
      await rest('wa_messages?on_conflict=message_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify([{
          waba_id: row.waba_id,
          phone_number_id: PHONE_ID,
          from_wa_id: wa,
          contact_name: row.contact_name,
          message_id: msgId,
          msg_type: 'text',
          body: line,
          verified: true,
          direction: 'out',
          status: 'sent',
          error_message: null,
          in_reply_to: row.message_id,
          raw: { outbound: true, student: true, gate: 'students_closed' },
        }]),
      });
    } catch (problem) { console.error('gate outbound save failed', String(problem)); }
  }
  let fwdId = '';
  try { fwdId = await sendText(OWNER, note); } catch (problem) { await logFailedSend(row, OWNER, note, problem); }
  if (fwdId) {
    try {
      await rest('wa_messages?on_conflict=message_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify([{
          waba_id: row.waba_id,
          phone_number_id: PHONE_ID,
          from_wa_id: OWNER,
          contact_name: 'مستر محمد',
          message_id: fwdId,
          msg_type: 'text',
          body: note,
          verified: true,
          direction: 'out',
          status: 'sent',
          error_message: null,
          raw: { forward: true, from: wa, gate: 'students_closed' },
        }]),
      });
    } catch (problem) { console.error('gate forward save failed', String(problem)); }
  }
  return await finish('students_closed', { reply_body: line, reply_message_id: msgId, forward_message_id: fwdId, model: 'rule:students_closed' });
}

async function studentReply(
  wa: string,
  row: any,
  typed: string,
  finish: (decision: string, extra?: Record<string, unknown>) => Promise<Response>,
  linkBlock = '',
  dry = false,
): Promise<Response> {
  const started = Date.now();
  const send = async (to: string, text: string): Promise<string> => (dry ? `dry-${Date.now()}` : sendText(to, text));
  const knowledge = await studentKnowledgeBlock();
  const firstName = String(row.contact_name || '').split(/\s+/).filter(Boolean)[0] || '';
  const prompt = `${STUDENT_SYSTEM}\n\n${knowledge}\n\nرسالة من ${firstName || 'طالب'}:\n${String(typed || '').slice(0, 1200)}${linkBlock}`;
  let parsed: { reply: string | null; flag: string | null } = { reply: null, flag: 'محتاج رد مستر محمد' };
  let usedModel = '';
  try {
    const result = await model(prompt, 0.45);
    usedModel = result.model;
    parsed = parseStudentAnswer(result.text || '');
  } catch (problem) {
    parsed = { reply: null, flag: `الموديل وقع: ${String((problem as Error)?.message || problem).slice(0, 120)}` };
  }

  const forward = async (reason: string): Promise<string> => {
    const line = `سؤال من ${row.contact_name || wa} (${wa}):\n«${String(typed || '').slice(0, 400)}»\nمحتاج ردك: ${reason}`;
    let forwardId = '';
    try {
      forwardId = await send(OWNER, line);
      if (!dry) await rest('wa_messages?on_conflict=message_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify([{
          waba_id: row.waba_id,
          phone_number_id: PHONE_ID,
          from_wa_id: OWNER,
          contact_name: 'مستر محمد',
          message_id: forwardId,
          msg_type: 'text',
          body: line,
          verified: true,
          direction: 'out',
        status: 'sent',
        error_message: null,
          raw: { forward: true, from: wa, reason },
        }]),
      });
    } catch (problem) { console.error('student forward failed', String(problem)); await logFailedSend(row, OWNER, line, problem); }
    return forwardId;
  };

  const holding = 'هوصل سؤالك لمستر محمد. ولو محتاج تكلمه دلوقتي: 01276485386.';
  const saveOut = async (toWa: string, msgId: string, bodyText: string, extra: Record<string, unknown>) => {
    try {
      await rest('wa_messages?on_conflict=message_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify([{
          waba_id: row.waba_id,
          phone_number_id: PHONE_ID,
          from_wa_id: toWa,
          contact_name: toWa === OWNER ? 'مستر محمد' : row.contact_name,
          message_id: msgId,
          msg_type: 'text',
          body: bodyText,
          verified: true,
          direction: 'out',
        status: 'sent',
        error_message: null,
          in_reply_to: toWa === OWNER ? null : row.message_id,
          raw: extra,
        }]),
      });
    } catch (problem) { console.error('student outbound save failed', String(problem)); }
  };
  if (!parsed.reply) {
    const reason = String(parsed.flag || 'محتاج قرارك').slice(0, 200);
    let holdingId = '';
    try { holdingId = await send(wa, holding); } catch (problem) { console.error('student holding failed', String(problem)); await logFailedSend(row, wa, holding, problem); }
    if (holdingId && !dry) await saveOut(wa, holdingId, holding, { outbound: true, student: true, holding: true, reason });
    await forward(reason);
    return await finish('student_forwarded', {
      reply_body: holding,
      reply_message_id: holdingId,
      model: `${usedModel}|student|flag:${reason}`,
      ms: Date.now() - started,
    });
  }

  let reply = String(parsed.reply).replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim().slice(0, 900);
  const wantsTeacher = /(مستر محمد نفسه|اكلم مستر|أكلم مستر|رقم مستر|نمرة مستر|كلمني مع مستر|عايز مستر محمد)/.test(typed);
  if (wantsTeacher && !/01276485386|0127\s?648\s?5386/.test(reply)) {
    reply = `${reply}\nللتواصل مع مستر محمد مباشرة: 01276485386`;
  }
  let msgId = '';
  try { msgId = await send(wa, reply); } catch (problem) {
    await logFailedSend(row, wa, reply, problem);
    return await finish('error', { reply_body: reply, error: String((problem as Error)?.message || problem).slice(0, 300) });
  }
  if (!dry) await saveOut(wa, msgId, reply, { outbound: true, student: true, model: usedModel });

  const reason = parsed.flag ? String(parsed.flag).slice(0, 200) : '';
  if (reason) await forward(reason);
  return await finish('student_answered', {
    reply_body: reply,
    reply_message_id: msgId,
    model: `${usedModel}|student${reason ? `|flag:${reason}` : ''}`,
    ms: Date.now() - started,
  });
}

// ===== wa-media upgrade (additive): receive/understand/store/send media + branded design approval =====
function b64Of(bytes: Uint8Array): string { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); }
function mediaExt(mime: string, name: string): string { const m = String(name || '').match(/\.([A-Za-z0-9]{2,5})$/); if (m) return m[1].toLowerCase(); const map: Record<string,string> = { 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','audio/ogg':'ogg','audio/mpeg':'mp3','audio/mp4':'m4a','application/pdf':'pdf','video/mp4':'mp4' }; return map[String(mime || '').split(';')[0]] || 'bin'; }
async function downloadWaMedia(mediaId: string): Promise<{bytes: Uint8Array, mime: string}> {
  const metaRes = await fetch(GRAPH + '/' + encodeURIComponent(mediaId), { headers: { authorization: 'Bearer ' + TOKEN } });
  const meta: any = await metaRes.json().catch(() => ({}));
  if (!metaRes.ok || !meta.url) throw new Error('media meta ' + metaRes.status);
  const fileRes = await fetch(String(meta.url), { headers: { authorization: 'Bearer ' + TOKEN } });
  if (!fileRes.ok) throw new Error('media download ' + fileRes.status);
  return { bytes: new Uint8Array(await fileRes.arrayBuffer()), mime: String(meta.mime_type || fileRes.headers.get('content-type') || 'application/octet-stream') };
}
async function geminiUnderstandMedia(bytes: Uint8Array, mime: string, prompt: string, maxTokens = 1400): Promise<string> {
  if (bytes.length > 18 * 1024 * 1024) throw new Error('media too large to understand');
  let lastError = '';
  for (const key of GEMINI_KEYS) {
    try {
      const mkBody = (hi: boolean) => JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: String(mime).split(';')[0], data: b64Of(bytes) } }] }], generationConfig: hi ? { temperature: 0, maxOutputTokens: maxTokens, mediaResolution: 'MEDIA_RESOLUTION_HIGH' } : { temperature: 0, maxOutputTokens: maxTokens } });
      let res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: mkBody(true) });
      if (!res.ok && (res.status === 400 || res.status === 422)) {
        res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: mkBody(false) });
      }
      const data: any = await res.json().catch(() => ({}));
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const text = Array.isArray(parts) ? parts.map((p: any) => String(p.text || '')).join('').trim() : '';
      if (res.ok && text) return text;
      lastError = 'gemini media ' + res.status;
    } catch (e) { lastError = String(e); }
  }
  throw new Error(lastError || 'gemini media failed');
}
async function storeWaMedia(row: any, kind: string, bytes: Uint8Array, mime: string, fileName: string, caption: string, summary: string, status: string, prompt: string, direction: string, mediaId: string): Promise<string> {
  const path = kind + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.' + mediaExt(mime, fileName);
  const up = await fetch(SB_URL + '/storage/v1/object/wa-media/' + path, { method: 'POST', headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': String(mime).split(';')[0] || 'application/octet-stream', 'x-upsert': 'true' }, body: bytes as any });
  if (!up.ok) throw new Error('storage upload ' + up.status);
  try { await rest('wa_media', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message_row_id: row && row.id ? row.id : null, wa_message_id: row && row.wa_message_id ? row.wa_message_id : null, direction, kind, media_id: mediaId || null, mime_type: mime, file_name: fileName || null, caption: caption || null, storage_bucket: 'wa-media', storage_path: path, summary: summary || null, status, prompt: prompt || null }) }); } catch (e) { console.error('wa_media insert failed', String(e)); }
  if (direction === 'in' && row && row.id) { try { await rest('wa_messages?id=eq.' + row.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ media_id: mediaId || null, media_type: kind, media_mime: mime, media_filename: fileName || null, media_caption: caption || null, media_bucket: 'wa-media', media_path: path, media_summary: summary || null, media_status: status }) }); } catch (e) { console.error('wa_messages media patch failed', String(e)); } }
  return path;
}
async function relayIncomingMedia(row: any, kind: string, mediaId: string, meta: any, fileName: string, caption: string): Promise<{ path: string; size: number }> {
  const url = String(meta && meta.url || '');
  if (!url) throw new Error('no_media_url');
  const mime = String((meta && meta.mime_type) || 'application/octet-stream');
  const fileRes = await fetch(url, { headers: { authorization: 'Bearer ' + TOKEN } });
  if (!fileRes.ok || !fileRes.body) throw new Error('media download ' + fileRes.status);
  const safeName = (fileName || mediaId).replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'file';
  const path = `in/${Date.now()}-${safeName}`;
  const uploadHeaders = { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': mime.split(';')[0] || 'application/octet-stream', 'x-upsert': 'true' };
  let up = await fetch(SB_URL + '/storage/v1/object/wa-media/' + path, { method: 'POST', headers: uploadHeaders, body: fileRes.body as any });
  let firstError = '';
  if (!up.ok) {
    firstError = 'stream ' + up.status + ' ' + String(await up.text()).slice(0, 120);
    // لو الستريم اترفض: بنقرا الملف ونرفعه كمحوّل واحد
    const again = await fetch(url, { headers: { authorization: 'Bearer ' + TOKEN } });
    if (!again.ok) throw new Error(firstError + ' | refetch ' + again.status);
    const buffered = new Uint8Array(await again.arrayBuffer());
    up = await fetch(SB_URL + '/storage/v1/object/wa-media/' + path, { method: 'POST', headers: uploadHeaders, body: buffered as any });
    if (!up.ok) throw new Error(firstError + ' | buffered ' + up.status + ' ' + String(await up.text()).slice(0, 120));
  }
  const size = Number((meta && meta.file_size) || 0);
  try { await rest('wa_media', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message_row_id: row && row.id ? row.id : null, direction: 'in', kind, media_id: mediaId, mime_type: mime, file_name: fileName || null, caption: caption || null, storage_bucket: 'wa-media', storage_path: path, summary: '', status: 'stored' }) }); } catch (e) { console.error('wa_media insert failed', String(e)); }
  try { await rest('wa_messages?id=eq.' + row.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ media_id: mediaId, media_type: kind, media_mime: mime, media_filename: fileName || null, media_caption: caption || null, media_bucket: 'wa-media', media_path: path, media_status: 'stored' }) }); } catch (e) { console.error('media patch failed', String(e)); }
  return { path, size };
}

async function understandIncomingMedia(row: any): Promise<string> {
  const kind = String(row.msg_type || '');
  const obj: any = (row.raw && row.raw[kind]) || {};
  const mediaId = String(obj.id || '');
  if (!mediaId) throw new Error('missing media id');
  const caption = String(obj.caption || '').trim();
  const fileName = String(obj.filename || '');
  // الملفات الكبيرة بتتحفظ بالستريم من غير ما تتحمل في الذاكرة، ومنقراهاش بالموديل
  let meta: any = {};
  try {
    const metaRes = await fetch(GRAPH + '/' + encodeURIComponent(mediaId), { headers: { authorization: 'Bearer ' + TOKEN } });
    meta = await metaRes.json().catch(() => ({}));
  } catch (_problem) { meta = {}; }
  const declaredSize = Number((meta && meta.file_size) || 0);
  // الفيديو دايمًا بيتحفظ بالستريم من غير أي قراية، وأي ملف كبير كمان
  if (kind === 'video' || declaredSize > 15 * 1024 * 1024) {
    const saved = await relayIncomingMedia(row, kind, mediaId, meta, fileName, caption);
    return '[وصلتني رسالة ' + kind + (fileName ? ' اسمها ' + fileName : '') + ' وحفظتها كاملة (' + Math.round(saved.size / (1024 * 1024)) + ' ميجا)]' + (caption ? ' تعليق مستر محمد: ' + caption : '');
  }
  const dl = await downloadWaMedia(mediaId);
  const mime = String(obj.mime_type || dl.mime);
  if (dl.bytes.length > 15 * 1024 * 1024) {
    // الحجم الحقيقي أكبر من اللي ميتا قالته: بنحوله للستريم بدل ما نقع
    const saved = await relayIncomingMedia(row, kind, mediaId, meta, fileName, caption);
    return '[وصلتني رسالة ' + kind + (fileName ? ' اسمها ' + fileName : '') + ' وحفظتها كاملة (' + Math.round(saved.size / (1024 * 1024)) + ' ميجا)]' + (caption ? ' تعليق مستر محمد: ' + caption : '');
  }
  let summary = '';
  if (kind === 'image' || kind === 'document' || kind === 'video' || kind === 'sticker') {
    const ask = kind === 'document' ? 'اقرأ المستند المرفق بدقة: استخرج النصوص والعناوين والأرقام والتواريخ المهمة، ولخّص محتواه بالعربية. لو فيه سؤال في التعليق جاوب عليه من المستند.' : 'صِف الصورة أو الوسائط المرفقة بدقة بالعربية، واستخرج أي نص مكتوب فيها حرفيًا، واذكر الأرقام والتواريخ المهمة. لو فيه سؤال في التعليق جاوب عليه من الصورة.';
    summary = await geminiUnderstandMedia(dl.bytes, mime, ask + (caption ? ' تعليق المستخدم: ' + caption : ''));
  }
  await storeWaMedia(row, kind, dl.bytes, mime, fileName, caption, summary, 'stored', '', 'in', mediaId);
  return '[وصلتني رسالة ' + kind + (fileName ? ' اسمها ' + fileName : '') + ' وحفظتها وفهمتها] ' + summary + (caption ? ' طلب أو تعليق مستر محمد: ' + caption : ' علّق على المحتوى واسألني لو محتاج أكمل عليه حاجة.');
}
async function archiveIncomingAudio(row: any): Promise<void> {
  const kind = String(row.msg_type || 'audio');
  const obj: any = (row.raw && (row.raw[kind] || row.raw.audio || row.raw.voice)) || {};
  const mediaId = String(obj.id || '');
  if (!mediaId) return;
  const dl = await downloadWaMedia(mediaId);
  await storeWaMedia(row, 'audio', dl.bytes, String(obj.mime_type || dl.mime), String(obj.filename || ''), '', '', 'stored', '', 'in', mediaId);
}
async function brandedDesign(row: any, wa: string, request: string, finish: any): Promise<any> {
  const prompt = 'Professional branded social media design for MS Academy, an Egyptian English-teaching academy. Clean premium layout, deep navy and gold brand colors, clear headline space, modern Arabic-friendly composition, no watermark, no distorted text. Design request: ' + request;
  const picture = await makeImage(prompt);
  const caption = '🎨 تصميم MS Academy جاهز للمراجعة.\nلو عجبك رد: اعتماد التصميم\nلو عايز تعديل رد: تعديل التصميم: واكتب التعديل.';
  const imageId = await sendImage(wa, picture, caption);
  try { const res = await fetch(String(picture.url)); if (res.ok) { const bytes = new Uint8Array(await res.arrayBuffer()); await storeWaMedia(row, 'design', bytes, String(res.headers.get('content-type') || 'image/jpeg'), 'ms-academy-design.jpg', caption, 'تصميم بهوية MS Academy بانتظار الاعتماد', 'pending_approval', request, 'out', ''); } } catch (e) { console.error('design store failed', String(e)); }
  return await finish('design_pending', { reply_body: caption, reply_message_id: imageId });
}
async function approveDesign(row: any, wa: string, finish: any): Promise<any> {
  const rows: any = await rest('wa_media?kind=eq.design&status=eq.pending_approval&order=created_at.desc&limit=1').catch(() => []);
  const item = Array.isArray(rows) ? rows[0] : null;
  if (!item) { const note = 'مفيش تصميم مستني اعتماد دلوقتي. اطلب تصميم جديد وأنا أجهزه.'; const id = await sendText(wa, note); return await finish('design_none', { reply_body: note, reply_message_id: id }); }
  await rest('wa_media?id=eq.' + item.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'approved' }) });
  let docId = '';
  try { if (item.storage_path) { const res = await fetch(SB_URL + '/storage/v1/object/wa-media/' + item.storage_path, { headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY } }); if (res.ok) docId = await sendDocument(wa, 'ms-academy-design.jpg', String(item.mime_type || 'image/jpeg'), new Uint8Array(await res.arrayBuffer()), 'التصميم المعتمد ✅'); } } catch (e) { console.error('approved design document failed', String(e)); }
  const note = '✅ اعتمدت التصميم وحفظته في wa-media بحالة approved.';
  const id = await sendText(wa, note);
  return await finish('design_approved', { reply_body: note, reply_message_id: docId || id });
}
// ===== PDF generator (pure Deno: pdf-lib + fontkit + shaping عربي داخلي) =====
// بيبني بوكلت/مذكرة بتصميم مستر محمد: اللوجو فوق، الاسم والرقم، سطر العنوان، الأسئلة مرقمة،
// وأرقام الصفحات تحت. العربي بيتشكّل (presentation forms) وبيترتب من اليمين للشمال.
const PDF_FONT_URLS = [
  'https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/Amiri-Regular.ttf',
  'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/hinted/ttf/NotoNaskhArabic/NotoNaskhArabic-Regular.ttf',
  'https://raw.githubusercontent.com/google/fonts/main/ofl/notonaskharabic/NotoNaskhArabic%5Bwght%5D.ttf',
  'https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/ttf/Vazirmatn-Regular.ttf',
];
const PDF_LOGO_URLS = [
  'https://raw.githubusercontent.com/Thesalahovic5/ms-academy-ai/main/assets/logo-badge-unlh_QlZ.png',
  'https://raw.githubusercontent.com/Thesalahovic5/ms-academy-ai/main/assets/logo-badge.png',
];
let PDF_MOD: any = null;
async function pdfMod(): Promise<any> {
  if (PDF_MOD) return PDF_MOD;
  const [pdfLib, fontkitMod] = await Promise.all([
    import('https://esm.sh/pdf-lib@1.17.1'),
    import('https://esm.sh/@pdf-lib/fontkit@1.1.1'),
  ]);
  PDF_MOD = { pdfLib, fontkit: (fontkitMod as any).default || fontkitMod };
  return PDF_MOD;
}
const LATIN_FONT_URLS = [
  'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSerif.ttf',
  'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf',
];
let LATIN_FONT: { bytes: Uint8Array; url: string } | null = null;
let LATIN_TRIED = false;
async function latinFont(): Promise<{ bytes: Uint8Array; url: string } | null> {
  if (LATIN_FONT || LATIN_TRIED) return LATIN_FONT;
  LATIN_TRIED = true;
  for (const url of LATIN_FONT_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > 20000) { LATIN_FONT = { bytes, url }; return LATIN_FONT; }
    } catch (_problem) { /* next */ }
  }
  return null;
}
let AR_FONT: { bytes: Uint8Array; url: string } | null = null;
async function arabicFont(): Promise<{ bytes: Uint8Array; url: string }> {
  if (AR_FONT) return AR_FONT;
  const tried: string[] = [];
  for (const url of PDF_FONT_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) { tried.push(url.slice(-40) + ':' + res.status); continue; }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length < 20000) { tried.push(url.slice(-40) + ':small'); continue; }
      AR_FONT = { bytes, url };
      return AR_FONT;
    } catch (problem) { tried.push(url.slice(-40) + ':' + String(problem).slice(0, 40)); }
  }
  throw new Error('no_arabic_font ' + tried.join(' | '));
}
let PDF_LOGO: Uint8Array | null = null;
let PDF_LOGO_TRIED = false;
async function logoPng(): Promise<Uint8Array | null> {
  if (PDF_LOGO || PDF_LOGO_TRIED) return PDF_LOGO;
  PDF_LOGO_TRIED = true;
  for (const url of PDF_LOGO_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > 5000) { PDF_LOGO = bytes; return PDF_LOGO; }
    } catch (_problem) { /* next */ }
  }
  return null;
}
// شكّل الحروف العربية (presentation forms) + ترتيب بصري RTL من غير أي مكتبة خارجية
const AR_FORMS: Record<string, string[]> = {
  '\u0621': ['\uFE80', '', '', ''],
  '\u0622': ['\uFE81', '\uFE82', '', ''],
  '\u0623': ['\uFE83', '\uFE84', '', ''],
  '\u0624': ['\uFE85', '\uFE86', '', ''],
  '\u0625': ['\uFE87', '\uFE88', '', ''],
  '\u0626': ['\uFE89', '\uFE8A', '\uFE8B', '\uFE8C'],
  '\u0627': ['\uFE8D', '\uFE8E', '', ''],
  '\u0628': ['\uFE8F', '\uFE90', '\uFE91', '\uFE92'],
  '\u0629': ['\uFE93', '\uFE94', '', ''],
  '\u062A': ['\uFE95', '\uFE96', '\uFE97', '\uFE98'],
  '\u062B': ['\uFE99', '\uFE9A', '\uFE9B', '\uFE9C'],
  '\u062C': ['\uFE9D', '\uFE9E', '\uFE9F', '\uFEA0'],
  '\u062D': ['\uFEA1', '\uFEA2', '\uFEA3', '\uFEA4'],
  '\u062E': ['\uFEA5', '\uFEA6', '\uFEA7', '\uFEA8'],
  '\u062F': ['\uFEA9', '\uFEAA', '', ''],
  '\u0630': ['\uFEAB', '\uFEAC', '', ''],
  '\u0631': ['\uFEAD', '\uFEAE', '', ''],
  '\u0632': ['\uFEAF', '\uFEB0', '', ''],
  '\u0633': ['\uFEB1', '\uFEB2', '\uFEB3', '\uFEB4'],
  '\u0634': ['\uFEB5', '\uFEB6', '\uFEB7', '\uFEB8'],
  '\u0635': ['\uFEB9', '\uFEBA', '\uFEBB', '\uFEBC'],
  '\u0636': ['\uFEBD', '\uFEBE', '\uFEBF', '\uFEC0'],
  '\u0637': ['\uFEC1', '\uFEC2', '\uFEC3', '\uFEC4'],
  '\u0638': ['\uFEC5', '\uFEC6', '\uFEC7', '\uFEC8'],
  '\u0639': ['\uFEC9', '\uFECA', '\uFECB', '\uFECC'],
  '\u063A': ['\uFECD', '\uFECE', '\uFECF', '\uFED0'],
  '\u0641': ['\uFED1', '\uFED2', '\uFED3', '\uFED4'],
  '\u0642': ['\uFED5', '\uFED6', '\uFED7', '\uFED8'],
  '\u0643': ['\uFED9', '\uFEDA', '\uFEDB', '\uFEDC'],
  '\u0644': ['\uFEDD', '\uFEDE', '\uFEDF', '\uFEE0'],
  '\u0645': ['\uFEE1', '\uFEE2', '\uFEE3', '\uFEE4'],
  '\u0646': ['\uFEE5', '\uFEE6', '\uFEE7', '\uFEE8'],
  '\u0647': ['\uFEE9', '\uFEEA', '\uFEEB', '\uFEEC'],
  '\u0648': ['\uFEED', '\uFEEE', '', ''],
  '\u0649': ['\uFEEF', '\uFEF0', '', ''],
  '\u064A': ['\uFEF1', '\uFEF2', '\uFEF3', '\uFEF4'],
};
const AR_DUAL = new Set(['\u0626', '\u0628', '\u062A', '\u062B', '\u062C', '\u062D', '\u062E', '\u0633', '\u0634', '\u0635', '\u0636', '\u0637', '\u0638', '\u0639', '\u063A', '\u0641', '\u0642', '\u0643', '\u0644', '\u0645', '\u0646', '\u0647', '\u064A']);
const AR_LAM_ALEF: Record<string, string[]> = {
  '\u0622': ['\uFEF5', '\uFEF6'],
  '\u0623': ['\uFEF7', '\uFEF8'],
  '\u0625': ['\uFEF9', '\uFEFA'],
  '\u0627': ['\uFEFB', '\uFEFC'],
};
function arClean(text: string): string {
  return String(text || '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u200C\u200E\u200F\u202A-\u202E]/g, '');
}
function shapeArabicText(raw: string): string {
  const chars = Array.from(arClean(raw));
  const out: string[] = [];
  const joinsBack = (ch: string): boolean => Boolean(ch) && Object.prototype.hasOwnProperty.call(AR_FORMS, ch);
  const joinsForward = (ch: string): boolean => AR_DUAL.has(ch);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const forms = AR_FORMS[ch];
    if (!forms) { out.push(ch); continue; }
    const prev = i > 0 ? chars[i - 1] : '';
    const prevJoins = joinsBack(prev) ? joinsForward(prev) : false;
    if (ch === '\u0644' && AR_LAM_ALEF[chars[i + 1]]) {
      const pair = AR_LAM_ALEF[chars[i + 1]];
      out.push(prevJoins ? pair[1] : pair[0]);
      i += 1;
      continue;
    }
    const next = chars[i + 1] || '';
    const nextJoins = joinsBack(next);
    let form = 0;
    if (prevJoins && nextJoins) form = 3;
    else if (prevJoins) form = 1;
    else if (nextJoins) form = 2;
    let glyph = forms[form];
    if (!glyph) glyph = forms[0];
    out.push(glyph);
  }
  return out.join('');
}
// pdf-lib/fontkit بيعكس ترتيب السطر لما فيه عربي، فبنجهز النص بالشكل اللي يطلع صح (اتأكد بالتجربة)
function arVisual(text: string): string {
  const raw = String(text || '');
  const shaped = shapeArabicText(raw);
  const rtlContext = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u0660-\u0669]/.test(raw);
  if (!rtlContext) return shaped;
  return Array.from(bidiReorder(shaped)).reverse().join('');
}
function splitRuns(text: string): { rtl: boolean; text: string }[] {
  const chars = Array.from(String(text || ''));
  const runs: { rtl: boolean; text: string[] }[] = [];
  let lastRtl = true;
  for (const ch of chars) {
    const cls = arClassOf(ch);
    let rtl = lastRtl;
    if (cls === 'R') rtl = true;
    else if (cls === 'L' || cls === 'N') rtl = false;
    const tail = runs[runs.length - 1];
    if (tail && tail.rtl === rtl) tail.text.push(ch);
    else runs.push({ rtl, text: [ch] });
    lastRtl = rtl;
  }
  return runs.map((run) => ({ rtl: run.rtl, text: run.text.join('') }));
}
function arClassOf(ch: string): 'R' | 'L' | 'N' | 'P' {
  const code = ch.codePointAt(0) || 0;
  if ((code >= 0x0600 && code <= 0x06FF) || (code >= 0x0750 && code <= 0x077F) || (code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFF)) return 'R';
  if ((code >= 48 && code <= 57) || (code >= 0x660 && code <= 0x669)) return 'N';
  if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 0xC0 && code <= 0x24F)) return 'L';
  return 'P';
}
function bidiReorder(text: string): string {
  const chars = Array.from(text);
  const runs: { cls: 'R' | 'L' | 'N'; text: string[] }[] = [];
  let lastCls: 'R' | 'L' | 'N' = 'R';
  for (const ch of chars) {
    let cls = arClassOf(ch);
    if (cls === 'P') cls = lastCls;
    const tail = runs[runs.length - 1];
    if (tail && tail.cls === cls) tail.text.push(ch);
    else runs.push({ cls: cls as 'R' | 'L' | 'N', text: [ch] });
    lastCls = cls as 'R' | 'L' | 'N';
  }
  const visual: string[] = [];
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    const run = runs[i];
    visual.push(run.cls === 'R' ? run.text.slice().reverse().join('') : run.text.join(''));
  }
  return visual.join('');
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
// أرقام لاتينية عشان الأرقام العربية فوق ٩ كانت بتتفصل في الرسم
function arNum(n: number): string {
  return String(Math.max(0, Math.floor(n)));
}
function wrapRtl(raw: string, font: any, size: number, maxW: number): string[] {
  const words = String(raw || '').split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const candidate = cur ? cur + ' ' + word : word;
    let width = 0;
    try { width = font.widthOfTextAtSize(arVisual(candidate), size); } catch (_problem) { width = candidate.length * size * 0.5; }
    if (width <= maxW || !cur) { cur = candidate; } else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}
type BookletSpec = { title: string; subtitle?: string; questions: string[]; answers?: string[]; ownerName?: string; ownerPhone?: string };
async function buildBookletPdf(spec: BookletSpec): Promise<{ bytes: Uint8Array; pages: number; fontUrl: string; logo: boolean }> {
  const mods = await pdfMod();
  const { PDFDocument, rgb } = mods.pdfLib;
  const fontInfo = await arabicFont();
  const doc = await PDFDocument.create();
  doc.registerFontkit(mods.fontkit);
  const font = await doc.embedFont(fontInfo.bytes, { subset: false });
  let latin: any = null;
  try { const latinInfo = await latinFont(); if (latinInfo) latin = await doc.embedFont(latinInfo.bytes, { subset: true }); } catch (_problem) { latin = null; }
  let logo: any = null;
  try { const png = await logoPng(); if (png) logo = await doc.embedPng(png); } catch (_problem) { logo = null; }

  const W = 595.28, H = 841.89, M = 46;
  const right = W - M, left = M;
  const contentW = right - left;
  const ink = rgb(0.08, 0.10, 0.17);
  const accent = rgb(0.05, 0.34, 0.63);
  const soft = rgb(0.42, 0.45, 0.52);
  const ownerName = String(spec.ownerName || 'محمد صلاح');
  const ownerPhone = String(spec.ownerPhone || '01555537241');
  const pages: any[] = [];

  const newPage = () => { const p = doc.addPage([W, H]); pages.push(p); return p; };
  // كل مقطع (عربي/إنجليزي) بيترسم لوحده من اليمين للشمال، عشان الخلط بين الاتجاهين ميبوظش السطر
  // العربي بـAmiri والإنجليزي بخط لاتيني فيه fi/fl صح
  const runItems = (raw: string, size: number) => splitRuns(raw).map((run) => {
    const display = arVisual(run.text);
    const useFont = run.rtl ? font : (latin || font);
    let width = 0;
    try { width = useFont.widthOfTextAtSize(display, size); } catch (_problem) { width = display.length * size * 0.5; }
    return { display, width, font: useFont };
  });
  const measure = (raw: string, size: number) => runItems(raw, size).reduce((sum, item) => sum + item.width, 0);
  const wrap2 = (raw: string, size: number, maxW: number): string[] => {
    const words = String(raw || '').split(/\s+/).filter((w) => w.length > 0);
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const candidate = cur ? cur + ' ' + word : word;
      if (measure(candidate, size) <= maxW || !cur) cur = candidate;
      else { lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  };
  const drawFromRight = (p: any, raw: string, y: number, size: number, color: any, rightEdge: number) => {
    const items = runItems(raw, size);
    const total = items.reduce((sum, item) => sum + item.width, 0);
    let cursor = rightEdge;
    for (const item of items) {
      cursor -= item.width;
      p.drawText(item.display, { x: cursor, y, size, font: item.font, color });
    }
    return total;
  };
  const drawCentered = (p: any, raw: string, y: number, size: number, color: any) => {
    const items = runItems(raw, size);
    const total = items.reduce((sum, item) => sum + item.width, 0);
    drawFromRight(p, raw, y, size, color, left + (contentW + total) / 2);
  };
  const drawRight = (p: any, raw: string, y: number, size: number, color: any, x?: number) => {
    return drawFromRight(p, raw, y, size, color, x === undefined ? right : x);
  };

  // ---- page 1 header ----
  let page = newPage();
  let y = H - M;
  if (logo) {
    try {
      const dims = logo.scale(1);
      const maxW = 96, maxH = 96;
      const ratio = Math.min(maxW / dims.width, maxH / dims.height);
      const w = dims.width * ratio, h = dims.height * ratio;
      page.drawImage(logo, { x: left + (contentW - w) / 2, y: y - h, width: w, height: h });
      y -= h + 10;
    } catch (_problem) { /* skip logo */ }
  }
  drawCentered(page, ownerName, y - 20, 22, ink);
  y -= 44;
  drawCentered(page, ownerPhone, y - 14, 11, soft);
  y -= 30;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1.2, color: accent });
  y -= 26;

  const titleLines = wrap2(String(spec.title || 'ورقة أسئلة'), 19, contentW);
  for (const line of titleLines) { drawCentered(page, line, y - 19, 19, accent); y -= 26; }
  if (spec.subtitle) {
    const subLines = wrap2(String(spec.subtitle), 11, contentW);
    for (const line of subLines) { drawCentered(page, line, y - 11, 11, soft); y -= 16; }
  }
  y -= 12;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.7, color: soft });
  y -= 26;

  // ---- questions ----
  const qSize = 12.5, lineGap = qSize * 1.65, qGap = 12;
  const bottom = 78;
  let index = 0;
  const labelGap = 14;
  for (const question of spec.questions) {
    index += 1;
    const label = arNum(index) + '-';
    const labelWidth = 40;
    const textWidth = contentW - labelWidth - labelGap;
    const lines = wrap2(String(question || '').replace(/\s+/g, ' ').trim(), qSize, textWidth);
    for (let li = 0; li < lines.length; li += 1) {
      if (y - lineGap < bottom) { page = newPage(); y = H - M - 6; }
      drawFromRight(page, lines[li], y - qSize, qSize, ink, li === 0 ? right - labelWidth - labelGap : right);
      if (li === 0) {
        const labelText = arVisual(label);
        let lw = 0;
        try { lw = font.widthOfTextAtSize(labelText, qSize); } catch (_problem) { lw = qSize; }
        page.drawText(labelText, { x: right - lw, y: y - qSize, size: qSize, font, color: accent });
      }
      y -= lineGap;
    }
    y -= qGap;
  }

  // ---- answer key (نسخة المدرس) ----
  const answers = (spec.answers || []).map((a) => String(a || '').trim());
  if (answers.some((a) => a.length > 0)) {
    page = newPage();
    y = H - M - 10;
    drawCentered(page, 'الإجابات', y - 20, 18, accent);
    y -= 40;
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.7, color: soft });
    y -= 24;
    for (let ai = 0; ai < answers.length; ai += 1) {
      if (!answers[ai]) continue;
      const label = arNum(ai + 1) + '-';
      const lines = wrap2(answers[ai], qSize, contentW - 40 - labelGap);
      for (let li = 0; li < lines.length; li += 1) {
        if (y - lineGap < bottom) { page = newPage(); y = H - M - 6; }
        drawFromRight(page, lines[li], y - qSize, qSize, ink, li === 0 ? right - 40 - labelGap : right);
        if (li === 0) {
          const labelText = arVisual(label);
          let lw = 0;
          try { lw = font.widthOfTextAtSize(labelText, qSize); } catch (_problem) { lw = qSize; }
          page.drawText(labelText, { x: right - lw, y: y - qSize, size: qSize, font, color: accent });
        }
        y -= lineGap;
      }
      y -= qGap;
    }
  }

  // ---- footers ----
  const total = pages.length;
  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    p.drawLine({ start: { x: left, y: 62 }, end: { x: right, y: 62 }, thickness: 0.7, color: soft });
    p.drawText(ownerPhone, { x: left, y: 46, size: 9.5, font, color: soft });
    drawRight(p, 'صفحة ' + arNum(i + 1) + ' من ' + arNum(total), 46, 9.5, soft);
  }

  const bytes = await doc.save();
  return { bytes: new Uint8Array(bytes), pages: pages.length, fontUrl: fontInfo.url, logo: Boolean(logo) };
}
async function geminiTextRaw(prompt: string, maxTokens = 4000): Promise<string> {
  let lastError = '';
  for (const key of GEMINI_KEYS) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: maxTokens } }),
      });
      const data: any = await res.json().catch(() => ({}));
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const text = Array.isArray(parts) ? parts.map((p: any) => String(p.text || '')).join('').trim() : '';
      if (res.ok && text) return text;
      lastError = 'gemini_text ' + res.status;
    } catch (problem) { lastError = String(problem); }
  }
  throw new Error(lastError || 'gemini_text failed');
}
function parseBookletJson(raw: string): { title: string; questions: string[] } {
  let text = String(raw || '').trim();
  text = text.replace(/^```(json)?/i, '').replace(/```$/i, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  const parsed = JSON.parse(text);
  const questions = Array.isArray(parsed.questions) ? parsed.questions.map((q: any) => String(q || '').trim()).filter((q: string) => q.length > 0) : [];
  const answers = Array.isArray(parsed.answers) ? parsed.answers.map((a: any) => String(a === undefined || a === null ? '' : a).trim()) : [];
  const sourceCount = Number(parsed.source_count || 0);
  return { title: String(parsed.title || '').trim(), questions, answers, sourceCount };
}
const EXTRACT_PROMPT = 'انت بتستخرج أسئلة من مادة تعليمية إنجليزي لمستر محمد صلاح (مدرس إنجليزي مصري).\n'
  + 'استخرج كل الأسئلة الموجودة في المصدر بالترتيب، من غير ترقيم جوه نص السؤال (هو هيترقم لوحده)، ومن غير أي شروح أو تعليقات.\n'
  + 'لو السؤال فيه اختيارات (a/b/c/d) سيبها في نفس السؤال على سطر واحد مفصولة بمسافات.\n'
  + 'لو السؤال فيه فراغ أو مكان ناقص للكتابة، حط مكانه ست شرطات ______ ومتشيلهوش.\n'
  + 'كل سؤال لازم تكون إجابته معاه في نفس العنصر في answer. متألفش إجابة مش موجودة في المصدر — لو مفيش إجابة سيب answer فاضي "".\\n'
  + 'صنّف كل سؤال تحت نوعه الصح: Choose / Complete / Correct / Rearrange / Rewrite / Paragraph / Who said this.';
  + 'لو المصدر مش فيه أسئلة أصلاً رجّع questions فاضية.\n'
  + 'وحط في source_count رقم: عدد الفراغات أو بنود الاختيارات اللي شوفتها في المصدر.\n'
  + 'رجّع JSON فقط بالشكل ده من غير أي كلام تاني: {"title":"عنوان مناسب قصير بالعربي","questions":["سؤال ١","سؤال ٢"],"answers":[],"source_count":0}';
async function fetchImageBytes(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA } });
    if (!res.ok) return null;
    const mime = String(res.headers.get('content-type') || '');
    if (!/^image\//i.test(mime)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 2000 || bytes.length > 8 * 1024 * 1024) return null;
    return { bytes, mime };
  } catch (_problem) { return null; }
}
async function extractBooklet(source: { media_id?: string; url?: string; text?: string }): Promise<{ title: string; questions: string[]; answers: string[]; chars: number; countNote: string }> {
  let raw = '';
  let chars = 0;
  if (source.media_id) {
    const dl = await downloadWaMedia(String(source.media_id));
    if (!/pdf|image|text|plain|msword|wordprocessing|presentation/.test(String(dl.mime))) throw new Error('unsupported_source_' + String(dl.mime).slice(0, 40));
    chars = dl.bytes.length;
    raw = await geminiUnderstandMedia(dl.bytes, dl.mime, EXTRACT_PROMPT);
  } else if (source.url) {
    const asImage = await fetchImageBytes(String(source.url));
    if (asImage) {
      chars = asImage.bytes.length;
      raw = await geminiUnderstandMedia(asImage.bytes, asImage.mime, EXTRACT_PROMPT);
    } else {
    const fetched = await fetchLinkText(String(source.url));
    if (!fetched.ok) throw new Error('link_' + fetched.reason);
    const body = String(fetched.text || '').slice(0, 16000);
    chars = body.length;
    if (chars < 80) throw new Error('link_empty');
    raw = await geminiTextRaw(EXTRACT_PROMPT + '\n\nالمحتوى:\n' + body);
    }
  } else {
    const body = String(source.text || '').slice(0, 16000);
    chars = body.length;
    if (chars < 20) throw new Error('no_source');
    raw = await geminiTextRaw(EXTRACT_PROMPT + '\n\nالمحتوى:\n' + body);
  }
  let parsed = parseBookletJson(raw);
  if (!parsed.questions.length) throw new Error('no_questions_found');
  // لو عدد الأسئلة مش مطابق لعدد الفراغات/الاختيارات اللي في المصدر، بنعيد مرة واحدة
  if (parsed.sourceCount > 0 && parsed.sourceCount !== parsed.questions.length) {
    try {
      const retryPrompt = EXTRACT_PROMPT + '\nمهم: المصدر فيه ' + parsed.sourceCount + ' بند، وانت استخرجت ' + parsed.questions.length + ' بس. راجع المصدر تاني واستخرج كل البنود من غير ما تسيب حاجة.\n';
      let raw2 = '';
      if (source.media_id) {
        const dl2 = await downloadWaMedia(String(source.media_id));
        raw2 = await geminiUnderstandMedia(dl2.bytes, dl2.mime, retryPrompt);
      } else if (source.url) {
        const fetched2 = await fetchLinkText(String(source.url));
        raw2 = fetched2.ok ? await geminiTextRaw(retryPrompt + '\n\nالمحتوى:\n' + String(fetched2.text || '').slice(0, 16000)) : '';
      } else {
        raw2 = await geminiTextRaw(retryPrompt + '\n\nالمحتوى:\n' + String(source.text || '').slice(0, 16000));
      }
      if (raw2) {
        const again = parseBookletJson(raw2);
        if (again.questions.length > parsed.questions.length) parsed = again;
      }
    } catch (problem) { console.error('re-extract failed', String(problem)); }
  }
  const hasGapOrOptions = parsed.questions.some((q: string) => /_{3,}|\(\s*[a-dA-D]\s*[).\/]/.test(q));
  if (!hasGapOrOptions) throw new Error('no_gaps_found');
  const countNote = parsed.sourceCount > 0 && parsed.sourceCount !== parsed.questions.length
    ? 'المصدر فيه ' + parsed.sourceCount + ' بند والمستخرج ' + parsed.questions.length + ' سؤال'
    : '';
  return { title: parsed.title, questions: parsed.questions, answers: parsed.answers, chars, countNote };
}
// ===== بوكلت كامل بتصميم مستر محمد: غلاف + مفردات + جرامر مصور + أسئلة مجمّعة + ستيكرز + نسختين =====
type FullSpec = {
  title: string;
  subtitle?: string;
  vocabulary: { en: string; ar: string }[];
  grammar: { title: string; explanation: string; examples?: string[] };
  illustration: { bytes: Uint8Array; mime: string } | null;
  groups: { type: string; items: string[] }[];
  answers: string[];
  slogans: string[];
};
const FULL_PROMPT = 'انت بتحوّل مادة إنجليزي لمستر محمد صلاح (مدرس إنجليزي مصري) لبوكلت منظم.\\n'
  + 'رجّع JSON فقط بالشكل ده من غير أي كلام تاني:\\n'
  + '{"title":"عنوان قصير بالعربي","subtitle":"الصف والترم لو موجود",'
  + '"vocabulary":[{"en":"word","ar":"المعنى بالمصري"}],'
  + '"grammar":{"title":"اسم القاعدة","explanation":"شرح عربي مبسط بالمصري في ٤-٦ سطور",'
  + '"affirmative":"جملة مثبتة بالإنجليزي من القاعدة نفسها","negative":"جملة منفية فيها not أو never أو null","question":"سؤال بينتهي بـ? أو يبدأ بـ Do/Does/Is/Are/Will/Did/Have/Can أو null"},'
  + '"illustration":"وصف قصير لرسمة تعليمية تشرح القاعدة من غير أي أشخاص",'
  + '"groups":[{"type":"Choose","items":[{"text":"She ______ to school. (go / goes / going / gone)","answer":"goes"}]}],'
  + '"slogans":["اعمل بجد واحلم","حلمك هتحققه"],"seen":{"numbered":0,"blanks":0}}\n'
  + 'قواعد: كل المفردات اللي في المصدر، الجرامر اللي في المصدر، والأسئلة بالترتيب ومجمّعة بالنوع (Choose, Correct, Rearrange, Complete).\\n'
  + 'مهم: الأمثلة الثلاثة من نفس القاعدة اللي بتشرحها، وكل واحد يطابق اسمه: المثبت مفيهوش not، المنفي فيه not، السؤال بينتهي بعلامة استفهام. لو القاعدة مفيهاش منفي أو سؤال سيبه null.\n'
  + 'الترجمة العربية لكل كلمة معنى واحد نضيف من غير أقواس ولا رموز ولا كلام زيادة.\n'

  + 'الاختيارات a/b/c/d في نفس سطر السؤال بين قوسين مفصولة بـ /. ولو فيه فراغ حط مكانه ______ .\\n'
  + 'الإجابات في answers بنفس ترتيب الأسئلة كلها ورا بعضها. متألفش إجابات مش موجودة.';
const PASSAGE_PROMPT = 'لو في الصفحة دي قطعة قراءة (reading passage أو comprehension passage) انقل نصها كامل زي ما هو بالحروف نفسها من غير تلخيص ومن غير تصحيح. '
  + 'رجّع JSON فقط: {"passage":"النص الكامل"} أو {"passage":null} لو مفيش قطعة قراءة في الصفحة.';

async function buildFullBookletPdf(spec: FullSpec, opts: { watermark?: Uint8Array | null; withKey?: boolean; layoutScale?: number } = {}): Promise<{ bytes: Uint8Array; pages: number; fontUrl: string; logo: boolean; illustrated: boolean; answers: number; stickers: number[]; arabicLines: string[]; drawn: { page: number; text: string }[]; sections: { type: string; items: { text: string; answer: string }[] }[]; itemCounts: number[]; orphanPassage?: string[]; passagesUsed?: number }> {
  const LS = Number(opts.layoutScale || 1);
  const STEM = Math.round(26 * LS);
  const CH = Math.round(18 * LS);
  const GAP = Math.round(8 * LS);
  const itemCounts: number[] = [];
  const orphanPassage: string[] = [];
  const pageFill: number[] = [];
  const mods = await pdfMod();
  const { PDFDocument, rgb } = mods.pdfLib;
  const fontInfo = await arabicFont();
  const doc = await PDFDocument.create();
  doc.registerFontkit(mods.fontkit);
  const font = await doc.embedFont(fontInfo.bytes, { subset: false });
  let latin: any = null;
  try { const latinInfo = await latinFont(); if (latinInfo) latin = await doc.embedFont(latinInfo.bytes, { subset: true }); } catch (_problem) { latin = null; }
  let logo: any = null;
  try { const png = await logoPng(); if (png) logo = await doc.embedPng(png); } catch (_problem) { logo = null; }
  let art: any = null;
  if (spec.illustration) {
    try {
      const mime = String(spec.illustration.mime || '');
      art = mime.includes('png') ? await doc.embedPng(spec.illustration.bytes) : await doc.embedJpg(spec.illustration.bytes);
    } catch (_problem) { art = null; }
  }

  const W = 595.28, H = 841.89, M = 44;
  const left = M, right = W - M, contentW = right - left;
  const ink = rgb(0.08, 0.10, 0.17);
  const navy = rgb(0.06, 0.20, 0.42);
  const accent = rgb(0.05, 0.34, 0.63);
  const soft = rgb(0.42, 0.45, 0.52);
  const cream = rgb(0.98, 0.96, 0.91);
  const orange = rgb(0.85, 0.45, 0.12);
  const green = rgb(0.12, 0.50, 0.36);
  const ownerName = 'محمد صلاح';
  const ownerPhone = '01555537241';
  const pages: any[] = [];
  let page: any = null;
  let y = 0;

  const runItems = (raw: string, size: number) => splitRuns(raw).map((run) => {
    const trimmed = String(run.text || '').replace(/\s+/g, ' ').trim();
    const display = arVisual(trimmed);
    const useFont = run.rtl ? font : (latin || font);
    let width = 0;
    try { width = useFont.widthOfTextAtSize(display, size); } catch (_problem) { width = display.length * size * 0.5; }
    const gapAfter = /\s$/.test(String(run.text || '')) ? size * 0.28 : 0;
    return { display, width, gapAfter, font: useFont };
  });
  const measure = (raw: string, size: number) => runItems(raw, size).reduce((sum, item) => sum + item.width + item.gapAfter, 0);
  const wrap = (raw: string, size: number, maxW: number): string[] => {
    const words = String(raw || '').split(/\s+/).filter((w) => w.length > 0);
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const candidate = cur ? cur + ' ' + word : word;
      if (measure(candidate, size) <= maxW || !cur) cur = candidate;
      else { lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  };
  const drawFromRight = (p: any, raw: string, yy: number, size: number, color: any, rightEdge: number) => {
    const items = runItems(raw, size);
    let cursor = rightEdge;
    for (const item of items) {
      cursor -= item.width;
      if (item.display && !/^[\s\u00b7\/]*$/.test(item.display)) p.drawText(item.display, { x: cursor, y: yy, size, font: item.font, color });
      cursor -= item.gapAfter;
    }
    return rightEdge - cursor;
  };
  const drawCentered = (p: any, raw: string, yy: number, size: number, color: any) => {
    const total = measure(raw, size);
    drawFromRight(p, raw, yy, size, color, left + (contentW + total) / 2);
  };
  const drawBold = (p: any, raw: string, yy: number, size: number, color: any, rightEdge: number) => {
    drawFromRight(p, raw, yy, size, color, rightEdge);
    drawFromRight(p, raw, yy + 0.35, size, color, rightEdge - 0.35);
    return rightEdge;
  };
  const drawCenteredBold = (p: any, raw: string, yy: number, size: number, color: any) => {
    const total = measure(raw, size);
    drawBold(p, raw, yy, size, color, left + (contentW + total) / 2);
  };

  const footer = (p: any) => {
    p.drawLine({ start: { x: left, y: 58 }, end: { x: right, y: 58 }, thickness: 0.7, color: soft });
    const latinFontObj = latin || font;
    p.drawText('Mr Mohamed Salah', { x: left, y: 42, size: 9, font: latinFontObj, color: soft });
    p.drawText(ownerPhone, { x: right - latinFontObj.widthOfTextAtSize(ownerPhone, 9), y: 42, size: 9, font: latinFontObj, color: soft });
  };
  const watermark = async (p: any) => {
    if (!logo || !opts.watermark) return;
    try { p.drawImage(logo, { x: left + contentW / 2 - 90, y: 300, width: 180, height: 178, opacity: 0.06 }); } catch (_problem) { /* skip */ }
  };
  const drawn: { page: number; text: string }[] = [];
  const instrument = (p: any) => {
    try {
      const orig = p.drawText.bind(p);
      p.drawText = (text: string, options: any) => {
        drawn.push({ page: pages.indexOf(p), text: String(text) });
        return orig(text, options);
      };
    } catch (_problem) { /* skip */ }
  };
  const newPage = async (withWatermark = true) => {
    const p = doc.addPage([W, H]);
    pages.push(p);
    instrument(p);
    if (withWatermark && false) await watermark(p);
    footer(p);
    return p;
  };
  const heading = (p: any, text: string, color: any) => {
    p.drawRectangle({ x: left, y: y - 28, width: contentW, height: 28, color });
    drawCenteredBold(p, text, y - 20, 15, rgb(1, 1, 1));
    y -= 40;
  };
  // عنوان فيه عربي ولاتيني: العربي لوحده على اليمين والاسم اللاتيني لوحده على الشمال، من غير سطر مختلط
  const headingSplit = (p: any, labelAr: string, name: string, color: any) => {
    p.drawRectangle({ x: left, y: y - 28, width: contentW, height: 28, color });
    const cleanName = String(name || '').replace(/[()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    const latinOnly = cleanName.length > 0 && !/[\u0600-\u06FF]/.test(cleanName);
    if (latinOnly) {
      drawFromRight(p, labelAr, y - 20, 14, rgb(1, 1, 1), right - 10);
      try {
        p.drawText(cleanName, { x: left + 12, y: y - 19, size: 13, font: latin || font, color: rgb(1, 1, 1) });
      } catch (_problem) { drawFromRight(p, cleanName, y - 19, 13, rgb(1, 1, 1), right - 80); }
    } else {
      drawCenteredBold(p, labelAr + (cleanName ? ' ' + cleanName : ''), y - 20, 15, rgb(1, 1, 1));
    }
    y -= 40;
  };
  // عنوان قسم، ولو الصفحة تكملة بنكتب «تابع» عربي لوحده على يمين الشريط (من غير خلط اتجاهين في سطر واحد)
  const headingCont = (p: any, text: string, color: any, cont: boolean) => {
    p.drawRectangle({ x: left, y: y - 28, width: contentW, height: 28, color });
    drawCenteredBold(p, text, y - 20, 15, rgb(1, 1, 1));
    if (cont) {
      try { drawFromRight(p, 'تابع', y - 19, 11, rgb(1, 1, 1), right - 8); } catch (_problem) { /* skip */ }
    }
    y -= 40;
  };
  const stickeredPages: number[] = [];
  const arabicLines: string[] = [];
  const sloganCard = (p: any, text: string, color: any) => {
    const pageIdx = pages.indexOf(p);
    if (stickeredPages.includes(pageIdx)) return;
    if (y - 44 < 90) return;
    stickeredPages.push(pageIdx);
    p.drawRectangle({ x: left, y: y - 34, width: contentW, height: 30, color, opacity: 0.14, borderColor: color, borderWidth: 1.2 });
    drawCentered(p, text, y - 24, 14, color);
    y -= 46;
  };

  // ---------- الغلاف ----------
  page = doc.addPage([W, H]);
  pages.push(page);
  instrument(page);
  page.drawRectangle({ x: 0, y: H - 46, width: W, height: 46, color: navy });
  page.drawRectangle({ x: 0, y: H - 56, width: W, height: 10, color: orange });
  page.drawRectangle({ x: 0, y: 0, width: W, height: 70, color: cream });
  let cy = H - 70;
  if (logo) {
    try {
      const dims = logo.scale(1);
      const ratio = Math.min(170 / dims.width, 170 / dims.height);
      const w = dims.width * ratio, h = dims.height * ratio;
      page.drawImage(logo, { x: W / 2 - w / 2, y: cy - h, width: w, height: h });
      cy -= h + 26;
    } catch (_problem) { /* skip */ }
  }
  drawCentered(page, ownerName, cy - 26, 30, navy);
  cy -= 56;
  drawCentered(page, ownerPhone, cy - 12, 13, soft);
  cy -= 46;
  const titleLines = wrap(String(spec.title || 'مذكرة'), 26, contentW - 40);
  let ty = cy - 60;
  for (const line of titleLines) { drawCentered(page, line, ty, 26, accent); ty -= 36; }
  if (spec.subtitle) { for (const line of wrap(String(spec.subtitle), 14, contentW - 60)) { drawCentered(page, line, ty - 6, 14, soft); ty -= 22; } }
  page.drawLine({ start: { x: left + 40, y: ty - 10 }, end: { x: right - 40, y: ty - 10 }, thickness: 2, color: orange });
  if (spec.slogans[0]) {
    page.drawRectangle({ x: left + 50, y: ty - 90, width: contentW - 100, height: 46, color: cream, borderColor: orange, borderWidth: 1.5 });
    drawCentered(page, spec.slogans[0], ty - 76, 15, orange);
  }
  footer(page);

  // ---------- المفردات ----------
  const vocab = spec.vocabulary.filter((v) => String(v.en || '').trim().length > 0);
  if (vocab.length) {
    page = await newPage();
    y = H - M;
    heading(page, 'المفردات', navy);
    const rowH = 24;
    const pairCols = vocab.length > 6;
    const pairW = pairCols ? contentW / 2 : contentW;
    const enW = pairW * 0.46;
    const latinFontObj = latin || font;
    const pairs = pairCols ? 2 : 1;
    const tableHeader = () => {
      page.drawRectangle({ x: left, y: y - rowH, width: contentW, height: rowH, color: cream, borderColor: navy, borderWidth: 0.8 });
      for (let pi = 0; pi < pairs; pi += 1) {
        const px = right - pairW * (pi + 1);
        page.drawLine({ start: { x: px + enW, y: y - rowH }, end: { x: px + enW, y }, thickness: 0.8, color: navy });
        page.drawText('Word', { x: px + 8, y: y - rowH + 8, size: 12, font: latinFontObj, color: navy });
        drawFromRight(page, 'المعنى', y - rowH + 8, 12, navy, px + pairW - 8);
        if (pi > 0) page.drawLine({ start: { x: px + pairW, y: y - rowH }, end: { x: px + pairW, y }, thickness: 0.8, color: navy });
      }
      y -= rowH;
    };
    tableHeader();
    for (let vi = 0; vi < vocab.length; vi += pairs) {
      if (y - rowH < 80) { page = await newPage(); y = H - M - 6; tableHeader(); }
      page.drawRectangle({ x: left, y: y - rowH, width: contentW, height: rowH, borderColor: rgb(0.80, 0.84, 0.90), borderWidth: 0.6 });
      for (let pi = 0; pi < pairs; pi += 1) {
        const item = vocab[vi + pi];
        if (!item) break;
        const px = right - pairW * (pi + 1);
        page.drawLine({ start: { x: px + enW, y: y - rowH }, end: { x: px + enW, y }, thickness: 0.6, color: rgb(0.80, 0.84, 0.90) });
        if (pi > 0) page.drawLine({ start: { x: px + pairW, y: y - rowH }, end: { x: px + pairW, y }, thickness: 0.6, color: rgb(0.80, 0.84, 0.90) });
        page.drawText(String(item.en).slice(0, 32), { x: px + 8, y: y - rowH + 8, size: 12.5, font: latinFontObj, color: ink });
        drawBold(page, String(item.ar || '').slice(0, 46), y - rowH + 8, 12.5, ink, px + pairW - 8);
      }
      y -= rowH;
    }
    y -= 12;
    if (spec.slogans.length) sloganCard(page, spec.slogans[0], orange);
    const space = y - 100;
    if (space > 90) {
      const boxH = Math.min(space, 360);
      page.drawRectangle({ x: left, y: y - boxH, width: contentW, height: boxH, color: rgb(0.97, 0.99, 0.97), borderColor: green, borderWidth: 1.2 });
      drawCenteredBold(page, 'جرّب بنفسك', y - 24, 14, green);
      page.drawLine({ start: { x: left + 12, y: y - 32 }, end: { x: right - 12, y: y - 32 }, thickness: 0.8, color: green });
      const words = vocab.slice(0, 8).map((v) => v.en).join('     ');
      let by = y - 52;
      drawFromRight(page, 'اكتب جملة من عندك بكل كلمة:', by, 13, ink, right - 12);
      by -= 22;
      for (const rawLine of wrap(words, 12.5, contentW - 30)) {
        const line = rawLine.replace(/[\s\u00b7/]+$/, '').trim();
        if (!line) continue;
        if (by - 18 < y - boxH + 10) break;
        drawCentered(page, line, by, 12.5, ink);
        by -= 19;
      }
      for (let ln = 0; ln < 3; ln += 1) {
        if (by - 22 < y - boxH + 10) break;
        page.drawLine({ start: { x: left + 20, y: by - 12 }, end: { x: right - 20, y: by - 12 }, thickness: 0.5, color: rgb(0.75, 0.80, 0.75) });
        by -= 24;
      }
      y -= boxH + 12;
    }
  }

  const isArCh = (ch: string) => /[\u0600-\u06FF\u064B-\u065F\u0660-\u0669]/.test(ch);
  const splitRunsAr = (text: string): { ar: boolean; s: string }[] => {
    const runs: { ar: boolean; s: string }[] = [];
    for (const ch of String(text)) {
      const ar = isArCh(ch);
      if (runs.length && runs[runs.length - 1].ar === ar) runs[runs.length - 1].s += ch;
      else runs.push({ ar, s: ch });
    }
    return runs;
  };
  const runW = (run: { ar: boolean; s: string }, size: number) => {
    try { return run.ar ? font.widthOfTextAtSize(arVisual(run.s), size) : (latin || font).widthOfTextAtSize(run.s, size); } catch (_problem) { return run.s.length * size * 0.5; }
  };
  const lineW = (text: string, size: number) => splitRunsAr(text).reduce((sum, r) => sum + runW(r, size), 0);
  const drawMixedRight = (p: any, text: string, yy: number, size: number, color: any, rightEdge: number) => {
    const runs = splitRunsAr(text);
    let x = rightEdge;
    for (const run of runs) {
      const w = runW(run, size);
      if (run.ar) p.drawText(arVisual(run.s), { x: x - w, y: yy, size, font, color });
      else p.drawText(run.s, { x: x - w, y: yy, size, font: latin || font, color });
      x -= w;
    }
  };
  const wrapMixed = (text: string, size: number, maxW: number): string[] => {
    const words = String(text).split(/\s+/).filter((w) => w.length > 0);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      if (cur && lineW(next, size) > maxW) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  };

  // ---------- الجرامر ----------
  if (spec.grammar && String(spec.grammar.explanation || '').trim()) {
    page = await newPage();
    y = H - M;
    headingSplit(page, 'القاعدة:', String(spec.grammar.title || 'Grammar'), accent);
    {
      const gx: { label: string; text: string; color: any }[] = [];
      const aff = String(spec.grammar.affirmative || '').trim();
      const neg = String(spec.grammar.negative || '').trim();
      const qst = String(spec.grammar.question || '').trim();
      if (aff) gx.push({ label: 'مثبت', text: aff, color: green });
      if (neg && /(not|n't|never)/i.test(neg)) gx.push({ label: 'منفي', text: neg, color: orange });
      if (qst && (/\?\s*$/.test(qst) || /^(do|does|did|is|are|was|were|will|can|could|have|has|had|shall|should|may|might)\b/i.test(qst))) gx.push({ label: 'سؤال', text: qst, color: accent });
      if (gx.length) {
        const cols = gx.length;
        const bw = (contentW - (cols - 1) * 12) / cols;
        const centerIn = (raw: string, yy: number, size: number, color: any, boxLeft: number, boxWidth: number) => {
          const total = measure(raw, size);
          drawFromRight(page, raw, yy, size, color, boxLeft + (boxWidth + total) / 2);
        };
        for (let bi = 0; bi < cols; bi += 1) {
          const bx = right - bw - bi * (bw + 12);
          page.drawRectangle({ x: bx, y: y - 96, width: bw, height: 90, color: cream, borderColor: gx[bi].color, borderWidth: 1.6 });
          centerIn(gx[bi].label, y - 30, 14, gx[bi].color, bx, bw);
          page.drawLine({ start: { x: bx + 10, y: y - 40 }, end: { x: bx + bw - 10, y: y - 40 }, thickness: 0.9, color: gx[bi].color });
          const exLines = wrap(gx[bi].text.slice(0, 70), 11.5, bw - 14).slice(0, 3);
          for (let ei = 0; ei < exLines.length; ei += 1) centerIn(exLines[ei], y - 58 - ei * 15, 11.5, ink, bx, bw);
          if (bi < cols - 1) {
            const arrowY = y - 52;
            const ax = bx - 12;
            page.drawLine({ start: { x: ax, y: arrowY }, end: { x: ax + 8, y: arrowY }, thickness: 1.6, color: navy });
            page.drawLine({ start: { x: ax, y: arrowY }, end: { x: ax + 3, y: arrowY + 3 }, thickness: 1.2, color: navy });
            page.drawLine({ start: { x: ax, y: arrowY }, end: { x: ax + 3, y: arrowY - 3 }, thickness: 1.2, color: navy });
          }
        }
        y -= 110;
      }
    }
    const latinTerms: string[] = [];
    let arOnly = String(spec.grammar.explanation || '');
    arOnly = arOnly.replace(/\(?\s*([A-Za-z][A-Za-z'\u2019\-]*(?:\s*\/\s*[A-Za-z][A-Za-z'\u2019\-]*)*)\s*\)?/g, (_mm: string, term: string) => {
      const t = String(term).trim();
      if (t && !latinTerms.includes(t)) latinTerms.push(t);
      return ' ';
    });
    arOnly = arOnly.replace(/\s{2,}/g, ' ').replace(/\s+([\u060C.:\u061B])/g, '$1').trim();
    const wrapLatin = (text: string, size: number, maxW: number): string[] => {
      const wf = latin || font;
      const out: string[] = [];
      let cur = '';
      for (const w of text.split(/\s+/).filter((x) => x.length > 0)) {
        const next = cur ? cur + ' ' + w : w;
        let wid = 0;
        try { wid = wf.widthOfTextAtSize(next, size); } catch (_problem) { wid = next.length * size * 0.5; }
        if (cur && wid > maxW) { out.push(cur); cur = w; } else cur = next;
      }
      if (cur) out.push(cur);
      return out;
    };
    for (const line of wrap(arOnly, 14, contentW - 6)) {
      if (y - 26 < 90) { page = await newPage(); y = H - M - 6; }
      arabicLines.push(line);
      drawFromRight(page, line, y - 14, 14, ink, right);
      y -= 26;
    }
    if (latinTerms.length) {
      // بنلف المصطلحات مصطلح مصطلح عشان مفيش سطر يبدأ أو ينتهي بفاصل «·»
      const termLines: string[] = [];
      let curTermLine = '';
      for (const term of latinTerms) {
        const candidate = curTermLine ? curTermLine + '   \u00b7   ' + term : term;
        if (curTermLine && wrapLatin(candidate, 12.5, contentW - 6).length > 1) { termLines.push(curTermLine); curTermLine = term; }
        else curTermLine = candidate;
      }
      if (curTermLine) termLines.push(curTermLine);
      for (const line of termLines) {
        if (y - 24 < 90) { page = await newPage(); y = H - M - 6; }
        page.drawText(line, { x: left, y: y - 13, size: 12.5, font: latin || font, color: navy });
        y -= 22;
      }
    }
    y -= 6;
  }

  // ---------- الأسئلة ----------
  let lastSlogan = '';
  let sloganPage = -1;
  const answerList: { n: number; text: string }[] = [];
  const printedNos: number[] = [];
  const openNos: number[] = [];
  const answerGaps: number[] = [];
  const classifyItem = (text: string, fallback: string): string => {
    const t = String(text || '');
    if (/\bwho said\b|\(\s*who said/i.test(t)) return 'Who said this';
    if (/\bwrite (a |an )?(short )?(paragraph|essay|email|letter|story|report)\b|\bwrite about\b/i.test(t)) return 'Writing';
    if (/\([^()]*\/[^()]*\)\s*$/.test(t)) return 'Choose';
    if (/\brearrange\b|\bput .{0,24}in order\b|\border the words\b/i.test(t)) return 'Rearrange';
    const brackets = t.match(/\(([^()]{1,26})\)/g) || [];
    const lastBracket = brackets.length ? brackets[brackets.length - 1] : '';
    const b = lastBracket.replace(/[()]/g, '').replace(/\u2019/g, "'").trim();
    const REWRITE = /^(if|unless|when|before|after|because|so|although|though|who|which|whose|where|that|shouldn'?t|mustn'?t|doesn'?t|don'?t|didn'?t|isn'?t|aren'?t|wasn'?t|weren'?t|can'?t|couldn'?t|not|never|also|too|enough|very|both|either|neither)$/i;
    const AUX = /^(be|do|does|did|is|are|was|were|has|have|had|will|would|can|could|shall|should|may|might|must)$/i;
    const INFLECTED = /(ied|ed|ing|ies|es|s)$/i;
    const IRREGULAR = /^(saw|went|took|made|gave|wrote|spoke|ran|came|began|broke|chose|drank|drove|ate|fell|felt|found|got|grew|had|heard|kept|knew|left|lost|met|paid|put|read|said|sold|sent|sat|slept|spent|stood|swam|taught|told|thought|understood|wore|won|been|gone|seen|done|taken|given|written|spoken|broken|chosen|driven|eaten|fallen|hidden|known|led|lent|meant|shown|sung|stolen|sworn|thrown|woken|built|bought|brought|caught|fought)$/i;
    if (b && /\//.test(b)) return 'Choose';
    if (b && REWRITE.test(b)) return 'Rewrite';
    if (b && !AUX.test(b) && (/\s/.test(b) || INFLECTED.test(b) || IRREGULAR.test(b))) return 'Correct';
    if (/\bcorrect\b/i.test(t)) return 'Correct';
    if (/_{3,}|\(1\)/.test(t)) return 'Complete';
    if (/\?\s*(_{2,}\s*)?$/.test(t)) return 'Answer the following questions';
    return fallback || 'Questions';
  };
  const SECTION_ORDER = ['Choose', 'Complete', 'Correct', 'Rearrange', 'Rewrite', 'Answer the following questions', 'Writing', 'Who said this'];
  const sectioned: { type: string; items: { text: string; answer: string }[] }[] = [];
  let droppedItems = 0;
  for (const g of spec.groups) {
    for (const rawIt of (g.items || [])) {
      const anyIt: any = rawIt;
      const text = String(anyIt && anyIt.text !== undefined ? anyIt.text : rawIt || '').trim();
      if (!text) continue;
      const answer = String((anyIt && anyIt.answer) || '').trim();
      const type = classifyItem(text, String(g.type || ''));
      if (type === 'Choose' && !/[A-D]\s*\)/.test(text)) { droppedItems += 1; continue; }
      let bucket = sectioned.find((b) => b.type === type);
      if (!bucket) { bucket = { type, items: [] }; sectioned.push(bucket); }
      bucket.items.push({ text, answer: String(answer || '').replace(/^[\s/\u00b7|]+|[\s/\u00b7|]+$/g, '') });
    }
  }
  sectioned.sort((a, b) => {
    const ai = SECTION_ORDER.indexOf(a.type);
    const bi = SECTION_ORDER.indexOf(b.type);
    return (ai < 0 ? 90 : ai) - (bi < 0 ? 90 : bi);
  });
  // سؤال بيشاور على قطعة أو كلمة تحتها خط: القطعة مش موجودة، فبيتشال ويظهر في dropped_list
  const PASSAGE_REF = /(underlined|passage|the text\b|according to|quoted|quote\b|الفقرة|القطعة|تحته خط|المظلل)/i;
  const passages: string[] = Array.isArray((spec as any).passages) ? (spec as any).passages.filter((x: any) => String(x || '').trim().length > 40) : [];
  for (const bucket of sectioned) {
    if (!bucket.items.some((it) => PASSAGE_REF.test(String(it.text || '')))) continue;
    if (passages.length) { (bucket as any).needsPassage = true; continue; }
    const kept: { text: string; answer: string }[] = [];
    for (const it of bucket.items) {
      const openQuestion = !/_{2,}/.test(String(it.text || '')) && !/[A-D]\s*\)/.test(String(it.text || ''));
      if (PASSAGE_REF.test(String(it.text || '')) || openQuestion) orphanPassage.push(String(it.text || '').slice(0, 70));
      else kept.push(it);
    }
    bucket.items = kept;
  }
  if (orphanPassage.length) {
    for (const bucket of sectioned) {
      const kept: { text: string; answer: string }[] = [];
      for (const it of bucket.items) {
        const core = String(it.text || '').replace(/[\s_]+$/, '');
        const openQuestion = /\?$/.test(core) && !/_{2,}/.test(core) && !/[A-D]\s*\)/.test(core);
        if (openQuestion) orphanPassage.push(String(it.text || '').slice(0, 70));
        else kept.push(it);
      }
      bucket.items = kept;
    }
  }
  for (let i = sectioned.length - 1; i >= 0; i -= 1) if (!sectioned[i].items.length) sectioned.splice(i, 1);
  const blocks: { kind: string; gi?: number; text?: string; h: number; lines?: string[]; qNo?: number; stemLines?: string[]; choiceLines?: string[]; isArabic?: boolean }[] = [];
  let qNo = 0;
  for (let gi = 0; gi < sectioned.length; gi += 1) {
    const group = sectioned[gi];
    const items = (group.items || []).filter((it) => String(it.text || '').trim().length > 0);
    if (!items.length) continue;
    blocks.push({ kind: 'header', gi, text: String(group.type || 'أسئلة'), h: 40 });
    if ((group as any).needsPassage && passages.length) {
      const pLines = wrap(passages[0], 11, contentW - 28);
      blocks.push({ kind: 'passage', gi, text: passages[0], lines: pLines, h: Math.min(pLines.length * 15 + 46, H - 2 * M - 40) });
    }
    const splitChoices = (raw: string): { stem: string; choices: string[] } => {
      const text = String(raw || '').trim();
      const re = /(?:^|[\s(])([a-dA-D])\s*[\.\)\-\u2013]\s*/g;
      const marks: { start: number; end: number; letter: string }[] = [];
      let mm: RegExpExecArray | null;
      while ((mm = re.exec(text)) !== null) marks.push({ start: mm.index, end: re.lastIndex, letter: mm[1].toLowerCase() });
      const ordered: { start: number; end: number; letter: string }[] = [];
      let expect = 0;
      for (const mk of marks) {
        if (mk.letter === String.fromCharCode(97 + expect)) { ordered.push(mk); expect += 1; }
        if (expect >= 4) break;
      }
      const cleanChoice = (c: string) => c.replace(/^[\s/\u00b7|]+/, '').replace(/[\s/\u00b7|]+$/, '').trim();
      if (ordered.length >= 2) {
        const stem = text.slice(0, ordered[0].start).replace(/[\s(]+$/, '').trim();
        const choices = ordered.map((mk, i) => {
          const stop = i + 1 < ordered.length ? ordered[i + 1].start : text.length;
          return cleanChoice(text.slice(mk.end, stop).replace(/[)\s]+$/, ''));
        }).filter((c) => c.length > 0);
        if (stem && choices.length >= 2) return { stem, choices };
      }
      const m = text.match(/^(.*?)[\(\[]([^()\[\]]*[/|][^()\[\]]*)[\)\]]\s*$/);
      if (!m) return { stem: text, choices: [] };
      const parts = m[2].split('/').map((s2) => cleanChoice(s2)).filter((s2) => s2.length > 0);
      if (parts.length < 2 || parts.length > 6) return { stem: text, choices: [] };
      return { stem: m[1].trim(), choices: parts };
    };
    for (const item of items) {
      qNo += 1;
      const parsedItem = splitChoices(String(item.text));
      if (parsedItem.choices.length && !/_{2,}/.test(parsedItem.stem)) parsedItem.stem = parsedItem.stem.replace(/\s*$/, '') + ' ______';
      const gapMarks = (parsedItem.stem.match(/\(\d{1,2}\)/g) || []).length;
      if (gapMarks === 1) parsedItem.stem = parsedItem.stem.replace(/\(\d{1,2}\)\s*/g, '').replace(/\s{2,}/g, ' ').trim();
      if (/\?\s*_{2,}\s*$/.test(parsedItem.stem)) parsedItem.stem = parsedItem.stem.replace(/_{2,}\s*$/, '').trim();
      if (/\(\s*[a-dA-D]\s*[\.\)]/.test(parsedItem.stem)) { qNo -= 1; continue; }
      parsedItem.stem = parsedItem.stem.replace(/(_{2,})([^()]{0,60}?)\((\w{1,5})\)\s*$/, (_m2: string, blank: string, mid: string, hint: string) => blank + ' (' + hint + ')' + (String(mid).trim() ? ' ' + String(mid).trim() : ''));
      let answerText = String(item.answer || '').trim().replace(/^\(?\s*[a-dA-D]\s*\)?\s*[\.\)\-\u2013:]\s*/, '').trim();
      if (parsedItem.choices.length && /^[a-dA-D]$/.test(answerText)) {
        const letterIdx = answerText.toLowerCase().charCodeAt(0) - 97;
        if (parsedItem.choices[letterIdx]) answerText = parsedItem.choices[letterIdx];
      }
      if (/^[a-dA-D]$/.test(answerText)) { qNo -= 1; continue; }
      const isQuote = /^[\u201c"\u201d']/.test(parsedItem.stem) || /who said/i.test(parsedItem.stem);
      if (isQuote && !/[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}/.test(answerText)) { qNo -= 1; continue; }
      if (/who said/i.test(String(group.type)) && /^(the\s+)?(children|students?|boys?|girls?|people|they|he|she|we|i)$/i.test(answerText)) {
        qNo -= 1;
        continue;
      }
      if (answerText) answerList.push({ n: qNo, text: answerText });
      const isArabic = /[\u0600-\u06FF]/.test(parsedItem.stem);
      const labelGap = 40;
      const stemLines = wrap(parsedItem.stem, 14, contentW - labelGap);
      let choiceLines: string[] = [];
      if (parsedItem.choices.length) {
        const letters = parsedItem.choices.map((c, ci) => String.fromCharCode(65 + ci) + ') ' + c);
        const oneLine = letters.join('    ');
        let wide = contentW;
        try { wide = (latin || font).widthOfTextAtSize(oneLine, 11.5); } catch (_problem) { wide = contentW; }
        if (wide <= contentW - labelGap) choiceLines = [oneLine];
        else {
          for (let ci = 0; ci < letters.length; ci += 2) choiceLines.push(letters[ci] + (letters[ci + 1] ? '        ' + letters[ci + 1] : ''));
        }
      }
      const blockH = stemLines.length * STEM + choiceLines.length * CH + GAP + 10;
      blocks.push({ kind: 'item', gi, qNo, stemLines, choiceLines, isArabic, h: blockH, ans: answerText });
    }
    if (spec.slogans.length) blocks.push({ kind: 'slogan', gi, text: spec.slogans[(gi + 1) % spec.slogans.length], h: 46 });
  }
  blocks.push({ kind: 'box', h: 150 });

  // ---------- توزيع مقاس: كل صفحة تتحسب بالقياس، والزيادة تتوزع على العناصر ----------
  const usable = H - M - 84;
  for (const b of blocks) { if (b.h > usable - 60) b.h = usable - 60; }
  const planned: typeof blocks[] = [];
  let bucketBlocks: typeof blocks = [];
  let bucketUsed = 0;
  // أول صفحة أسئلة بتكمل على صفحة الجرامر، فبنحسب المتاح فيها بالفعل بدل ما نفترض صفحة فاضية
  let bucketLimit = page ? Math.max(140, y - 84) : usable;
  for (const b of blocks) {
    if (b.kind !== 'box' && bucketUsed + b.h > bucketLimit && bucketBlocks.length) {
      if (b.kind === 'box') {
        const room = bucketLimit - bucketUsed;
        if (room >= 60) { b.h = Math.max(60, room - 6); bucketBlocks.push(b); bucketUsed = usable; continue; }
      }
      planned.push(bucketBlocks); bucketBlocks = []; bucketUsed = 0; bucketLimit = usable;
    }
    bucketBlocks.push(b); bucketUsed += b.h;
  }
  if (bucketBlocks.length) {
    const boxB = bucketBlocks[bucketBlocks.length - 1];
    if (boxB && boxB.kind === 'box') {
      const roomLeft = usable - bucketBlocks.reduce((sum3, b) => sum3 + b.h, 0) + boxB.h;
      if (roomLeft < 150 && roomLeft >= 60) boxB.h = Math.max(60, roomLeft - 6);
    }
    planned.push(bucketBlocks);
  }
  for (let i = 0; i < planned.length - 1; i += 1) {
    while (planned[i].length && planned[i][planned[i].length - 1].kind === 'header') planned[i + 1].unshift(planned[i].pop() as any);
  }
  // صندوق «راجع نفسك» ميتسابش لوحده في صفحة فاضية: بيرجع لآخر صفحة فيها أسئلة ويتظبط مقاسه وقت الرسم
  if (planned.length > 1) {
    const lastBucket = planned[planned.length - 1];
    const prevBucket = planned[planned.length - 2];
    const tailOnly = lastBucket.every((b2: any) => b2.kind === 'slogan' || b2.kind === 'box');
    const prevHasItems = prevBucket.some((b2: any) => b2.kind === 'item');
    if (tailOnly && prevHasItems) {
      for (const b2 of lastBucket) prevBucket.push(b2);
      planned.pop();
    }
  }
  if (planned.length > 20) throw new Error('booklet_too_large (' + planned.length + ' pages)');
  let lastHeaderText = '';
  for (let pi = 0; pi < planned.length; pi += 1) {
    const pageBlocks = planned[pi];
    const itemsHere = pageBlocks.filter((b) => b.kind === 'item').length;
    const usedHere = pageBlocks.reduce((sum2, b) => sum2 + b.h, 0);
    let extra = 0;
    const roomNow = page ? y - 84 : 0;
    if (pi === 0 && page && roomNow >= (pageBlocks[0] ? pageBlocks[0].h : 40) + 40) {
      const availNow = Math.max(0, roomNow);
      if (itemsHere > 0 && usedHere < availNow * 0.75) extra = Math.min(30, Math.max(0, (availNow * 0.9 - usedHere) / itemsHere));
    } else {
      if (itemsHere > 0 && usedHere < usable * 0.75) extra = Math.min(30, Math.max(0, (usable * 0.9 - usedHere) / itemsHere));
      page = await newPage();
      y = H - M;
    }
    for (const b of pageBlocks) {
      if (b.kind === 'header') {
        const cont = String(b.text) === lastHeaderText;
        headingCont(page, String(b.text), green, cont);
        lastHeaderText = String(b.text);
        continue;
      }
      if (b.kind === 'passage') {
        const pLines = b.lines || [];
        const cardH = b.h;
        page.drawRectangle({ x: left, y: y - cardH, width: contentW, height: cardH, color: rgb(0.97, 0.97, 1), borderColor: navy, borderWidth: 1 });
        drawCenteredBold(page, 'اقرأ القطعة', y - 18, 12, navy);
        let py = y - 34;
        for (const line of pLines) {
          if (py - 12 < y - cardH + 6) break;
          page.drawText(line, { x: left + 14, y: py - 10, size: 11, font: latin || font, color: ink });
          py -= 15;
        }
        y -= cardH + 12;
        continue;
      }
      if (b.kind === 'item') {
        const stemLines = b.stemLines || [];
        const choiceLines = b.choiceLines || [];
        const isArabic = Boolean(b.isArabic);
        let needH = stemLines.length * STEM + choiceLines.length * CH + GAP + extra;
        if (y - needH < 84 && extra > 0) {
          extra = 0;
          needH = stemLines.length * STEM + choiceLines.length * CH + GAP;
        }
        if (y - needH < 84) {
          page = await newPage();
          y = H - M;
          if (lastHeaderText) headingCont(page, lastHeaderText, green, true);
        }
        for (let li = 0; li < stemLines.length; li += 1) {
          if (isArabic) drawBold(page, stemLines[li], y - 14, 14, ink, li === 0 ? right - 40 : right);
          else page.drawText(stemLines[li], { x: left + (li === 0 ? 40 : 0), y: y - 14, size: 14, font: latin || font, color: ink });
          if (li === 0) {
            if (isArabic) {
              const visual = arVisual(String(b.qNo) + '-');
              let lw = 14;
              try { lw = font.widthOfTextAtSize(visual, 14); } catch (_problem) { lw = 14; }
              page.drawText(visual, { x: right - lw, y: y - 14, size: 14, font, color: accent });
            } else {
              page.drawText(String(b.qNo) + '.', { x: left, y: y - 14, size: 14, font: latin || font, color: accent });
            }
            const piIdx = pages.indexOf(page);
            itemCounts[piIdx] = (itemCounts[piIdx] || 0) + 1;
            printedNos.push(b.qNo);
            if (!String(b.ans || '').trim()) {
              const secType = sectioned[b.gi] ? String(sectioned[b.gi].type || '') : '';
              if (/writing|answer the following questions/i.test(secType)) openNos.push(b.qNo);
              else answerGaps.push(b.qNo);
            }
          }
          y -= STEM;
        }
        for (const cl of choiceLines) {
          if (isArabic) drawFromRight(page, cl, y - 12, 11.5, navy, right - 40);
          else page.drawText(cl, { x: left + 40, y: y - 12, size: 11.5, font: latin || font, color: navy });
          y -= CH;
        }
        y -= GAP + extra;
        continue;
      }
      if (b.kind === 'slogan') {
        if (b.text) sloganCard(page, String(b.text), pi % 2 === 0 ? orange : green);
        continue;
      }
      if (b.kind === 'box') {
        if (spec.slogans.length) sloganCard(page, spec.slogans[spec.slogans.length - 1], orange);
        const boxH = Math.max(60, Math.min(y - 90, b.h || 150));
        if (boxH >= 58 && y - boxH > 40) {
          page.drawRectangle({ x: left, y: y - boxH, width: contentW, height: boxH, color: rgb(0.97, 0.99, 0.97), borderColor: green, borderWidth: 1.2 });
          drawCenteredBold(page, 'راجع نفسك', y - 24, 14, green);
          page.drawLine({ start: { x: left + 12, y: y - 32 }, end: { x: right - 12, y: y - 32 }, thickness: 0.8, color: green });
          let by = y - 52;
          for (const line of wrap('اكتب أهم ٣ قواعد اتعلمتها في الدرس ده، وجملة من عندك على كل قاعدة:', 13, contentW - 24)) {
            if (by - 18 < y - boxH + 10) break;
            drawFromRight(page, line, by, 13, ink, right - 12);
            by -= 20;
          }
          for (let ln = 0; ln < 4; ln += 1) {
            if (by - 22 < y - boxH + 10) break;
            page.drawLine({ start: { x: left + 20, y: by - 12 }, end: { x: right - 20, y: by - 12 }, thickness: 0.5, color: rgb(0.75, 0.80, 0.75) });
            by -= 24;
          }
          y -= boxH + 12;
        }
        continue;
      }
    }
    const fill = usedHere / usable;
    pageFill.push(Number(fill.toFixed(2)));
  }

  // ---------- الإجابات (نسخة المدرس) ----------
  if (opts.withKey === true && answerList.length) {
    page = await newPage();
    y = H - M;
    heading(page, 'الإجابات', accent);
    const keyMap = new Map<number, string>(answerList.map((a) => [a.n, String(a.text || '').trim()]));
    const openSet = new Set<number>(openNos);
    const ansList = printedNos
      .map((n) => ({ n, text: keyMap.get(n) || (openSet.has(n) ? 'إجابة مفتوحة' : '') }))
      .filter((a) => a.text.length > 0);
    const colW = contentW / 2;
    const half = Math.ceil(ansList.length / 2);
    const rightCol = ansList.slice(0, half);
    const leftCol = ansList.slice(half);
    const rowsN = Math.max(rightCol.length, leftCol.length);
    for (let r = 0; r < rowsN; r += 1) {
      const cells = [rightCol[r], leftCol[r]];
      const wrapped = cells.map((c) => (c ? wrap(c.text, 11.5, colW - 42).slice(0, 2) : []));
      const spacing = Math.max(18, Math.min(64, (y - 100) / Math.max(1, rowsN - r)));
      const need = Math.max(spacing, Math.max(wrapped[0].length, wrapped[1].length) * 16 + 4);
      if (y - need < 84) { page = await newPage(); y = H - M - 6; }
      for (let ci = 0; ci < 2; ci += 1) {
        const cell = cells[ci];
        if (!cell) continue;
        const bx = ci === 0 ? left : right - colW;
        page.drawText(String(cell.n) + '.', { x: bx + 6, y: y - 12, size: 11.5, font: latin || font, color: accent });
        const isAr = /[\u0600-\u06FF]/.test(cell.text);
        for (let li = 0; li < wrapped[ci].length; li += 1) {
          if (isAr) drawFromRight(page, wrapped[ci][li], y - 12 - li * 16, 11.5, ink, bx + colW - 6);
          else page.drawText(wrapped[ci][li], { x: bx + 26, y: y - 12 - li * 16, size: 11.5, font: latin || font, color: ink });
        }
      }
      y -= need;
    }
  }

  // أرقام الصفحات
  const total = pages.length;
  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const label = String(i + 1) + ' / ' + String(total);
    const latinFontObj = latin || font;
    let lw = 0;
    try { lw = latinFontObj.widthOfTextAtSize(label, 9); } catch (_problem) { lw = 20; }
    p.drawText(label, { x: left + (contentW - lw) / 2, y: 42, size: 9, font: latinFontObj, color: soft });
  }

  for (const p of pages.slice(0, Math.max(0, pages.length - 1))) await watermark(p);
  const bytes = await doc.save();
  return { bytes: new Uint8Array(bytes), pages: pages.length, fontUrl: fontInfo.url, logo: Boolean(logo), illustrated: Boolean(art), answers: answerList.length, stickers: stickeredPages.slice(), arabicLines: arabicLines.slice(), drawn: drawn.slice(), sections: sectioned.map((sec) => ({ type: sec.type, items: sec.items.slice() })), itemCounts: itemCounts.slice(), orphanPassage: orphanPassage.slice(), passagesUsed: passages.length, printed: printedNos.slice(), answerGaps: answerGaps.slice(), openItems: openNos.slice() };
}

function parseFullJson(raw: string): any {
  let text = String(raw || '').trim().replace(/^```(json)?/i, '').replace(/```$/i, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  const parsed = JSON.parse(text);
  const cleanMeaning = (raw: any): string => {
    const s = String(raw || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/[\u0600-\u06FF]/.test(s)) return '';
    if (/[()\/\\]/.test(s)) return '';
    if ((s.match(/[A-Za-z]/g) || []).length > 3) return '';
    if (s.length < 2 || s.length > 40) return '';
    return s;
  };
  const vocabulary = Array.isArray(parsed.vocabulary)
    ? parsed.vocabulary
      .map((v: any) => ({ en: String((v && v.en) || '').trim(), ar: cleanMeaning(v && v.ar) }))
      .filter((v: any) => v.en.length > 0 && v.ar.length > 0)
    : [];
  const groups = Array.isArray(parsed.groups)
    ? parsed.groups.map((g: any) => ({
      type: String((g && g.type) || '').trim(),
      items: (Array.isArray(g && g.items) ? g.items : [])
        .map((it: any) => (typeof it === 'string' ? { text: String(it).trim(), answer: '' } : { text: String((it && it.text) || '').trim(), answer: String((it && it.answer) || '').replace(/^[\s/\u00b7|]+|[\s/\u00b7|]+$/g, '') }))
        .filter((it: any) => it.text.length > 0),
    })).filter((g: any) => g.items.length > 0)
    : [];
  const answers: string[] = groups.reduce((acc: string[], g: any) => acc.concat(g.items.map((it: any) => it.answer)), [] as string[]);
  const slogans = Array.isArray(parsed.slogans) ? parsed.slogans.map((s: any) => String(s || '').trim()).filter((s: string) => s.length > 0) : [];
  const grammar = parsed.grammar && typeof parsed.grammar === 'object'
    ? {
      title: String(parsed.grammar.title || '').trim(),
      explanation: String(parsed.grammar.explanation || '').trim(),
      affirmative: String(parsed.grammar.affirmative || '').trim(),
      negative: String(parsed.grammar.negative || '').trim(),
      question: (() => { const q = String(parsed.grammar.question || '').trim(); return q && !/[?!.،]$/.test(q) ? q + '?' : q; })(),
      examples: Array.isArray(parsed.grammar.examples) ? parsed.grammar.examples.map((e: any) => String(e || '').trim()).filter((e: string) => e.length > 0) : [],
    }
    : { title: '', explanation: '', affirmative: '', negative: '', question: '', examples: [] };
  const seen = { numbered: Number((parsed.seen && parsed.seen.numbered) || 0), blanks: Number((parsed.seen && parsed.seen.blanks) || 0) };
  return { title: String(parsed.title || '').trim(), subtitle: String(parsed.subtitle || '').trim(), vocabulary, groups, answers, slogans, grammar, seen, illustration: String(parsed.illustration || '').trim() };
}
async function pdfPageChunks(bytes: Uint8Array, mime: string, maxPages = 10): Promise<Uint8Array[]> {
  if (!/pdf/i.test(mime)) return [bytes];
  try {
    const mods = await pdfMod();
    const srcDoc = await mods.pdfLib.PDFDocument.load(bytes);
    const count = srcDoc.getPageCount();
    const out: Uint8Array[] = [];
    for (let i = 0; i < Math.min(count, maxPages); i += 1) {
      const sub = await mods.pdfLib.PDFDocument.create();
      const copied = await sub.copyPages(srcDoc, [i]);
      sub.addPage(copied[0]);
      out.push(new Uint8Array(await sub.save()));
    }
    return out.length ? out : [bytes];
  } catch (_problem) { return [bytes]; }
}
async function fullFromSourceParts(source: any): Promise<any[]> {
  if (source.drive_id) {
    const data: any = await bridge('file', { id: String(source.drive_id) });
    const bytes = b64ToBytes(String((data && data.b64) || ''));
    const mime = String((data && data.mime) || 'application/pdf');
    if (bytes.length < 1000) throw new Error('drive_file_empty');
    const parts = await readPdfParts(bytes, mime);
    if (!parts.length) throw new Error('drive_unreadable');
    return parts;
  }
  if (source.media_id) {
    const dl = await downloadWaMedia(String(source.media_id));
    const parts = await readPdfParts(dl.bytes, dl.mime);
    if (!parts.length) throw new Error('media_unreadable');
    return parts;
  }
  if (source.url) {
    const asImage = await fetchImageBytes(String(source.url));
    if (asImage) return [parseFullJson(await geminiUnderstandMedia(asImage.bytes, asImage.mime, FULL_PROMPT))];
    const fetched = await fetchLinkText(String(source.url));
    if (!fetched.ok) throw new Error('link_' + fetched.reason);
    const body = String(fetched.text || '').slice(0, 16000);
    if (body.length < 80) throw new Error('link_empty');
    return [parseFullJson(await geminiTextRaw(FULL_PROMPT + '\n\nالمحتوى:\n' + body, 6000))];
  }
  const body = String(source.text || '').slice(0, 16000);
  if (body.length < 20) throw new Error('no_source');
  return [parseFullJson(await geminiTextRaw(FULL_PROMPT + '\n\nالمحتوى:\n' + body, 6000))];
}
function countItems(part: any): number {
  if (!part || !Array.isArray(part.groups)) return 0;
  return part.groups.reduce((sum: number, g: any) => sum + ((g && Array.isArray(g.items)) ? g.items.length : 0), 0);
}
const cacheStats = { hit: 0, miss: 0 };
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as any);
  return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function extractCacheGet(hash: string): Promise<any | null> {
  try {
    const res = await fetch(SB_URL + '/storage/v1/object/wa-media/cache/' + hash + '.json', {
      headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  } catch (problem) { console.error('cache get failed ' + String(problem).slice(0, 80)); return null; }
}
async function extractCachePut(hash: string, payload: any, items: number): Promise<void> {
  try {
    const res = await fetch(SB_URL + '/storage/v1/object/wa-media/cache/' + hash + '.json', {
      method: 'POST',
      headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json', 'x-upsert': 'true' },
      body: JSON.stringify({ items, payload }),
    });
    if (!res.ok) console.error('cache put status ' + res.status + ' ' + String(await res.text()).slice(0, 120));
  } catch (problem) { console.error('cache put failed ' + String(problem).slice(0, 80)); }
}
// حالة صغيرة على التخزين: آخر صورة اتبعتت، وآخر تنبيه إن الخط مقفول
async function stateGet(key: string): Promise<any | null> {
  try {
    const res = await fetch(SB_URL + '/storage/v1/object/wa-media/state/' + key + '.json', { headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY } });
    if (!res.ok) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  } catch (_problem) { return null; }
}
async function statePut(key: string, value: unknown): Promise<void> {
  try {
    await fetch(SB_URL + '/storage/v1/object/wa-media/state/' + key + '.json', {
      method: 'POST',
      headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json', 'x-upsert': 'true' },
      body: JSON.stringify(value),
    });
  } catch (_problem) { /* ignore */ }
}

async function readPdfParts(bytes: Uint8Array, mime: string): Promise<any[]> {
  const chunks = await pdfPageChunks(bytes, mime, 10);
  const parts: any[] = [];
  const failedPages: number[] = [];
  let srcHash = '';
  try { srcHash = (await sha256Hex(bytes)).slice(0, 40); } catch (problem) { console.error('hash failed ' + String(problem).slice(0, 60)); }
  for (let i = 0; i < chunks.length; i += 1) {
    const pageMime = /pdf/i.test(mime) ? 'application/pdf' : mime;
    const chunkHash = srcHash ? srcHash + '-' + i + 'of' + chunks.length + '-p3' : '';
    if (chunkHash) {
      const cachedRow: any = await extractCacheGet(chunkHash);
      const cached = cachedRow && cachedRow.payload ? cachedRow.payload : null;
      if (cached) { cacheStats.hit += 1; parts.push(cached); continue; }
      cacheStats.miss += 1;
    }
    let best: any = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const nudge = best && best.seen && best.seen.numbered > countItems(best)
        ? '\n\nالصفحة فيها ' + best.seen.numbered + ' سؤال مرقّم وانت استخرجت ' + countItems(best) + ' بس. راجع الصفحة من أولها واستخرج كل الأسئلة المرقّمة وكل الفراغات، وكل سؤال معاه إجابته.'
        : '';
      try {
        const parsed = parseFullJson(await geminiUnderstandMedia(chunks[i], pageMime, FULL_PROMPT + nudge, 6000));
        if (!best || countItems(parsed) > countItems(best)) best = parsed;
      } catch (problem) { console.error('page extract failed ' + String(problem).slice(0, 80)); }
    }
    if (!best) { failedPages.push(i + 1); continue; }
    (best as any)._q = { items: countItems(best), words: Array.isArray(best.vocabulary) ? best.vocabulary.length : 0, page: i + 1 };
    parts.push(best);
    if (chunkHash) await extractCachePut(chunkHash, best, countItems(best));
    (chunks as any)[i] = null;
  }
  if (!parts.length) throw new Error('source_unreadable (pages failed: ' + failedPages.join(',') + ')');
  try { (parts as any).__srcHash = srcHash; } catch (problem) { console.error('hash attach failed ' + String(problem).slice(0, 60)); }
  if (failedPages.length) console.error('pages failed: ' + failedPages.join(','));
  return parts;
}
async function fullFromSourceUnused(source: any) {
  if (source.drive_id) {
    const data: any = await bridge('file', { id: String(source.drive_id) });
    const bytes = b64ToBytes(String(data?.b64 || ''));
    const mime = String(data?.mime || 'application/pdf');
    if (bytes.length < 1000) throw new Error('drive_file_empty');
    return parseFullJson(await geminiUnderstandMedia(bytes, mime, FULL_PROMPT));
  }
  if (source.media_id) {
    const dl = await downloadWaMedia(String(source.media_id));
    return parseFullJson(await geminiUnderstandMedia(dl.bytes, dl.mime, FULL_PROMPT));
  }
  if (source.url) {
    const asImage = await fetchImageBytes(String(source.url));
    if (asImage) return parseFullJson(await geminiUnderstandMedia(asImage.bytes, asImage.mime, FULL_PROMPT));
    const fetched = await fetchLinkText(String(source.url));
    if (!fetched.ok) throw new Error('link_' + fetched.reason);
    const body = String(fetched.text || '').slice(0, 16000);
    if (body.length < 80) throw new Error('link_empty');
    return parseFullJson(await geminiTextRaw(FULL_PROMPT + '\n\nالمحتوى:\n' + body, 6000));
  }
  const body = String(source.text || '').slice(0, 16000);
  if (body.length < 20) throw new Error('no_source');
  return parseFullJson(await geminiTextRaw(FULL_PROMPT + '\n\nالمحتوى:\n' + body, 6000));
}
// ---------- GATE: بيتشغّل قبل أي رندر/إرسال ----------
type GateIssue = { code: string; detail: string };
function validateBooklet(spec: any, opts: { stickerPages: number[]; arabicLines: string[] }): GateIssue[] {
  const issues: GateIssue[] = [];
  const items: { section: string; text: string; answer: string }[] = [];
  for (const g of spec.groups || []) {
    const section = String(g.type || '');
    const list = (g.items || []).filter((it: any) => String(it.text || '').trim());
    if (!list.length) issues.push({ code: 'empty_section', detail: section });
    for (const it of list) items.push({ section, text: String(it.text).trim(), answer: String(it.answer || '').trim() });
  }
  // 0أ) سؤال بيشاور على قطعة أو كلمة تحتها خط من غير القطعة
  const PASSAGE_REF_G = /(underlined|passage|the text\b|according to|quoted|quote\b|الفقرة|القطعة|تحته خط|المظلل)/i;
  for (const it of items) {
    if (PASSAGE_REF_G.test(it.text)) issues.push({ code: 'orphan_passage_ref', detail: it.text.slice(0, 60) });
  }
  // 0) فراغ من غير مصدر: سؤال ناقص أو فراغ من غير اختيارات
  const sectionHasOptions: Record<string, boolean> = {};
  for (const it of items) {
    if (/[A-D]\s*\)/.test(it.text)) sectionHasOptions[it.section] = true;
  }
  for (const it of items) {
    const words = it.text.split(/\s+/).filter(Boolean).length;
    const blank = /_{3,}/.test(it.text);
    const bracket = /\([^()]{1,26}\)/.test(it.text);
    const opts = /[A-D]\s*\)/.test(it.text);
    if (!blank || bracket || opts) continue;
    const asksQuestion = /\?\s*$/.test(it.text);
    if (words <= 4 && !asksQuestion) issues.push({ code: 'dangling_fragment', detail: it.text.slice(0, 60) });
    else if (sectionHasOptions[it.section]) issues.push({ code: 'blank_without_options', detail: it.text.slice(0, 60) });
  }
  // 1) شرطة أو نقطة فاصلة زايدة في الاختيار أو الإجابة
  const dirtyEdge = /(^|[\s(])[\/·]\s*$|[\/·]\s*$/;
  for (const it of items) {
    const tail = it.text.match(/\(([^()]*)\)\s*$/);
    if (tail) for (const ch of tail[1].split(/\s{2,}|\s*[\/|]\s*/)) {
      if (dirtyEdge.test(ch.trim())) issues.push({ code: 'stray_separator_choice', detail: ch.trim().slice(0, 40) });
    }
    if (dirtyEdge.test(it.answer)) issues.push({ code: 'stray_separator_answer', detail: it.answer.slice(0, 40) });
  }
  // 2) نصف سؤال: ترقيم داخلي من غير باقي الأجزاء
  for (const it of items) {
    if (/\((?:1|2|3|4)\)/.test(it.text) && !/\.\s*$|\?\s*$/.test(it.text)) issues.push({ code: 'half_item', detail: it.text.slice(0, 60) });
    if (/^[A-Za-z][A-Za-z ]{0,14}:\s*\(?\d\)?/.test(it.text) && (it.text.match(/:/g) || []).length < 2) issues.push({ code: 'dialogue_fragment', detail: it.text.slice(0, 60) });
  }
  // 3) إجابة حرف واحد
  for (const it of items) if (/^[a-dA-D]$/.test(it.answer)) issues.push({ code: 'letter_answer', detail: it.text.slice(0, 40) });
  // 4) عدد الإجابات = عدد الأسئلة
  const withAnswer = items.filter((it) => it.answer.length > 0).length;
  if (withAnswer !== items.length) issues.push({ code: 'answer_count_mismatch', detail: withAnswer + '/' + items.length });
  // 5) عنوان القسم لازم يطابق نوع السؤال
  for (const it of items) {
    if (/\?\s*$/.test(it.text) && !/_{2,}/.test(it.text) && !/\([^()]*\/[^()]*\)/.test(it.text) && !/answer the following|open questions/i.test(it.section)) issues.push({ code: 'section_mismatch', detail: it.section + ': ' + it.text.slice(0, 40) });
  }
  // 6) استيكرين في صفحة واحدة
  const dup = opts.stickerPages.filter((p, i) => opts.stickerPages.indexOf(p) !== i);
  if (dup.length) issues.push({ code: 'duplicate_sticker', detail: 'pages ' + dup.join(',') });
  // 7) لاتيني جوه سطر عربي
  for (const line of opts.arabicLines) {
    const stripped = String(line).replace(/\s+/g, ' ');
    if (/[\u0600-\u06FF]/.test(stripped) && /[A-Za-z]/.test(stripped)) issues.push({ code: 'latin_in_arabic_line', detail: stripped.slice(0, 50) });
  }
  return issues;
}


// ---------- gate على النص المرسوم فعلاً على الصفحة ----------
function validateRendered(drawn: { page: number; text: string }[], pages: number): GateIssue[] {
  const issues: GateIssue[] = [];
  const seen: Record<string, number> = {};
  let dialogueLabels = 0;
  for (const row of drawn) {
    const text = String(row.text || '').trim();
    if (!text) continue;
    if (/^[\/\u00b7]/.test(text) || /[\/\u00b7]\s*$/.test(text)) {
      if (!/^https?:/.test(text)) issues.push({ code: 'rendered_stray_separator', detail: 'p' + (row.page + 1) + ': ' + text.slice(0, 50) });
    }
    if (/^[a-dA-D]\)\s*$/.test(text)) issues.push({ code: 'rendered_bare_letter', detail: 'p' + (row.page + 1) + ': ' + text.slice(0, 30) });
    const arabic = (text.match(/[\u0600-\u06FF]/g) || []).length;
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    if (arabic > 0 && latin > 0 && arabic >= latin * 2) issues.push({ code: 'latin_in_arabic_line', detail: 'p' + (row.page + 1) + ': ' + text.slice(0, 50) });
    if (/^complete the dialogue/i.test(text)) dialogueLabels += 1;
    const key = row.page + '|' + text;
    seen[key] = (seen[key] || 0) + 1;
    if (seen[key] === 2 && text.length > 6 && /[\u0600-\u06FF]/.test(text)) issues.push({ code: 'rendered_duplicate_line', detail: 'p' + (row.page + 1) + ': ' + text.slice(0, 40) });
  }
  if (dialogueLabels > 1) issues.push({ code: 'dialogue_fragments', detail: dialogueLabels + ' labelled fragments' });
  return issues;
}

async function produceOrderFull(order: any, opts: { dry?: boolean } = {}): Promise<any> {
  const orderId = Number((order && order.id) || 0);
  const mediaId = String((order && order.media_id) || '');
  const url = String((order && order.source_url) || '');
  const textSource = String((order && order.__text) || '');
  const sources: any[] = mediaId
    ? mediaId.split(',').map((id) => ({ media_id: String(id).trim() })).filter((s) => s.media_id.length > 0)
    : (url
      ? url.split('|').map((u) => String(u).trim()).filter((one) => one.length > 0).map((one) => (one.startsWith('drive:') ? { drive_id: one.slice(6) } : { url: one }))
      : [{ text: textSource }]);
  const merged: any = { title: '', subtitle: '', vocabulary: [] as any[], groups: [] as any[], answers: [] as string[], slogans: [] as string[], grammar: { title: '', explanation: '', examples: [] as string[] }, illustration: '' };
  let failed = 0;
  let seenTotal = 0;
  for (const one of sources) {
    try {
      const parts = await fullFromSourceParts(one);
      for (const part of parts) {
        seenTotal += Number((part.seen && part.seen.numbered) || 0);
        merged.__extracted = Number(merged.__extracted || 0) + countItems(part);
        if (!merged.__srcHash && (parts as any).__srcHash) merged.__srcHash = String((parts as any).__srcHash);
        if (!Array.isArray(merged.__pageItems)) merged.__pageItems = [];
        merged.__pageItems.push(countItems(part));
        if (!Array.isArray(merged.__pageQuality)) merged.__pageQuality = [];
        merged.__pageQuality.push((part as any)._q || { items: countItems(part), words: Array.isArray(part.vocabulary) ? part.vocabulary.length : 0 });
        if (!merged.title && part.title) merged.title = part.title;
        if (!merged.subtitle && part.subtitle) merged.subtitle = part.subtitle;
        if (!merged.grammar.explanation && part.grammar && part.grammar.explanation) merged.grammar = part.grammar;
        if (!merged.illustration && part.illustration) merged.illustration = part.illustration;
        if (part.passage && String(part.passage).trim().length > 40) {
          if (!Array.isArray(merged.__passages)) merged.__passages = [];
          const pv = String(part.passage).replace(/\s+/g, ' ').trim();
          if (!merged.__passages.some((x: string) => x.slice(0, 80) === pv.slice(0, 80))) merged.__passages.push(pv.slice(0, 1400));
        }
        for (const v of part.vocabulary) { if (!merged.vocabulary.some((x: any) => x.en.toLowerCase() === v.en.toLowerCase())) merged.vocabulary.push(v); }
        const stripNumbering = (rawItem: any): string => {
          let s = String(rawItem || '').trim();
          s = s.replace(/^\(?\d{1,3}\)?\s*[\.\)\-:]\s*/, '');
          s = s.replace(/^\(\d{1,3}\)\s*/, '');
          return s.trim();
        };
        const looksStray = (rawItem: any): boolean => {
          const s = String(rawItem || '').trim();
          if (!s) return true;
          const afterSpeaker = s.replace(/^[^:]{1,16}:\s*/, '');
          if (afterSpeaker !== s && /^\(?\d{1,2}\)?/.test(afterSpeaker)) return true;
          if (/^\(?\d{1,2}\)?[\s.]/.test(s) && !/[.?!]\s*$/.test(s)) return true;
          if (s.includes('?') || s.includes('_')) return false;
          return s.split(/\s+/).filter(Boolean).length < 4;
        };
        for (const g of part.groups) {
          if (!Array.isArray(merged.__dropped)) merged.__dropped = [];
          const mapped = (g.items || [])
            .map((it: any) => ({ text: stripNumbering(it && it.text !== undefined ? it.text : it), answer: String((it && it.answer) || '').replace(/^[\s/\u00b7|]+|[\s/\u00b7|]+$/g, '') }));
          for (const it of mapped) {
            if (looksStray(it.text)) merged.__dropped.push({ why: 'stray', text: String(it.text || '').slice(0, 70) });
          }
          const cleanItems = mapped.filter((it: any) => !looksStray(it.text));
          if (!cleanItems.length) continue;
          const existing = merged.groups.find((x: any) => x.type === g.type);
          if (existing) {
            for (const it of cleanItems) {
              if (!existing.items.some((x: any) => x.text.toLowerCase() === it.text.toLowerCase())) existing.items.push(it);
              else merged.__dropped.push({ why: 'duplicate', text: it.text.slice(0, 70) });
            }
          } else merged.groups.push({ type: g.type, items: cleanItems.slice() });
        }
        for (const s of part.slogans) { const t = String(s || '').replace(/\s+/g, ' ').trim(); if (t && !merged.slogans.some((x: string) => String(x).replace(/\s+/g, ' ').trim() === t)) merged.slogans.push(t); }
      }
    
    } catch (problem) {
      failed += 1;
      console.error('full source failed', String(problem).slice(0, 140));
    }
  }
  const totalItems = merged.groups.reduce((sum: number, g: any) => sum + g.items.length, 0);
  const extractedItems = Number((merged as any).__extracted || 0);
  const pageItems: number[] = Array.isArray((merged as any).__pageItems) ? (merged as any).__pageItems : [];
  const allItemsFlat = merged.groups.reduce((acc: any[], g: any) => acc.concat(g.items), [] as any[]);
  const missingAnswers = allItemsFlat.filter((it: any) => !String(it.answer || '').trim()).length;
  if (!totalItems && !merged.vocabulary.length) throw new Error(sources.length > 1 ? 'photos_unreadable' : 'source_unreadable');
  if (!merged.slogans.length) merged.slogans = ['اعمل بجد واحلم', 'حلمك هتحققه'];
  if (!merged.title) merged.title = 'مذكرة';

  const illustration: any = null; // قرار: مفيش صور AI، دايجرامات متجهية بس

  // فلترة نهائية: أي عنصر ناقص (فيه ترقيم داخلي ومش مكتمل) بيتشال قبل الرسم والـgate
  const isHalfItem = (raw: any): boolean => {
    const t = String((raw && raw.text) || raw || '').trim();
    if (!t) return true;
    if (/\(\d{1,2}\)/.test(t) && !/[.?!]\s*$/.test(t)) return true;
    const speakers = (t.match(/[A-Z][a-z]{2,}\s*:/g) || []).length;
    if (speakers > 0) {
      const gaps = (t.match(/\(\d{1,2}\)/g) || []).length;
      if (speakers < 2 || gaps < 2) return true;
    }
    return false;
  };
  const fixAnswer = (raw: any): string => {
    const it: any = raw || {};
    const ans = String(it.answer || '').replace(/^[\s/\u00b7|]+|[\s/\u00b7|]+$/g, '').trim().replace(/^\(?\s*[a-dA-D]\s*\)?\s*[\.\)\-\u2013:]\s*/, '').trim();
    if (!/^[a-dA-D]$/.test(ans)) return ans;
    const text = String(it.text || '');
    const parts = text.split(/[\(\s][a-dA-D]\s*[\.\)\-]\s*/).map((x) => x.trim()).filter((x) => x.length > 0);
    if (parts.length >= 3) {
      const idx = ans.toLowerCase().charCodeAt(0) - 97;
      const pick = parts[idx + 1];
      if (pick) return pick.replace(/[)\s]+$/, '').trim();
    }
    return '';
  };
  merged.groups = merged.groups
    .map((g: any) => ({
      type: g.type,
      items: (g.items || [])
        .filter((it: any) => !isHalfItem(it))
        .map((it: any) => ({ text: it.text, answer: fixAnswer(it) }))
        .filter((it: any) => String(it.answer || '').trim().length > 0),
    }))
    .filter((g: any) => g.items.length > 0);
  const vocabCount = Array.isArray(merged.vocabulary) ? merged.vocabulary.length : 0;
  const spec: any = { title: merged.title, subtitle: merged.subtitle, vocabulary: merged.vocabulary, grammar: merged.grammar, illustration, groups: merged.groups, answers: merged.answers, slogans: merged.slogans, passages: (Array.isArray(merged.__passages) ? merged.__passages : []).slice(0, 2) };
  const watermark = await logoPng();
  let built: any = await buildFullBookletPdf(spec, { watermark, layoutScale: 1 });
  const printedCount = totalItems;
  const thinReason = printedCount < 15 ? 'items_too_few' : (vocabCount > 0 && vocabCount < 8 ? 'vocab_too_few' : '');
  if (thinReason) {
    console.error('CONTENT_GUARD: ' + thinReason + ' printed=' + printedCount + ' words=' + vocabCount);
    return { ok: false, dry: opts.dry === true, order_id: orderId, error: thinReason, items: printedCount, words: vocabCount, page_quality: (merged as any).__pageQuality || [], summary: { printed_items: printedCount, vocabulary: vocabCount, extracted_items: Number((merged as any).__extracted || 0), cache_hit: cacheStats.hit, cache_miss: cacheStats.miss } };
  }
  let chosenScale = 1;
  const trials: { scale: number; pages: number; counts: number[]; minFill: number }[] = [];
  const fillOf = (b: any) => {
    const raw: number[] = (b && b.itemCounts ? b.itemCounts : []) as number[];
    const total = Number((b && b.pages) || raw.length || 0);
    const counts: number[] = [];
    for (let i = 0; i < total; i += 1) counts.push(Number(raw[i] || 0));
    const last = counts.length ? counts[counts.length - 1] : 0;
    let firstItem = counts.findIndex((n) => n > 0);
    if (firstItem < 0) firstItem = 0;
    const body = counts.slice(firstItem);
    const minFill = body.length ? Math.min(...body) : 0;
    return { counts, minFill, last };
  };
  const base = fillOf(built);
  trials.push({ scale: 1, pages: built.pages, counts: base.counts, minFill: base.minFill });
  if (base.last > 0 && base.last < 3) {
    try {
      const alt: any = await buildFullBookletPdf(spec, { watermark, layoutScale: 1.25 });
      const altFill = fillOf(alt);
      trials.push({ scale: 1.25, pages: alt.pages, counts: altFill.counts, minFill: altFill.minFill });
      if (alt.pages <= built.pages + 1 && (altFill.last > base.last || altFill.minFill > base.minFill)) { built = alt; chosenScale = 1.25; }
    } catch (problem) { console.error('layout retry failed ' + String(problem).slice(0, 120)); }
  }
  const gate = validateBooklet({ groups: built.sections, vocabulary: spec.vocabulary }, { stickerPages: built.stickers, arabicLines: built.arabicLines }).concat(validateRendered(built.drawn, built.pages));
  if (gate.length) console.error('GATE: ' + JSON.stringify(gate).slice(0, 600));
  if (gate.length && opts.dry !== true) throw new Error('gate_failed: ' + gate.map((g) => g.code).join(','));
  // نسخة المدرس بس هي اللي فيها الإجابات، وبس لو كل سؤال معاه إجابته من نفس القراءة
  const printedGaps: number[] = Array.isArray((built as any).answerGaps) ? (built as any).answerGaps : [];
  const canKey = totalItems > 0 && missingAnswers === 0 && printedGaps.length === 0;
  const wantTeacher = opts.dry === true ? Boolean(order && order.__wantTeacher === true) : true;
  const teacher = canKey && wantTeacher ? await buildFullBookletPdf({ ...spec, title: spec.title + ' — نسخة المدرس' }, { watermark, withKey: true, layoutScale: chosenScale }) : null;
  // مفيش نسخة مدرس بمفتاح فيه خرم: لو فيه سؤال مطبوع من غير إجابة، الطالب بياخد النسخة العادية والخط بيقول كده صريح
  if (wantTeacher && !canKey && opts.dry !== true) {
    try {
      await sendText(OWNER, printedGaps.length
        ? 'المذكرة جاهزة، بس نسخة المدرس مش هتطلع النهاردة: فيه أسئلة مطبوعة من غير إجابات في المصدر (أرقام: ' + printedGaps.slice(0, 8).join('، ') + ').'
        : 'المذكرة جاهزة، بس نسخة المدرس مش هتطلع النهاردة: مش كل سؤال معاه إجابته من المصدر.');
    } catch (_problem) { /* ignore */ }
  }
  const safeTitle = String(spec.title).replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'مذكرة';
  const fileName = safeTitle + ' - Mr Mohamed Salah.pdf';
  const teacherName = safeTitle + ' - نسخة المدرس - Mr Mohamed Salah.pdf';
  const gateSummary = { pass: gate.length === 0, issues: gate.slice(0, 12) };
  const summary = { vocabulary: merged.vocabulary.length, questions: totalItems, groups: merged.groups.length, answers: allItemsFlat.length - missingAnswers, missing_answers: missingAnswers, key: canKey, seen_numbered: seenTotal, slogans: merged.slogans.length, illustrated: Boolean(illustration), failed_sources: failed, dropped_incomplete: typeof droppedItems === 'number' ? droppedItems : 0, cache_hit: cacheStats.hit, cache_miss: cacheStats.miss, extracted_items: extractedItems, printed_items: totalItems, drawn_items: (Array.isArray((built as any).itemCounts) ? (built as any).itemCounts.reduce((a3: number, b3: any) => a3 + Number(b3 || 0), 0) : 0), key_gaps: printedGaps.slice(0, 12), open_items: (Array.isArray((built as any).openItems) ? (built as any).openItems.length : 0), per_page: pageItems, source_hash: String((merged as any).__srcHash || ''), dropped_list: ((Array.isArray((merged as any).__dropped) ? (merged as any).__dropped : []) as any[]).concat(((built as any).orphanPassage || []).map((t: string) => ({ why: 'orphan_passage', text: t }))).slice(0, 12), page_quality: (merged as any).__pageQuality || [], passages: { found: (Array.isArray((merged as any).__passages) ? (merged as any).__passages.length : 0), used: Number((built as any).passagesUsed || 0) }, layout: { scale: chosenScale, page_items: trials.map((t) => ({ scale: t.scale, pages: t.pages, min: t.minFill })) } };
  if (opts.dry === true) {
    const withB64 = (order && order.__noB64 === true) ? false : true;
    return { ok: true, dry: true, order_id: orderId, title: spec.title, fileName, teacherName: teacher ? teacherName : null, pages: built.pages, bytes: built.bytes.length, teacher: teacher ? { pages: teacher.pages, bytes: teacher.bytes.length, b64: withB64 ? b64Of(teacher.bytes) : null } : null, summary, gate: gateSummary, b64: withB64 ? b64Of(built.bytes) : null };
  }
  const caption = 'اتفضل يا مستر، ' + spec.title + ' — ' + merged.vocabulary.length + ' كلمة و' + totalItems + ' سؤال.';
  const messageId = await sendDocument(OWNER, fileName, 'application/pdf', built.bytes, caption);
  if (teacher) {
    try { await sendDocument(OWNER, teacherName, 'application/pdf', teacher.bytes, 'ونسخة المدرس بالإجابات.'); } catch (problem) { console.error('teacher send failed', String(problem)); }
  }
  if (!messageId) throw new Error('delivery_failed: no WhatsApp message id');
  try { await rest('wa_orders?id=eq.' + orderId, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'done', notes: 'full: ' + JSON.stringify(summary).slice(0, 200), result_url: 'wa:' + messageId }) }); } catch (_problem) { /* ignore */ }
  return { ok: true, sent: true, order_id: orderId, message_id: messageId, pages: built.pages, summary };
}

async function produceOrder(order: any, opts: { dry?: boolean } = {}): Promise<any> {
  const orderId = Number(order && order.id ? order.id : 0);
  const text = String((order && order.request_text) || '');
  const mediaId = String((order && order.media_id) || '');
  const url = String((order && order.source_url) || '');
  const kind = String((order && order.kind) || 'booklet');
  const textSource = String((order && order.__text) || '');
  if (!mediaId && !url && !textSource) return { ok: false, order_id: orderId, reason: 'no_source' };
  const sources: any[] = mediaId
    ? mediaId.split(',').map((id) => ({ media_id: String(id).trim() })).filter((s) => s.media_id.length > 0)
    : (url
      ? url.split('|').map((one) => String(one).trim()).filter((one) => one.length > 0).map((one) => ({ url: one }))
      : [{ text: textSource }]);
  const merged = { title: '', questions: [] as string[], answers: [] as string[], countNote: '', failed: 0 };
  for (const one of sources) {
    try {
      const part = await extractBooklet(one);
      if (!merged.title) merged.title = part.title;
      merged.questions = merged.questions.concat(part.questions);
      merged.answers = merged.answers.concat(part.answers);
      if (part.countNote) merged.countNote = part.countNote;
    } catch (problem) {
      merged.failed += 1;
      console.error('source part failed', String(problem).slice(0, 120));
    }
  }
  if (!merged.questions.length) throw new Error(sources.length > 1 ? 'photos_unreadable' : 'source_unreadable');
  if (merged.failed > 0) merged.countNote = (merged.countNote ? merged.countNote + '، ' : '') + 'مقدرتش أقرأ ' + merged.failed + ' صورة من ' + sources.length;
  const extracted = { title: merged.title, questions: merged.questions, answers: merged.answers, chars: 0, countNote: merged.countNote };
  const title = extracted.title || (kind === 'exam' ? 'امتحان' : 'ورقة أسئلة');
  const built = await buildBookletPdf({ title, questions: extracted.questions });
  const hasAnswers = (extracted.answers || []).some((a: string) => String(a || '').trim().length > 0);
  const teacher = hasAnswers ? await buildBookletPdf({ title: title + ' — نسخة المدرس', questions: extracted.questions, answers: extracted.answers }) : null;
  const safeTitle = String(title || '').replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'ورقة أسئلة';
  const fileName = safeTitle + ' - Mr Mohamed Salah.pdf';
  const teacherName = safeTitle + ' - نسخة المدرس - Mr Mohamed Salah.pdf';
  if (opts.dry === true) {
    return { ok: true, dry: true, order_id: orderId, questions: extracted.questions.length, pages: built.pages, bytes: built.bytes.length, font: built.fontUrl.split('/').pop(), logo: built.logo, title, fileName, teacherName: teacher ? teacherName : null, countNote: extracted.countNote || '', answers: (extracted.answers || []).length, teacher: teacher ? { pages: teacher.pages, bytes: teacher.bytes.length, b64: b64Of(teacher.bytes) } : null, b64: b64Of(built.bytes) };
  }
  if (!(opts as any).rebuilt) {
    try {
      const fresh: any = await rest('wa_orders?id=eq.' + orderId + '&select=media_id&limit=1');
      const nowMedia = String((fresh && fresh[0] && fresh[0].media_id) || '');
      if (orderId && nowMedia && nowMedia !== String(order.media_id || '')) {
        const full: any = await rest('wa_orders?id=eq.' + orderId + '&select=*&limit=1');
        if (full && full[0]) return await produceOrder(full[0], { ...(opts as any), rebuilt: true });
      }
    } catch (problem) { console.error('media recheck failed', String(problem)); }
  }
  const caption = 'اتفضل يا مستر، ' + title + ' (' + arNum(extracted.questions.length) + ' سؤال) — جاهز للطباعة.' + (extracted.countNote ? ' ملاحظة: ' + extracted.countNote + '.' : '');
  const messageId = await sendDocument(OWNER, fileName, 'application/pdf', built.bytes, caption);
  if (teacher) {
    try {
      await sendDocument(OWNER, teacherName, 'application/pdf', teacher.bytes, 'ونسخة المدرس بالإجابات.');
    } catch (problem) { console.error('teacher copy send failed', String(problem)); }
  }
  const notes = 'generated: ' + extracted.questions.length + 'q / ' + built.pages + 'p / ' + built.bytes.length + 'b' + (teacher ? ' +teacher' : '');
  if (!messageId) throw new Error('delivery_failed: no WhatsApp message id');
  try { await rest('wa_orders?id=eq.' + orderId, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'done', notes, result_url: 'wa:' + messageId }) }); } catch (problem) { console.error('order patch failed', String(problem)); }
  return { ok: true, sent: true, order_id: orderId, message_id: messageId, questions: extracted.questions.length, pages: built.pages, bytes: built.bytes.length };
}
async function appendPhotoToOpenOrder(wa: string, row: any): Promise<number> {
  const freshMedia = mediaIdOfRow(row);
  if (!freshMedia) return 0;
  try {
    const recent: any = await rest('wa_orders?from_number=eq.' + encodeURIComponent(wa) + '&status=in.(new,building)&order=created_at.desc&limit=1');
    const existing = recent && recent[0];
    if (!existing) return 0;
    const created = Date.parse(String(existing.created_at || ''));
    if (!Number.isFinite(created) || Date.now() - created > 15 * 60 * 1000) return 0;
    const ids = String(existing.media_id || '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
    if (ids.includes(freshMedia)) return Number(existing.id);
    ids.push(freshMedia);
    await rest('wa_orders?id=eq.' + existing.id + '&status=eq.new', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ media_id: ids.join(',') }) });
    return Number(existing.id);
  } catch (problem) {
    console.error('append photo failed', String(problem));
    return 0;
  }
}

// ---------- حراسة الطلبات المعلقة: طلب قعد في building أكتر من ١٠ دقايق ----------
const DESK_BIG_LINE = 'الملف كبير، هجهزه وأبعتهولك.';
const STUCK_MS = 10 * 60 * 1000;
const STUCK_MARK = 'stuck_swept';
const SWEEP_TEST_MARK = 'sweep test';
const SWEEP_TEST_LINE = 'اختبار من المساعد: نظام متابعة الطلبات شغال، مفيش أي مذكرة وراه. متقلقش.';
async function sweepStuckOrders(opts: { dry?: boolean } = {}): Promise<any> {
  const dry = opts.dry === true;
  let rows: any[] = [];
  try {
    rows = await rest('wa_orders?status=eq.building&select=*&order=created_at.asc&limit=25');
  } catch (problem) {
    return { ok: false, error: String((problem as Error)?.message || problem).slice(0, 200) };
  }
  const now = Date.now();
  const out: any[] = [];
  for (const row of rows || []) {
    const created = Date.parse(String((row && row.created_at) || ''));
    if (!Number.isFinite(created)) continue;
    const ageMin = Math.round((now - created) / 60000);
    if (now - created < STUCK_MS) continue;
    const notes = String((row && row.notes) || '');
    if (notes.indexOf(STUCK_MARK) >= 0) continue;
    const from = String((row && row.from_number) || '').replace(/[^\d]/g, '');
    const owner = Boolean(OWNER) && from === OWNER;
    const plan: Record<string, unknown> = { id: Number(row.id) || 0, age_min: ageMin, from_owner: owner, would_send: owner };
    if (dry) { out.push(plan); continue; }
    let messageId = '';
    if (owner) {
      const isTest = (String((row && row.request_text) || '') + ' ' + notes).toLowerCase().indexOf(SWEEP_TEST_MARK) >= 0;
      try { messageId = await sendText(OWNER, isTest ? SWEEP_TEST_LINE : DESK_BIG_LINE); } catch (problem) { console.error('sweep send failed ' + String(problem).slice(0, 120)); }
    }
    try {
      await rest('wa_orders?id=eq.' + Number(row.id) + '&status=eq.building', {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'new', notes: (STUCK_MARK + ' ' + new Date().toISOString() + ' age=' + ageMin + 'm').slice(0, 300) }),
      });
    } catch (problem) { console.error('sweep reset failed ' + String(problem).slice(0, 120)); }
    out.push({ ...plan, message_id: messageId || null });
  }
  return { ok: true, dry, checked: (rows || []).length, swept: out.length, orders: out };
}
const sweepInBackground = (tag: string) => {
  const job = sweepStuckOrders({}).then((result) => {
    if (result && result.swept) console.log('sweep ' + tag + ': ' + JSON.stringify(result.orders));
  }).catch((problem) => console.error('sweep ' + tag + ' failed ' + String(problem).slice(0, 120)));
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(job); } catch (_problem) { /* ignore */ }
};

async function produceOrderSafe(orderId: number): Promise<void> {
  try {
    await new Promise((resolve) => setTimeout(resolve, 25000));
    const claim: any = await rest('wa_orders?id=eq.' + orderId + '&status=eq.new', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'building' }) });
    if (!claim || !claim.length) return;
    const order = claim[0];
    await produceOrder(order);
  } catch (problem) {
    const reason = String((problem as Error)?.message || problem);
    console.error('produceOrderSafe failed', reason);
    // الطلب يفضل مفتوح (new) عشان يتعاد لوحده، مش failed
    try { await rest('wa_orders?id=eq.' + orderId, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'new', notes: reason.slice(0, 300) }) }); } catch (_problem) { /* ignore */ }
    try {
      const photoFail = reason.includes('photos_unreadable') || reason.includes('source_unreadable') || reason.includes('no_questions_found') || reason.includes('no_gaps_found');
      const msg = photoFail
        ? 'معلش يا مستر، الصورة مش واضحة عندي ومقدرتش أقرأ الأسئلة منها. ابعتها تاني بإضاءة أحسن وبشكل مستقيم (أو PDF) وأنا أعملك المذكرة على طول.'
        : 'الملف كبير، هجهزه وأبعتهولك.';
      await sendText(OWNER, msg);
    } catch (_problem) { /* ignore */ }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'GET') { sweepInBackground('get'); return json({ ok: true, service: 'wa-bot' }); }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const auth = req.headers.get('authorization') || '';
  const botKey = req.headers.get('x-bot-key') || '';
  const authorized = (Boolean(SB_KEY) && auth === `Bearer ${SB_KEY}`) || (Boolean(BOT_KEY) && botKey === BOT_KEY);
  if (!authorized) return json({ error: 'unauthorized' }, 401);
  if (!SB_URL || !SB_KEY || !TOKEN || !PHONE_ID || !GEMINI_API_KEY) return json({ ok: false, error: 'not_configured' }, 500);

  const body: any = await req.json().catch(() => ({}));
  DRY_RUN = body.dry === true;
  const started = Date.now();
  const T: Record<string, number> = {};
  const mark = (k: string, from: number) => { T[k] = Date.now() - from; };
  if (body.debug === 'geminitts') {
    try {
      const clip = await geminiSpeech(String(body.text || 'أهلاً يا مستر محمد، أنا المساعد بتاعك على الخط.'));
      return json({ ok: true, provider: clip.provider, mime: clip.mime, bytes: clip.bytes.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'voice') {
    try {
      const voiceId = String(body.voice || ELEVEN_VOICE || 'onwK4e9ZLuTAKqWW03F9');
      const line = String(body.text || 'أهلاً يا مستر محمد، أنا المساعد بتاعك على الخط. تحت أمرك في أي وقت، اسألني في أي حاجة تخص الشغل أو المنهج وأنا معاك.');
      if (body.label) await sendText(OWNER, String(body.label));
      const clip = body.engine === 'gemini' ? await geminiSpeech(line, String(body.voice || GEMINI_TTS_VOICE))
        : body.engine === 'eleven' ? await elevenSpeech(line, voiceId)
        : body.engine === 'google' ? await googleSpeech(line)
        : await edgeSpeech(line, String(body.voice || EDGE_VOICE));
      const id = await sendAudio(OWNER, clip);
      return json({ ok: true, voice: voiceId, bytes: clip.bytes.length, message_id: id });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'ogg2') {
    const t0 = Date.now();
    try {
      const mod: any = await import('https://esm.sh/opusscript@0.0.7');
      const Enc = mod.default || mod;
      const enc = new Enc(24000, 1, 2049);
      const pcm = new Int16Array(24000);
      for (let i = 0; i < pcm.length; i += 1) pcm[i] = Math.round(Math.sin(i / 20) * 8000);
      const packets: number[] = [];
      for (let i = 0; i + 480 <= pcm.length; i += 480) packets.push(enc.encode(pcm.subarray(i, i + 480), 480).length);
      enc.delete();
      return json({ ok: true, packets: packets.length, first: packets[0], ms: Date.now() - t0 });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300), ms: Date.now() - t0 });
    }
  }
  if (body.debug === 'ogg') {
    const t0 = Date.now();
    try {
      const clip = await geminiSpeech(String(body.text || 'اختبار الفويس النوت المصري'), String(body.voice || GEMINI_TTS_VOICE));
      const id = body.dry ? '' : await sendAudio(OWNER, clip);
      return json({ ok: true, provider: clip.provider, mime: clip.mime, bytes: clip.bytes.length, message_id: id, ms: Date.now() - t0 });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400), ms: Date.now() - t0 });
    }
  }
  if (body.debug === 'avatar') {
    const opts: Array<{ caption: string; prompt: string; seed?: number }> = Array.isArray(body.options) && body.options.length
      ? body.options
      : [
        { caption: '١) أحمر نضيف', prompt: 'Minimal flat logo avatar, bold white monogram letters MS on a deep red background, clean geometric sans-serif, centered, high contrast, professional education brand, no face, no photo' },
        { caption: '٢) مساعد ودود', prompt: 'Friendly cartoon assistant mascot avatar, simple rounded robot character with red accents, warm smile, flat vector style, soft shapes, deep red background, not a real person, no text' },
        { caption: '٣) قبعة تخرج وكتاب', prompt: 'Minimal emblem avatar, white line art of a graduation cap above an open book on a deep red background, flat clean design, centered, no face, no text' },
      ];
    const sent: any[] = [];
    for (const opt of opts) {
      const started = Date.now();
      try {
        const picture = await makeImage(String(opt.prompt), opt.seed);
        const id = await sendImage(OWNER, picture, String(opt.caption));
        sent.push({ caption: opt.caption, seed: opt.seed || null, ok: true, message_id: id, mime: picture.mime, bytes: picture.bytes.length, ms: Date.now() - started });
      } catch (problem) {
        sent.push({ caption: opt.caption, ok: false, error: String((problem as Error)?.message || problem).slice(0, 200) });
      }
      await new Promise((r) => setTimeout(r, 900));
    }
    return json({ ok: sent.every((item) => item.ok), count: sent.length, sent });
  }
  if (body.debug === 'relaytest') {
    const mediaId = String(body.media_id || '');
    if (!mediaId) return json({ ok: false, error: 'media_id_required' });
    const steps: any[] = [];
    try {
      const metaRes = await fetch(GRAPH + '/' + encodeURIComponent(mediaId), { headers: { authorization: 'Bearer ' + TOKEN } });
      const meta: any = await metaRes.json().catch(() => ({}));
      steps.push({ step: 'meta', status: metaRes.status, hasUrl: Boolean(meta.url), size: meta.file_size || null, mime: meta.mime_type || null });
      if (!metaRes.ok || !meta.url) return json({ ok: false, steps, meta: JSON.stringify(meta).slice(0, 300) });
      const t0 = Date.now();
      const fileRes = await fetch(String(meta.url), { headers: { authorization: 'Bearer ' + TOKEN } });
      steps.push({ step: 'download', status: fileRes.status, len: fileRes.headers.get('content-length'), hasBody: Boolean(fileRes.body), ms: Date.now() - t0 });
      if (!fileRes.ok || !fileRes.body) return json({ ok: false, steps });
      const path = `in/test-${Date.now()}.pdf`;
      const up = await fetch(SB_URL + '/storage/v1/object/wa-media/' + path, { method: 'POST', headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/pdf', 'x-upsert': 'true' }, body: fileRes.body as any });
      const upText = up.ok ? '' : String(await up.text()).slice(0, 300);
      steps.push({ step: 'upload', status: up.status, error: upText, ms: Date.now() - t0 });
      return json({ ok: up.ok, steps, path });
    } catch (problem) {
      return json({ ok: false, steps, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'uploadtest') {
    const mb = Math.min(Math.max(Number(body.mb || 40), 1), 80);
    const size = mb * 1024 * 1024;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i += 4096) bytes[i] = i & 255;
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', 'application/pdf');
    form.append('file', new Blob([bytes], { type: 'application/pdf' }), `probe-${mb}mb.pdf`);
    const startedAt = Date.now();
    const res = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: form });
    const data: any = await res.json().catch(() => ({}));
    return json({ ok: res.ok, status: res.status, mb, media_id: data.id || null, error: res.ok ? null : JSON.stringify(data).slice(0, 200), ms: Date.now() - startedAt });
  }
  if (body.debug === 'file') {
    const path = String(body.path || '').trim();
    if (!path) {
      try {
        const rows = await rest('wa_media?direction=eq.in&order=id.desc&limit=8&select=id,file_name,mime_type,storage_path,status,created_at');
        return json({ ok: true, recent: rows || [] });
      } catch (problem) { return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 200) }); }
    }
    try {
      const res = await fetch(SB_URL + '/storage/v1/object/sign/wa-media/' + path, {
        method: 'POST',
        headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: Number(body.expires || 3600) }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || !data.signedURL) return json({ ok: false, error: 'sign ' + res.status + ' ' + JSON.stringify(data).slice(0, 200) });
      return json({ ok: true, path, url: SB_URL + '/storage/v1' + String(data.signedURL) });
    } catch (problem) { return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 200) }); }
  }
  if (body.debug === 'cal') {
    const days = String(body.days || '10');
    const at = String(body.at || '');
    const out: Record<string, unknown> = { ok: true, days };
    try {
      const events = await bridge('calendar', { days });
      out.reachable = true;
      out.is_array = Array.isArray(events);
      out.count = Array.isArray(events) ? events.length : null;
      out.raw_head = JSON.stringify(events).slice(0, 1200);
      if (Array.isArray(events)) {
        out.first = events.slice(0, 8).map((ev: any) => ({ title: ev.title, start: ev.start, location: ev.location, day: cairoDate(String(ev.start || '')) }));
        out.today = cairoDate(new Date().toISOString());
        if (at) { out.target_day = targetDate(at); out.target_count = events.filter((ev: any) => cairoDate(String(ev.start || '')) === targetDate(at)).length; }
      }
    } catch (problem) {
      out.reachable = false;
      out.error = String((problem as Error)?.message || problem).slice(0, 400);
      out.bridge_url = BRIDGE.slice(0, 60);
      out.has_key = Boolean(BRIDGE_KEY);
    }
    return json(out);
  }
  if (body.debug === 'jobs') {
    const dryRun = body.dry === true;
    if (body.reset === true) {
      const day = cairoDate(new Date().toISOString());
      await statePut(`job:schedule:${day}`, {});
      await statePut(`job:unpaid:${day}`, {});
      return json({ ok: true, reset: day });
    }
    const ran: string[] = [];
    const out: Record<string, unknown> = {};
    try {
      if (body.schedule === true && await jobDue('schedule', 7, body.force === true)) {
        const day = await scheduleAnswer('النهاردة');
        out.schedule = day;
        if (!dryRun) await sendText(OWNER, 'صباح الخير يا مستر ☀️\n' + day);
        ran.push('schedule');
      }
    } catch (problem) { out.schedule_error = String((problem as Error)?.message || problem).slice(0, 200); }
    try {
      if (await jobDue('unpaid', 10, body.force === true)) {
        const fees = await feesReport();
        out.unpaid = fees;
        if (!dryRun) await sendText(OWNER, fees);
        ran.push('unpaid');
      }
    } catch (problem) { out.unpaid_error = String((problem as Error)?.message || problem).slice(0, 200); }
    return json({ ok: true, dry: dryRun, ran, ...out });
  }
  if (body.debug === 'stuck') {
    // صفوف «received» قديمة = رسالة وصلت ومحاولة الرد عليها ماتت في النص
    const minutes = Math.max(1, Math.min(Number(body.minutes || 5), 720));
    try {
      const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();
      const rows = await rest(`wa_bot_log?decision=eq.received&created_at=lt.${encodeURIComponent(since)}&order=id.desc&limit=20&select=id,inbound_id,inbound_message_id,wa_id,inbound_body,created_at`);
      const list = (rows || []) as any[];
      return json({ ok: true, minutes, count: list.length, stuck: list.map((r) => ({ id: r.id, inbound_id: r.inbound_id, wa: r.wa_id, body: String(r.inbound_body || '').slice(0, 80), at: r.created_at })) });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'orders') {
    const status = String(body.status || 'new');
    const limit = Math.min(Number(body.limit || 20), 50);
    try {
      const rows = await rest(`wa_orders?status=eq.${encodeURIComponent(status)}&order=created_at.asc&limit=${limit}`);
      return json({ ok: true, status, count: (rows || []).length, orders: rows || [] });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'sweep') {
    const apply = body.apply === true && body.dry !== true;
    let seeded: number | null = null;
    if (body.seed === true) {
      const old = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      try {
        const made: any = await rest('wa_orders', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify([{ from_number: String(body.seed_from || 'SIMULATED'), kind: 'booklet', request_text: 'sweep test', status: 'building', notes: 'sweep test seed', created_at: old }]),
        });
        seeded = Number(made && made[0] && made[0].id) || null;
        if (seeded && String((made[0] && made[0].created_at) || '') !== old) {
          try { await rest('wa_orders?id=eq.' + seeded, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ created_at: old }) }); } catch (_problem) { /* ignore */ }
        }
      } catch (problem) {
        return json({ ok: false, error: 'seed_failed', detail: String((problem as Error)?.message || problem).slice(0, 200) });
      }
    }
    const result = await sweepStuckOrders({ dry: !apply });
    let seededAfter: any = null;
    if (seeded) {
      try { const after: any = await rest('wa_orders?id=eq.' + seeded + '&select=id,status,notes,created_at&limit=1'); seededAfter = (after && after[0]) || null; } catch (_problem) { /* ignore */ }
      try { await rest('wa_orders?id=eq.' + seeded, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); } catch (_problem) { /* ignore */ }
    }
    return json({ ok: result.ok !== false, apply, seeded, seeded_after: seededAfter, ...result });
  }
  if (body.debug === 'orderdone') {
    const id = Number(body.id || 0);
    if (!id) return json({ ok: false, error: 'id_required' });
    const patch: Record<string, unknown> = { status: String(body.status || 'done') };
    if (body.result_url) patch.result_url = String(body.result_url);
    if (body.notes) patch.notes = String(body.notes);
    try {
      const rows: any = await rest(`wa_orders?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) });
      return json({ ok: true, order: rows?.[0] || null });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'ordersend') {
    const id = Number(body.id || 0);
    if (!id) return json({ ok: false, error: 'id_required' });
    const fileId = String(body.file_id || '');
    if (!fileId) return json({ ok: false, error: 'file_id_required' });
    try {
      const rows: any = await rest(`wa_orders?id=eq.${id}&select=*&limit=1`);
      const order = rows?.[0];
      if (!order) return json({ ok: false, error: 'order_not_found' });
      const data: any = await bridge('file', { id: fileId });
      const bytes = b64ToBytes(String(data?.b64 || ''));
      const name = String(data?.name || body.name || 'ملف.pdf');
      const mime = String(data?.mime || 'application/pdf');
      if (bytes.length < 1000) return json({ ok: false, error: 'file_too_small' });
      if (body.dry === true) return json({ ok: true, dry: true, would_send: { to: OWNER, name, mime, bytes: bytes.length, order_id: id } });
      const caption = String(body.caption || `اتفضل يا مستر، ${name}`);
      const docId = await sendDocument(OWNER, name, mime, bytes, caption);
      const patch: Record<string, unknown> = { status: 'done', result_url: `https://drive.google.com/file/d/${fileId}` };
      if (body.notes) patch.notes = String(body.notes);
      await rest(`wa_orders?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
      return json({ ok: true, sent: true, message_id: docId, name, order_id: id });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'lib') {
    try {
      const rows: any = await rest('wa_bot_knowledge?topic=like.library:*&select=topic,content&limit=50');
      const out = (rows || []).map((row: any) => {
        const files: any[] = [];
        const re = /-\s+(.+?)\s+\(([^)]*)\)\s+https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/g;
        let m: RegExpExecArray | null;
        const content = String(row.content || '');
        while ((m = re.exec(content))) files.push({ id: m[3], name: m[1].trim(), meta: m[2] || '' });
        return { topic: row.topic, count: files.length, files: files.slice(0, 40) };
      });
      return json({ ok: true, topics: out });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 200) });
    }
  }
  if (body.debug === 'burst') {
    const texts = Array.isArray(body.texts) ? body.texts.map((t: any) => String(t)) : [];
    const simWa = 'SIMULATED';
    const messages: any[] = [];
    let acks = 0;
    for (let i = 0; i < texts.length; i += 1) {
      const simRow = { raw: { image: { id: 'SIM-MEDIA-' + (i + 1) } } };
      const typed = texts[i];
      const prod = productionIntent(typed, simRow);
      let orderId = 0;
      let created = false;
      let ack = false;
      if (prod) {
        const made = await createOrder(simWa, simRow, typed);
        orderId = made.id;
        created = made.created;
        ack = created;
      } else {
        orderId = await appendPhotoToOpenOrder(simWa, simRow);
      }
      if (ack) acks += 1;
      messages.push({ msg: i + 1, production: prod, order_id: orderId, order_created: created, ack_line_sent: ack });
    }
    let cleanup = false;
    try { await rest('wa_orders?from_number=eq.SIMULATED', { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); cleanup = true; } catch (_problem) { /* ignore */ }
    return json({ ok: true, messages, ack_lines: acks, documents_expected: acks > 0 ? 1 : 0, cleaned_up: cleanup });
  }
  if (body.debug === 'intake') {
    const simWa = 'SIMULATED';
    const steps: any[] = [];
    const photos = Number(body.photos || 10);
    for (let i = 1; i <= photos; i += 1) {
      const simRow = { raw: { image: { id: 'SIM-INT-' + i } } };
      const made = await createOrder(simWa, simRow, '');
      steps.push({ step: 'photo' + i, order_id: made.id, created: made.created, has_media: made.hasMedia });
    }
    const typed = String(body.text || 'عايز مذكره جرامر وشرح ورسومات وتدريبات');
    const madeText = await createOrder(simWa, { raw: {} }, typed);
    const buildable = madeText.hasMedia && ['booklet', 'exam'].includes(orderKind(typed));
    steps.push({ step: 'text', order_id: madeText.id, created: madeText.created, has_media: madeText.hasMedia, would_ask_for_source: !madeText.hasMedia, buildable });
    let cleanup = false;
    try { await rest('wa_orders?from_number=eq.SIMULATED', { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); cleanup = true; } catch (_problem) { /* ignore */ }
    return json({ ok: true, steps, cleanup });
  }
  if (body.debug === 'imgtest') {
    try {
      const picture = await makeImage(String(body.prompt || 'a simple blue pencil icon'));
      return json({ ok: true, accepted: true, provider: picture.provider, bytes: picture.bytes.length, mime: picture.mime });
    } catch (problem) {
      return json({ ok: false, accepted: false, error: String((problem as Error)?.message || problem).slice(0, 200) });
    }
  }
  if (body.debug === 'route') {
    const text = String(body.text || '').trim();
    const attached = body.attached === true;
    const fakeRow = attached ? { raw: { image: { id: 'SIMULATED' } } } : null;
    const production = productionIntent(text, fakeRow);
    const imageBranch = IMAGE_EXPLICIT.test(text) && !PROD_NOUNS.test(text) && !production;
    return json({
      ok: true,
      text,
      attached,
      production_order: production,
      image_generation: imageBranch,
      image_complaint: IMAGE_COMPLAINT.test(text),
      action_refused: ACTION_RULE.test(text) && !DRAFT_ASK.test(text),
      kind: orderKind(text),
      source: attached ? 'attachment' : (firstUrl(text) ? 'link' : 'none'),
      would_reply: production
        ? (attached ? 'order_created_and_pdf_generated_from_attachment' : 'order_created_ask_for_source')
        : (imageBranch ? 'image_would_be_attempted_with_content_guard' : 'normal_reply'),
    });
  }
  if (body.debug === 'page') {
    try {
      let bytes: Uint8Array | null = null;
      let mime = 'application/pdf';
      if (body.drive) {
        const data: any = await bridge('file', { id: String(body.drive) });
        bytes = b64ToBytes(String((data && data.b64) || ''));
        mime = String((data && data.mime) || 'application/pdf');
      } else if (body.media) {
        const dl = await downloadWaMedia(String(body.media));
        bytes = dl.bytes; mime = dl.mime;
      }
      if (!bytes) return json({ ok: false, error: 'need drive or media' });
      const chunks = await pdfPageChunks(bytes, mime, 20);
      const idx = Math.max(0, Math.min(chunks.length - 1, Number(body.page || 1) - 1));
      const main = await geminiUnderstandMedia(chunks[idx], /pdf/i.test(mime) ? 'application/pdf' : mime, FULL_PROMPT, 6000);
      const vocabOnly = await geminiUnderstandMedia(chunks[idx], /pdf/i.test(mime) ? 'application/pdf' : mime, 'استخرج جدول المفردات من الصفحة دي بالكامل، كل الأعمدة. رجّع JSON فقط: {"vocabulary":[{"en":"word","ar":"المعنى"}]}.', 3000);
      return json({ ok: true, pages: chunks.length, page: idx + 1, bytes: chunks[idx].length, main: String(main).slice(0, 4000), vocab_only: String(vocabOnly).slice(0, 2000) });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'cache') {
    try {
      let srcHash = String(body.hash || '');
      if (!srcHash) {
        let bytes: Uint8Array | null = null;
        if (body.drive) {
          const data: any = await bridge('file', { id: String(body.drive) });
          bytes = b64ToBytes(String((data && data.b64) || ''));
        } else if (body.media) {
          const dl = await downloadWaMedia(String(body.media));
          bytes = dl.bytes;
        }
        if (!bytes) return json({ ok: false, error: 'need hash, drive or media id' });
        srcHash = (await sha256Hex(bytes)).slice(0, 40);
      }
      const listed: any = await fetch(SB_URL + '/storage/v1/object/list/wa-media', {
        method: 'POST',
        headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ prefix: 'cache/', limit: 1000 }),
      }).then(async (r) => (r.ok ? await r.json() : { error: r.status }));
      const names: string[] = (Array.isArray(listed) ? listed.map((o: any) => String(o.name)) : []).filter((n) => n.startsWith(srcHash));
      if (body.dry === true) return json({ ok: true, dry: true, source_hash: srcHash, found: names });
      const removed: string[] = [];
      for (const name of names) {
        const full = name.startsWith('cache/') ? name : 'cache/' + name;
        const res = await fetch(SB_URL + '/storage/v1/object/wa-media/' + full, {
          method: 'DELETE',
          headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY },
        });
        if (res.ok) removed.push(full);
      }
      return json({ ok: true, source_hash: srcHash, found: names.length, removed: removed.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'pdftest') {
    try {
      const started2 = Date.now();
      const built = await buildBookletPdf({
        title: String(body.title || 'Present Simple — تدريب'),
        subtitle: 'الصف الثالث الإعدادي — الوحدة الأولى',
        questions: [
          'She ______ to school every day. (go / goes / going / gone)',
          'Rewrite: He plays football. (negative)',
          'متى نستخدم المضارع البسيط؟ اشرح بمثالين من عندك.',
        ],
      });
      const probeTitle = String(body.title || 'Present Simple — تدريب');
      return json({ ok: true, ver: 'pdf-41', ms: Date.now() - started2, bytes: built.bytes.length, pages: built.pages, logo: built.logo, font: built.fontUrl, samples: { name: arVisual('محمد صلاح'), title: arVisual(probeTitle), line: arVisual('سؤال ٣- اشرح بمثالين') }, b64: b64Of(built.bytes) });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'orderpdf') {
    try {
      const id = Number(body.id || 0);
      let order: any = null;
      let dry = true;
      if (id) {
        const rows: any = await rest('wa_orders?id=eq.' + id + '&select=*&limit=1');
        order = rows && rows[0];
        if (!order) return json({ ok: false, error: 'order_not_found' });
        // إرسال من هنا مسموح بس لطلب حقيقي جاي من رقمه ولسه new
        const fromOwner = String(order.from_number || '').replace(/[^\d]/g, '') === OWNER;
        dry = !(fromOwner && String(order.status || '') === 'new' && body.dry !== true);
      } else {
        // مصدر حر (تجربة) — dry دايمًا، مفيش إرسال
        const urls = Array.isArray(body.urls) && body.urls.length ? body.urls.map((u: any) => String(u)).join('|') : (body.drive_id ? 'drive:' + String(body.drive_id) : (body.url ? String(body.url) : null));
        order = { id: 0, kind: String(body.kind || 'booklet'), request_text: String(body.text || ''), source_url: urls, media_id: body.media_id || null, __text: body.text ? String(body.text) : null, __wantTeacher: body.teacher === true, __noB64: body.nob64 === true };
        dry = true;
      }
      const useFull = body.full === true || String(order.kind || '') === 'booklet';
      const out = useFull ? await produceOrderFull(order, { dry }) : await produceOrder(order, { dry });
      return json({ ...out, forced_dry: dry && body.dry !== true ? true : undefined });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'ask') {
    const text = String(body.text || '').trim();
    if (!text) return json({ ok: false, error: 'text_required' });
    if (productionIntent(text, body.attached === true ? { raw: { image: { id: 'SIMULATED' } } } : null)) {
      return json({ ok: true, dry: true, decision: 'production_request', model: 'rule:production', reply: 'وصلني الطلب ✅ بس محتاج المصدر: ابعت لي ملف الـPDF أو لينك فيه الأسئلة، وأنا أطلعلك الـPDF على تصميمك.' });
    }
    if (ACTION_RULE.test(text) && !DRAFT_ASK.test(text)) {
      return json({ ok: true, dry: true, decision: 'action_refused', model: 'rule:action', reply: 'مش بنشر ولا بدفع ولا بحجز حاجة من هنا. لو عايز بوست أو حجز، قول لي وأنا أجهزلك المسودة تراجعها وتنشرها بنفسك.' });
    }
    let linkBlock = '';
    const linkUrl = firstUrl(text);
    if (linkUrl) {
      const page = await fetchLinkText(linkUrl);
      if (!page.ok) return json({ ok: true, dry: true, decision: 'link_failed', model: `link:${page.reason}`, reply: 'معلش يا مستر، مش قادر أفتح اللينك ده — ممكن يكون مش شغال أو محتاج تسجيل دخول. ابعت لي المحتوى أو سكرين شوت منه وأنا أرد عليك.' });
      linkBlock = `\n\nمحتوى اللينك اللي بعته (${linkUrl}):\nالعنوان: ${page.title}\n${page.text}`;
    }
    try {
      const built = await buildPrompt(OWNER, 'مستر محمد', text);
      // في وضع الاختبار مفيش صف رسالة محفوظ، فبنحط نص الرسالة في آخر البرومبت زي المسار الحقيقي
      const askPrompt = built.prompt + '\nمحمد: ' + String(text).slice(0, 800) + linkBlock;
      const result = await model(askPrompt, 0.6, true);
      const reply = String(result.text || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
      return json({ ok: true, dry: true, decision: reply ? 'answered' : 'empty', model: result.model, reply });
    } catch (problem) {
      return json({ ok: false, dry: true, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'student') {
    const testWa = String(body.wa || '').replace(/[^\d]/g, '');
    const text = String(body.text || '').trim();
    if (!testWa || (!text && !body.media_id)) return json({ ok: false, error: 'wa_and_text_required' });
    if (testWa !== OWNER) return json({ ok: false, error: 'test_number_must_be_owner', owner: OWNER });
    const mediaId = String(body.media_id || '');
    let typed = text;
    let transcript = '';
    if (mediaId) {
      try { transcript = await transcribe(mediaId); typed = transcript; } catch (problem) {
        return json({ ok: false, error: 'transcribe_failed', detail: String((problem as Error)?.message || problem).slice(0, 200) });
      }
    }
    const fakeRow = { id: 0, waba_id: String(body.waba || '1650722212932033'), message_id: `debug-student-${Date.now()}`, contact_name: String(body.name || 'طالب تجربة'), body: typed, msg_type: mediaId ? 'audio' : 'text' };
    const debugFinish = async (decision: string, extra: Record<string, unknown> = {}) => json({ ok: true, decision, transcript, dry: body.dry === true, ...extra });
    return await studentReply(testWa, fakeRow, typed, debugFinish, '', body.dry === true);
  }
  if (body.debug === 'knowledge') {
    const topic = String(body.topic || '').trim();
    const content = String(body.content || '');
    if (!topic || !content) return json({ ok: false, error: 'topic_and_content_required' });
    try {
      await rest(`wa_bot_knowledge?topic=eq.${encodeURIComponent(topic)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      await rest('wa_bot_knowledge', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([{ topic, keywords: String(body.keywords || topic), content }]) });
      return json({ ok: true, topic, chars: content.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'setname') {
    const wanted = String(body.name || 'Omeer');
    const readNumber = async () => {
      try {
        const r = await fetch(`${GRAPH}/${PHONE_ID}?fields=verified_name,name_status,display_phone_number,quality_rating`, { headers: { authorization: `Bearer ${TOKEN}` } });
        return await r.json().catch(() => ({}));
      } catch (problem) { return { error: String((problem as Error)?.message || problem).slice(0, 200) }; }
    };
    const before = await readNumber();
    if (body.dry === true) return json({ ok: true, dry: true, wanted, before });
    let status = 0;
    let payload: unknown = {};
    try {
      const set = await fetch(`${GRAPH}/${PHONE_ID}?new_display_name=${encodeURIComponent(wanted)}`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` } });
      status = set.status;
      payload = await set.json().catch(() => ({}));
    } catch (problem) {
      return json({ ok: false, wanted, before, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
    const after = await readNumber();
    return json({ ok: status >= 200 && status < 300, wanted, status, response: payload, before, after });
  }
  if (body.debug === 'setavatar') {
    const out: Record<string, unknown> = {};
    const fields = 'about,address,description,email,profile_picture_url,websites,vertical';
    const waba = String(body.waba || '1650722212932033');
    const readProfile = async () => {
      try {
        const r = await fetch(`${GRAPH}/${PHONE_ID}/whatsapp_business_profile?fields=${fields}`, { headers: { authorization: `Bearer ${TOKEN}` } });
        return await r.json().catch(() => ({}));
      } catch (problem) { return { error: String((problem as Error)?.message || problem).slice(0, 200) }; }
    };
    out.before = await readProfile();
    if (body.dry === true) return json({ ok: true, dry: true, ...out });
    try {
      const raw = String(body.b64 || '');
      if (!raw) return json({ ok: false, error: 'no_image' });
      const binary = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
      const mime = String(body.mime || 'image/png');

      let appId = '';
      try {
        const subs = await fetch(`${GRAPH}/${waba}/subscribed_apps`, { headers: { authorization: `Bearer ${TOKEN}` } });
        const subsJson: any = await subs.json().catch(() => ({}));
        const list = Array.isArray(subsJson?.data) ? subsJson.data : [];
        appId = String(list?.[0]?.whatsapp_business_api_data?.id || list?.[0]?.id || '');
        out.subscribed_apps = list.map((item: any) => ({ id: item?.id, api_id: item?.whatsapp_business_api_data?.id }));
      } catch (problem) { out.subs_error = String((problem as Error)?.message || problem).slice(0, 200); }

      let handle = '';
      if (appId) {
        const started = await fetch(`${GRAPH}/${appId}/uploads?file_name=profile.png&file_length=${binary.length}&file_type=${encodeURIComponent(mime)}`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` } });
        const startedJson: any = await started.json().catch(() => ({}));
        out.session_status = started.status;
        out.session = startedJson;
        const sessionId = String(startedJson?.id || '');
        if (sessionId) {
          const put = await fetch(`${GRAPH}/${sessionId}`, {
            method: 'POST',
            headers: { authorization: `OAuth ${TOKEN}`, file_offset: '0', 'content-type': 'application/octet-stream' },
            body: binary,
          });
          const putJson: any = await put.json().catch(() => ({}));
          out.put_status = put.status;
          out.put = putJson;
          handle = String(putJson?.h || '');
        }
      }
      if (!handle) {
        const form = new FormData();
        form.append('messaging_product', 'whatsapp');
        form.append('type', mime);
        form.append('file', new Blob([binary], { type: mime }), 'profile.png');
        const upload = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: form });
        const uploaded: any = await upload.json().catch(() => ({}));
        out.upload_status = upload.status;
        out.upload = uploaded;
        handle = String(uploaded?.id || '');
      }
      if (!handle) return json({ ok: false, error: 'no_handle', ...out });
      const set = await fetch(`${GRAPH}/${PHONE_ID}/whatsapp_business_profile`, {
        method: 'POST',
        headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', profile_picture_handle: handle }),
      });
      out.set_status = set.status;
      out.set = await set.json().catch(() => ({}));
      await new Promise((r) => setTimeout(r, 1500));
      out.after = await readProfile();
      return json({ ok: set.ok, ...out });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300), ...out });
    }
  }
  if (body.debug === 'edge') {
    const startedEdge = Date.now();
    try {
      const clip = await edgeSpeech(String(body.text || 'اختبار الصوت المصري'));
      return json({ ok: true, provider: clip.provider, bytes: clip.bytes.length, ms: Date.now() - startedEdge });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300), ms: Date.now() - startedEdge });
    }
  }
  if (body.debug === 'send') {
    const text = String(body.text || '').slice(0, 3500);
    if (!text) return json({ ok: false, error: 'no_text' });
    try {
      const id = await sendText(OWNER, text);
      return json({ ok: true, message_id: id, chars: text.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 300) });
    }
  }
  if (body.debug === 'evan') {
    try {
      const mod: any = await import('https://cdn.jsdelivr.net/npm/@evan/opus@1.0.3/+esm');
      const keys = Object.keys(mod || {});
      const encoder = await mod.Encoder.create({ channels: 1, sample_rate: 24000, application: 'audio' });
      const samples = new Int16Array(4800);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.round(Math.sin(i / 20) * 8000);
      const packet = encoder.encode(samples.subarray(0, 480));
      return json({ ok: true, keys, packet: packet ? packet.length : 0 });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'key2') {
    try {
      const clip = await geminiSpeech(String(body.text || 'اختبار'), GEMINI_TTS_VOICE, GEMINI_KEY_2);
      return json({ ok: true, provider: clip.provider, mime: clip.mime, bytes: clip.bytes.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 400) });
    }
  }
  if (body.debug === 'tts') {
    try {
      const clip = await speech(String(body.text || 'أهلاً يا مستر محمد، أنا المساعد بتاعك على الخط.'));
      return json({ ok: true, provider: clip.provider, mime: clip.mime, bytes: clip.bytes.length });
    } catch (problem) {
      return json({ ok: false, error: String((problem as Error)?.message || problem).slice(0, 600) });
    }
  }
  let row: any = null;
  try {
    if (body.id) row = (await rest(`wa_messages?id=eq.${Number(body.id)}&select=*&limit=1`))?.[0];
    else if (body.message_id) row = (await rest(`wa_messages?message_id=eq.${encodeURIComponent(String(body.message_id))}&select=*&limit=1`))?.[0];
  } catch (problem) {
    return json({ ok: false, error: String((problem as Error)?.message || problem) }, 500);
  }
  if (!row) return json({ ok: false, error: 'not_found' }, 404);
  if (String(row.msg_type || '').startsWith('status:')) return json({ ok: true, skipped: 'status' });

  const wa = String(row.from_wa_id || '');
  const logRow: Record<string, unknown> = {
    wa_id: wa,
    contact_name: row.contact_name,
    inbound_id: row.id,
    inbound_message_id: row.message_id,
    inbound_body: row.body,
  };
  // بنسجل وصول الرسالة قبل أي شغل، عشان أي سقوط يبان في اللوج وميبقاش سكوت
  const entryLog = async (): Promise<void> => {
    try {
      await rest('wa_bot_log?on_conflict=inbound_message_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify([{ ...logRow, decision: 'received', ms: 0 }]),
      });
    } catch (problem) { console.error('entry log failed', String(problem)); }
  };
  const finish = async (decision: string, extra: Record<string, unknown> = {}) => {
    const payload = { decision, ms: Date.now() - started, ...extra };
    try {
      const patched = await rest(`wa_bot_log?inbound_message_id=eq.${encodeURIComponent(String(row.message_id))}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(payload),
      });
      if (!Array.isArray(patched) || !patched.length) {
        await rest('wa_bot_log?on_conflict=inbound_message_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
          body: JSON.stringify([{ ...logRow, ...payload }]),
        });
      }
    } catch (problem) {
      console.error('log failed', String(problem));
    }
    return json({ ok: true, decision, ...extra });
  };

  // ١) مفيش رد مرتين على نفس الرسالة (ميتا بتعيد الإرسال)
  //    صف "received" معناه محاولة بدأت ومكملتش، فبنكملها بدل ما نسكت
  try {
    const seen = await rest(`wa_bot_log?inbound_message_id=eq.${encodeURIComponent(String(row.message_id))}&select=id,decision&limit=1`);
    const prev = (seen || [])[0];
    if (prev && String(prev.decision || '') !== 'received') return json({ ok: true, skipped: 'already_handled' });
  } catch (problem) { /* لو اللوج وقع، نكمل */ }
  // كلمات السر: ممنوع تدخل الشات أو اللوج أو الموديل
  const PASSWORD_RULE = /(باسوورد|باسورد|كلمة\s*السر|كلمه\s*السر|password|passcode|رمز\s*الدخول|\bpin\b)/i;
  if (PASSWORD_RULE.test(String(row.body || ''))) {
    const safe = '[رسالة فيها كلمة سر — اتمسحت ومتحفظتش]';
    row.body = safe;
    try {
      await rest('wa_messages?id=eq.' + row.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body: safe, media_caption: null, raw: { redacted: true } }) });
    } catch (problem) { console.error('redact failed', String(problem)); }
    const note = 'متبعتش كلمة السر هنا يا مستر — أنا مش بستقبلها ومش بحفظها. دخّلها بنفسك في تطبيق الراوتر أو من الـvault، ولو بعتها هنا امسحها.';
    let pwId = '';
    try { pwId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('password note failed', String(problem)); }
    return await finish('password_refused', { reply_body: note, reply_message_id: pwId, inbound_body: safe });
  }
  await entryLog();

  // ٢) المفتاح: لو مقفول، مفيش أي رد
  sweepInBackground('msg');
  const settings = (await rest('wa_bot_settings?id=eq.1&select=enabled,allowed,students_open&limit=1'))?.[0] || { enabled: true, allowed: OWNER };
  if (settings.enabled === false) {
    try {
      const last = await stateGet('paused_notice');
      const lastAt = Number((last && last.at) || 0);
      if (!lastAt || Date.now() - lastAt > 6 * 60 * 60 * 1000) {
        const note = 'الخط متوقف مؤقتًا يا مستر. مش هرد غير لما يرجع يشتغل تاني.';
        let pausedId = '';
        try { pausedId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('paused note failed', String(problem)); }
        await statePut('paused_notice', { at: Date.now() });
        return await finish('off', { reply_body: note, reply_message_id: pausedId });
      }
    } catch (_problem) { /* ignore */ }
    return await finish('off');
  }

  // ٣) صاحب الخط بس هو اللي بيترد عليه (ناحية الطلبة مقفولة لحد ما يقول)
  const ownerNumbers = String(settings.allowed || OWNER).split(/[,،\s]+/).map((v) => v.replace(/[^\d]/g, '')).filter(Boolean);
  const isOwner = ownerNumbers.includes(wa) || wa === OWNER;
  if (!isOwner && settings.students_open !== true) {
    return await studentGate(wa, row, String(row.body || ''), finish, body.dry === true);
  }
  // ناحية الطلبة مفتوحة بقرار مستر محمد: أي رقم بياخد رد، والحاجات الممنوعة بتتحول له

  // ٤) الرسايل الصوتية بتتفك نص الأول
  let typed = String(row.body || '');
  let transcribed = false;
// wa-media: image/document/video/sticker understood + stored; audio archived then existing transcribe runs unchanged
if (['image','document','video','sticker'].includes(String(row.msg_type))) {
  try { typed = await understandIncomingMedia(row); row.msg_type = 'text'; transcribed = true; try { await rest('wa_messages?id=eq.' + row.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body: typed }) }); } catch (e) { console.error('media body save failed', String(e)); } }
  catch (problem) { console.error('media understand failed', String(problem)); }
}
if (row.msg_type === 'audio' || row.msg_type === 'voice') { try { await archiveIncomingAudio(row); } catch (problem) { console.error('audio archive failed', String(problem)); } }
  if (row.msg_type !== 'text') {
    const mediaId = String(row.media_id || row.raw?.audio?.id || row.raw?.voice?.id || row.raw?.message?.audio?.id || row.raw?.message?.voice?.id || '');
    const voiceType = ['audio', 'voice', 'ptt'].includes(String(row.msg_type));
    if (voiceType && mediaId) {
      for (let attempt = 0; attempt < 2 && !transcribed; attempt += 1) {
        try {
          typed = await transcribe(mediaId);
          transcribed = Boolean(String(typed || '').trim());
        } catch (problem) { console.error('transcribe failed ' + (attempt + 1), String(problem)); }
      }
    }
    if (!transcribed) {
      const note = isOwner
        ? 'معلش يا مستر، الفويس مش واضح عندي. ابعتها تاني أو اكتبها هنا وأنا أرد عليك.'
        : 'وصلتني رسالتك يا بطل، بس مش سامعها كويس. اكتب سؤالك هنا أو ابعت فويس تاني وأنا أرد عليك.';
      let msgId = '';
      try { msgId = await sendText(wa, note); } catch (problem) { console.error('send failed', String(problem)); }
      return await finish('unsupported', { reply_body: note, reply_message_id: msgId });
    }
    try { await rest(`wa_messages?id=eq.${row.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body: typed }) }); } catch (problem) { console.error('transcript save failed', String(problem)); }
  }

  // ٣أ) لينك في الرسالة: بنفتحه ونرد من محتواه، ولو مش مقدرين نقول كده بصراحة بدل ما نرد كأننا قارينه
  const linkUrl = firstUrl(typed);
  let linkBlock = '';
  if (linkUrl) {
    const page = await fetchLinkText(linkUrl);
    if (page.ok) {
      linkBlock = `\n\nمحتوى اللينك اللي بعته (${linkUrl}):\nالعنوان: ${page.title}\n${page.text}`;
    } else {
      const note = isOwner
        ? 'معلش يا مستر، مش قادر أفتح اللينك ده — ممكن يكون مش شغال أو محتاج تسجيل دخول. ابعت لي المحتوى أو سكرين شوت منه وأنا أرد عليك.'
        : 'معلش يا بطل، مش قادر أفتح اللينك ده. اكتبلي السؤال أو ابعتلي سكرين شوت منه وأنا أرد عليك.';
      let linkMsgId = '';
      try { linkMsgId = await sendText(wa, note); } catch (problem) { console.error('link note failed', String(problem)); }
      return await finish('link_failed', { reply_body: note, reply_message_id: linkMsgId, model: `link:${page.reason}`, ...(transcribed ? { inbound_body: typed } : {}) });
    }
  }

  // ٣و) إرسال لحد تاني: بيتجهز الأول وبيستنى موافقته
  if (isOwner) {
    const CONFIRM = /^(ابعت|ابعتها|ابعته|ايوه|أيوه|تمام|موافق|اكد|أكد|ماشي|يلا)/i;
    const short = typed.trim();
    if (short.length <= 25 && CONFIRM.test(short)) {
      const pend: any = await stateGet('pending_send');
      if (pend && pend.to && Date.now() - Number(pend.at || 0) < 45 * 60 * 1000) {
        let sentId = '';
        let ok = true;
        try { sentId = body.dry === true ? 'dry' : await sendText(String(pend.to), String(pend.text)); }
        catch (problem) { ok = false; console.error('pending send failed', String(problem)); }
        await statePut('pending_send', {});
        const note = ok ? 'اتبعتت يا مستر ✅' : 'معلش يا مستر، الإرسال مافيش. جرّب تاني.';
        return await finish(ok ? 'sent_after_approval' : 'send_failed', { reply_body: note, reply_message_id: sentId });
      }
    }
    const phoneHit = typed.match(/(?:\+?20|0)?1[0125]\d{8}/);
    const OUTBOUND = /(ابعت|وصل|كلم|بلغ|راسل)/i;
    if (phoneHit && OUTBOUND.test(typed) && !/ابعتلي|ابعتهولي|وصّلي/i.test(typed)) {
      const digits = phoneHit[0].replace(/[^\d]/g, '');
      const to = digits.startsWith('20') ? digits : '20' + digits.replace(/^0/, '');
      if (to !== OWNER) {
        const cleaned = typed.replace(phoneHit[0], ' ').replace(OUTBOUND, ' ').replace(/\s+/g, ' ').trim();
        let file: { name: string; link: string } | null = null;
        if (/امتحان|مذكرة|ملف|مراجعة|بوكليت|pdf/i.test(cleaned)) {
          const query = cleaned
            .replace(/(ابعت|ابعتها|وصل|كلم|بلغ|راسل|على|علي|عشان|ده|دي|يا|لو|سمحت|لو سمحت)/gi, ' ')
            .split(/\s+/)
            .filter((w) => w.length > 2)
            .join(' ')
            .trim();
          file = await libraryFind(query) || (gradeOf(cleaned) ? await libraryFind('') : null);
        }
        const outText = file ? `${file.name}\n${file.link}` : cleaned;
        if (!outText) {
          const ask = 'أبعتله إيه بالظبط يا مستر؟ اكتب لي الرسالة أو اسم الملف مع الرقم.';
          let askId = '';
          try { askId = body.dry === true ? 'dry' : await sendText(wa, ask); } catch (problem) { console.error('outbound ask failed', String(problem)); }
          return await finish('awaiting_details', { reply_body: ask, reply_message_id: askId });
        }
        await statePut('pending_send', { to, text: outText, at: Date.now(), what: file ? file.name : 'رسالة' });
        const note = `هبعتله على ${to}:\n${outText}\n\nأأكد؟ اكتب "ابعت" وأنا أبعت.`;
        let previewId = '';
        try { previewId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('preview failed', String(problem)); }
        return await finish('awaiting_approval', { reply_body: note, reply_message_id: previewId });
      }
    }
  }

  // ٣ج) طلب إنتاج (مذكرة/بوكلت/تصميم/فيديو): مش شغل الخط — بنقولها بصراحة من غير صورة ولا ادعاء
  const PRODUCTION_ASK = { test: (value: string) => productionIntent(value, row) };
  if (PRODUCTION_ASK.test(typed)) {
    if (isOwner) {
      const made = await createOrder(wa, row, typed);
      const orderId = made.id;
      const createdNow = made.created;
      const hasSource = Boolean(mediaIdOfRow(row) || firstUrl(typed) || made.hasMedia);
      const kind = orderKind(typed);
      const buildable = hasSource && (kind === 'booklet' || kind === 'exam');
      const note = buildable
        ? 'وصلني المصدر ✅ وبجهز الملف دلوقتي وأبعتهولك على نفس الخط لما يخلص.'
        : 'وصلني الطلب ✅ بس محتاج المصدر: ابعت لي ملف الـPDF أو لينك فيه الأسئلة، وأنا أطلعلك الملف على تصميمك.';
      // صورة ضمت لطلب مفتوح: مفيش أي رد، الملف بس لما يخلص
      if (!createdNow) {
        const fromMedia = Boolean(mediaIdOfRow(row));
        if (body.dry !== true && buildable && orderId) {
          const jobMerged = produceOrderSafe(orderId).catch((problem) => console.error('produce job failed', String(problem)));
          try { (globalThis as any).EdgeRuntime?.waitUntil?.(jobMerged); } catch (_problem) { /* job still runs */ }
        }
        if (fromMedia) return await finish('production_request', { reply_body: '', model: `rule:production#merged#${orderId || 0}` });
        let attachId = '';
        try { attachId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('attach ack failed', String(problem)); }
        return await finish('production_request', { reply_body: note, reply_message_id: attachId, model: `rule:production#attached#${orderId || 0}${buildable ? '|pdf' : ''}` });
      }
      let orderMsgId = '';
      try { orderMsgId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('order note failed', String(problem)); }
      if (buildable && orderId && body.dry !== true) {
        const job = produceOrderSafe(orderId).catch((problem) => console.error('produce job failed', String(problem)));
        try { (globalThis as any).EdgeRuntime?.waitUntil?.(job); } catch (_problem) { /* job still runs */ }
      }
      return await finish('production_request', { reply_body: note, reply_message_id: orderMsgId, model: `rule:production#${orderId || 0}${buildable ? '|pdf' : ''}` });
    }
    const note = 'ده شغل مستر محمد نفسه ومش بيتعمل من الخط. كلمه على 01276485386 وهو هيظبطهولك.';
    let productionId = '';
    try { productionId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (problem) { console.error('production note failed', String(problem)); }
    return await finish('production_request', { reply_body: note, reply_message_id: productionId, model: 'rule:production' });
  }

  // ٣د) نشر/شراء/حجز/دفع: ممنوع من الخط — بنرفض ونعرض مسودة يراجعها بنفسه
  const ACTION_ASK = ACTION_RULE;
  if (ACTION_ASK.test(typed) && !DRAFT_ASK.test(typed)) {
    const note = isOwner
      ? 'مش بنشر ولا بدفع ولا بحجز حاجة من هنا. لو عايز بوست أو حجز، قول لي وأنا أجهزلك المسودة تراجعها وتنشرها بنفسك.'
      : 'الحاجات دي مش من شغل الخط. كلم مستر محمد على 01276485386.';
    let actionId = '';
    try { actionId = await sendText(wa, note); } catch (problem) { console.error('action note failed', String(problem)); }
    return await finish('action_refused', { reply_body: note, reply_message_id: actionId, model: 'rule:action' });
  }

  // ٣ب) رد الطالب: مفيش بلوك بالليل، رد قصير بصوت مستر محمد، وأي حاجة ممنوعة أو محتاجة قراره بتتحول له
  if (!isOwner) {
    return await studentReply(wa, row, typed, finish, linkBlock);
  }

  // ٤س) المواعيد والإيميلات: بنرد من البيانات نفسها من غير ما تدخل الموديل
  // wa-media design approval flow (owner only; this point is after owner check and transcription)
if (body.textOnly !== true) {
  const designText = typed.trim();
  if (/^(اعتماد التصميم|اعتمد التصميم|اعتمد|موافق على التصميم)/.test(designText)) return await approveDesign(row, wa, finish);
  if (/^تعديل التصميم/.test(designText)) { try { return await brandedDesign(row, wa, designText.replace(/^تعديل التصميم[:：]?\s*/, ''), finish); } catch (problem) { console.error('design edit failed', String(problem)); } }
  if (/(تصميم|design)/i.test(designText) && /(اعمل|اعملي|صمم|صممي|انشئ|أنشئ|جهز|جهزي|generate|create)/i.test(designText) && !PROD_NOUNS.test(designText)) { try { return await brandedDesign(row, wa, designText, finish); } catch (problem) { console.error('design failed', String(problem)); } }
}
if (body.textOnly !== true && hasAttachmentRow(row) && !productionIntent(typed, row)) {
  const openId = await appendPhotoToOpenOrder(wa, row);
  if (openId) {
    // صور إضافية لنفس الطلب: مفيش أي رد
    if (body.dry !== true) {
      const job = produceOrderSafe(openId).catch((problem) => console.error('append job failed', String(problem)));
      try { (globalThis as any).EdgeRuntime?.waitUntil?.(job); } catch (_problem) { /* job still runs */ }
    }
    return await finish('production_request', { reply_body: '', model: 'rule:production#append#' + openId });
  }
}
const SCHEDULE_ASK = /(مواعيد|ميعاد|مياعيد|جدول|جداول|الجدول|حصة|حصص|الحصص|schedule|calendar|أجندة|اجندة)|((عندي|عندى|عندنا|فيه|فيها|فاضل|باقي)[^.؟!\n]{0,15}(ايه|إيه|ايه\؟|حاجة|حاجه|مواعيد|حصص))/i;
  const MAIL_ASK = /(ايميل|إيميل|ايميلات|إيميلات|جيميل|gmail|email)/i;
  if (body.textOnly !== true && !ACTION_ASK.test(typed) && BRIDGE && BRIDGE_KEY && (SCHEDULE_ASK.test(typed) || MAIL_ASK.test(typed))) {
    try {
      const answer = MAIL_ASK.test(typed) && !SCHEDULE_ASK.test(typed) ? await mailAnswer() : await scheduleAnswer(typed);
      const sentDirect = await replyWithVoice(wa, row, answer);
      return await finish('direct', { reply_body: answer, reply_message_id: sentDirect.textId, ...sentDirect.voice });
    } catch (problem) {
      const reason = String((problem as Error)?.message || problem).slice(0, 200);
      console.error('direct failed', reason);
      if (SCHEDULE_ASK.test(typed)) {
        const note = isOwner ? CAL_DOWN : 'مش قادر أشوف مواعيد مستر محمد دلوقتي يا بطل. كلمه على 01276485386 وهو يأكدلك.';
        let calId = '';
        try { calId = body.dry === true ? 'dry' : await sendText(wa, note); } catch (sendProblem) { console.error('cal note failed', String(sendProblem)); }
        return await finish('calendar_unavailable', { reply_body: note, reply_message_id: calId, error: reason });
      }
    }
  }

  // ٤٠) سؤال عن الفلوس المتأخرة: بنرد من جدول الأقساط في البرنامج
  if (body.textOnly !== true && FEES_ASK.test(typed) && !/دفعت|دفعتلك|هتدفع/i.test(typed)) {
    try {
      const report = await feesReport();
      const sentFees = await replyWithVoice(wa, row, report);
      return await finish('fees', { reply_body: report, reply_message_id: sentFees.textId, ...sentFees.voice });
    } catch (problem) { console.error('fees failed', String(problem)); }
  }

  // ٤أ) سؤال عن المكتبة: بنرد بقايمة الملفات الحقيقية
  if (body.textOnly !== true && LIBRARY_ASK.test(typed) && !SEND_INTENT.test(typed) && gradeOf(typed)) {
    try {
      const listing = await libraryListing(typed);
      if (listing) {
        const sentList = await replyWithVoice(wa, row, listing);
        const listId = sentList.textId;
        const listMeta: Record<string, unknown> = { ...sentList.voice };
        try {
          await rest('wa_messages?on_conflict=message_id', {
            method: 'POST',
            headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
            body: JSON.stringify([{ waba_id: row.waba_id, phone_number_id: PHONE_ID, from_wa_id: wa, contact_name: row.contact_name, message_id: listId, msg_type: listMeta.voice_message_id ? 'audio' : 'text', body: listing, verified: true, direction: 'out',
        status: 'sent',
        error_message: null, in_reply_to: row.message_id, raw: { library: true } }]),
          });
        } catch (problem) { console.error('library row failed', String(problem)); }
        return await finish('library', { reply_body: listing, reply_message_id: listId, ...listMeta });
      }
    } catch (problem) { console.error('library listing failed', String(problem)); }
  }

  // ٤ب) طلب ملف من المكتبة: بنجيبه من الدرايف (عن طريق جسر جوجل) ونبعته كملف
  if (BRIDGE && body.textOnly !== true && FILE_WORDS.test(typed) && SEND_INTENT.test(typed)) {
    try {
      const found = await findLibraryFile(typed);
      if (found) {
        const data = await bridge('file', { id: found.id });
        const bytes = b64ToBytes(String(data?.b64 || ''));
        const name = String(data?.name || found.name);
        const mime = String(data?.mime || 'application/pdf');
        if (bytes.length > 1000) {
          const caption = `اتفضل يا مستر، ${name}`;
          const docId = await sendDocument(wa, name, mime, bytes, caption);
          try {
            await rest('wa_messages?on_conflict=message_id', {
              method: 'POST',
              headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
              body: JSON.stringify([{ waba_id: row.waba_id, phone_number_id: PHONE_ID, from_wa_id: wa, contact_name: row.contact_name, message_id: docId, msg_type: 'document', body: caption, verified: true, direction: 'out',
        status: 'sent',
        error_message: null, in_reply_to: row.message_id, raw: { document: name } }]),
            });
          } catch (problem) { console.error('doc row failed', String(problem)); }
          return await finish('document', { reply_body: caption, reply_message_id: docId, model: `file:${found.name}`, });
        }
      }
    } catch (problem) {
      console.error('document failed', String(problem));
      // بنكمل للرد العادي، والموديل هيقول الحقيقة
    }
  }

  // ٤ب) شكوى على صورة: بنعيد التصميم على كلامه، وممنوع نبعتهاله تاني زي ما هي
  if (isOwner && IMAGE_COMPLAINT.test(typed) && body.textOnly !== true) {
    const last: any = await stateGet('last_image_owner');
    const lastAt = Number((last && last.at) || 0);
    if (last && lastAt && Date.now() - lastAt < 45 * 60 * 1000) {
      try {
        const prev = String(last.prompt || '').slice(0, 400);
        const ask = 'Previous image prompt: ' + prev + '\nThe user says in Arabic: ' + typed.slice(0, 200) + '\nWrite ONE short English image prompt (max 40 words) that fixes what he disliked and keeps the rest. Reply with the prompt only, no quotes.';
        let better = '';
        try { const r = await model(ask, 0.4, false); better = String(r.text || '').replace(/\s+/g, ' ').trim().slice(0, 300); } catch (_problem) { better = ''; }
        const nextPrompt = (better || prev) + ' (changed version, do not repeat the previous composition)';
        const picture = await makeImage(nextPrompt);
        const caption = 'تمام يا مستر، عملتها من جديد على كلامك. لو لسه مش زي ما تحب قول لي إيه اللي يتغير بالظبط.';
        const imageId = await sendImage(wa, picture, caption);
        await statePut('last_image_owner', { prompt: nextPrompt, at: Date.now() });
        try {
          await rest('wa_messages?on_conflict=message_id', {
            method: 'POST',
            headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
            body: JSON.stringify([{ waba_id: row.waba_id, phone_number_id: PHONE_ID, from_wa_id: wa, contact_name: row.contact_name, message_id: imageId, msg_type: 'image', body: caption, verified: true, direction: 'out',
        status: 'sent',
        error_message: null, in_reply_to: row.message_id, raw: { image: picture.provider, redo: true } }]),
          });
        } catch (problem) { console.error('redo row failed', String(problem)); }
        return await finish('image_redo', { reply_body: caption, reply_message_id: imageId, model: `image:${picture.provider}#redo` });
      } catch (problem) {
        console.error('image redo failed', String(problem));
      }
    }
  }

  // ٥أ) طلب صورة: بنعملها ونبعتها كصورة، وبعدها بنقول سطر واحد
  if (IMAGE_EXPLICIT.test(typed) && !PROD_NOUNS.test(typed) && !productionIntent(typed, row) && body.textOnly !== true) {
    try {
      const picture = await makeImage(typed);
      const caption = 'اتفضل يا مستر، الصورة جاهزة.';
      const imageId = await sendImage(wa, picture, caption);
      try {
        await rest('wa_messages?on_conflict=message_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
          body: JSON.stringify([{ waba_id: row.waba_id, phone_number_id: PHONE_ID, from_wa_id: wa, contact_name: row.contact_name, message_id: imageId, msg_type: 'image', body: caption, verified: true, direction: 'out',
        status: 'sent',
        error_message: null, in_reply_to: row.message_id, raw: { image: picture.provider } }]),
        });
      } catch (problem) { console.error('image row failed', String(problem)); }
      await statePut('last_image_owner', { prompt: typed, at: Date.now() });
      return await finish('image', { reply_body: caption, reply_message_id: imageId, model: `image:${picture.provider}` });
    } catch (problem) {
      console.error('image failed', String(problem));
      // بنكمل للرد النصي/الصوتي، والموديل هيعتذر بصراحة
    }
  }

  // ٥) الرد
  const tModel = Date.now();
  let result: ModelResult;
  let usedWeb = false;
  try {
    const built = await withTimeout(buildPrompt(wa, String(row.contact_name || ''), typed), 40000, 'prompt');
    usedWeb = built.usedWeb;
    result = await withTimeout(model(built.prompt + linkBlock, 0.6, true), 55000, 'model');
  } catch (problem) {
    const error = String((problem as Error)?.message || problem).slice(0, 400);
    // مفيش سكوت: لو الشغل خد وقت زيادة بنقوله حاجة بدل ما يستنى
    const note = 'معلش يا مستر، الشبكة عندي اتلخمت لحظة. ابعت تاني وأنا أرد عليك على طول.';
    let lateId = '';
    try { lateId = await sendText(wa, note); } catch (sendProblem) { console.error('late note failed', String(sendProblem)); }
    return await finish('error', { error, reply_body: note, reply_message_id: lateId });
  }

  let reply = String(result.text || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  if (result.sources.length && !/https?:\/\//.test(reply)) reply = `${reply}\n${result.sources[0]}`;
  if (!reply) return await finish('error', { error: 'empty_reply' });
  mark('model', tModel);

  // الرد كتابة دايمًا. الصوت بس لو هو طلب صوت في نفس الرسالة، ومش بنرد على فويس بفويس.
  const spoken = shortSpoken(reply);
  const inboundWasVoice = ['audio', 'voice', 'ptt'].includes(String(row.msg_type));
  const wantVoice = isOwner && body.textOnly !== true && !inboundWasVoice && WANTS_AUDIO.test(typed);
  let msgId = '';
  let voiceNote: Record<string, unknown> = {};

  const tText = Date.now();
  try {
    msgId = await sendText(wa, reply);
    mark('text', tText);
  } catch (problem) {
    await logFailedSend(row, wa, reply, problem);
    return await finish('error', { reply_body: reply, error: String((problem as Error)?.message || problem).slice(0, 400) });
  }
  if (wantVoice) {
    const tTts = Date.now();
    try {
      const clip = await speech(spoken);
      mark('tts', tTts);
      const tAudio = Date.now();
      const voiceId = await sendAudio(wa, clip);
      mark('audio', tAudio);
      voiceNote = { voice_message_id: voiceId, model: `${result.model}+tts:${clip.provider}`, spoken };
    } catch (problem) {
      voiceNote = { error: `voice: ${String((problem as Error)?.message || problem).slice(0, 300)}` };
    }
  }

  try {
    await rest('wa_messages?on_conflict=message_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify([{
        waba_id: row.waba_id,
        phone_number_id: PHONE_ID,
        from_wa_id: wa,
        contact_name: row.contact_name,
        message_id: msgId,
        msg_type: Object.keys(voiceNote).length && !voiceNote.error ? 'audio' : 'text',
        body: reply,
        verified: true,
        direction: 'out',
        status: 'sent',
        error_message: null,
        in_reply_to: row.message_id,
        raw: { outbound: true, model: result.model },
      }]),
    });
  } catch (problem) { console.error('outbound save failed', String(problem)); }

  return await finish('replied', {
    reply_body: reply,
    reply_message_id: msgId,
    model: result.model + (usedWeb ? '+web' : '') + (isOwner ? '' : '|student'),
    ...voiceNote,
    ...(transcribed ? { inbound_body: typed } : {}),
    ...(body.timing ? { timing: { ...T, total: Date.now() - started } } : {}),
  });
});











