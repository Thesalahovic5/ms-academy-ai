# MS ACADEMY AI — service

The server half of the MS ACADEMY AI app. The hosted page stays exactly as it is and keeps working;
this service is what holds the model key, runs the AI work, and stores the results.

Nothing here fakes a result. If the keys are missing the service answers **503 with the missing names**,
and `/health/deep` tells you whether the Gemini key and the Supabase connection actually work.

## Privacy

The AI model is on a free tier, so no student-identifying data ever reaches it, and attendance, grades and money are computed in code. The rule and where it is enforced: [PRIVACY.md](PRIVACY.md).

## What it does

1. The owner writes a request in the app.
2. `POST /api/jobs` stores it, and the **Academic Director** splits it across the twelve employees
   (a real model call, JSON out).
3. One model call per employee task, each with its own role and the owner's request.
4. The director reviews the outputs and assembles one final document.
5. An approval row is created with status `pending`. The owner approves, rejects, or edits it.
6. `/api/jobs/:id/export` renders the approved text as HTML or Word `.doc`.

Every step writes a real row to Supabase, so the app can show the true status.

## Layout

```
src/server.js        the HTTP service (no dependencies, Node 20+)
src/employees.js     the twelve roles, same ids and order as the app
supabase/schema.sql  the schema (jobs, tasks, outputs, approvals) + RLS on
scripts/migrate.mjs  runs schema.sql when DATABASE_URL is set, otherwise prints instructions
.env.example         the env var names
```

## Environment

| name | where it lives | notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | server only | free-tier key from Google AI Studio |
| `SUPABASE_URL` | server + browser | `https://nvgjoudgbycktynujbin.supabase.co` |
| `SUPABASE_SECRET_KEY` | server only | never in the page, never in git |
| `SUPABASE_PUBLISHABLE_KEY` | browser | safe to expose by design |
| `GEMINI_MODEL` | optional | defaults to `gemini-2.5-flash`; the model is configuration, not hardcoded |
| `OWNER_TOKEN` | required | every `/api/*` call and `/health/deep` needs `Authorization: Bearer <token>`. Without it the service refuses every request instead of running open |
| `ALLOWED_ORIGIN` | optional | CORS origin, default `*`; set it to the hosted page origin |

No `VITE_` or `NEXT_PUBLIC_` prefixes are needed: the page reads a small public config file
(service URL + Supabase URL + publishable key), so the two secrets never reach the browser.

## Deploy on Render (free Hobby, Frankfurt, service name `ms-academy-ai`)

- Type: **Web Service**
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Environment: the four vars above

## First run

1. Supabase → **SQL Editor** → New query → paste `supabase/schema.sql` → Run.
   (Or `DATABASE_URL="postgres://…" npm run migrate` if you prefer the script.)
2. Open `/health` — it lists what is configured and what is missing.
3. Open `/health/deep` — it makes a real one-word Gemini call and a real Supabase read.
   `200` means both work; `503` names the failing one.

## API

| call | what it does |
| --- | --- |
| `GET /health` | configuration state, no secrets |
| `GET /health/deep` | real Gemini call + real Supabase read, honest per-check result |
| `GET /api/roster` | the twelve employees as the server knows them |
| `POST /api/jobs` `{request}` | creates the job, starts the director split, returns `{jobId}` (202) |
| `GET /api/jobs/:id` | job, tasks, outputs, approvals — the true state |
| `POST /api/jobs/:id/decision` `{decision, content?}` | `approved` \| `rejected` \| `edited` |
| `POST /api/jobs/:id/export` `{format}` | `html` or `doc`; `pdf` returns a clear "needs a PDF renderer" error |

## What it does not do yet

- **PDF.** Word and HTML are real files now. PDF needs a renderer on the server (headless Chromium or a
  PDF library); until that is added the endpoint says so instead of pretending.
- **Accounts.** One owner. `OWNER_TOKEN` is the whole auth story and it is required: with it unset the service answers 503 `owner_auth_not_configured` to every `/api/*` call and to `/health/deep`, rather than staying open. `/health` stays public but only reports booleans, never secrets, and makes no model call.
- **Streaming.** A job runs in the background and the app polls `/api/jobs/:id`.
- **Library grounding.** The app's library (93 files, 62 units) is not sent to the model yet; wiring it in
  is the next step, and it will be sent as real unit text, not as a summary of it.

## Notes for whoever deploys

- `SUPABASE_SECRET_KEY` bypasses row level security. It must stay server-side. RLS is enabled on all four
  tables so the publishable key cannot read or write them from the browser.
- Free-tier Gemini quotas are per key and per project. The model name is env-driven so it can be swapped
  without touching code.
- Nothing in this service records money, sends messages, or touches a student record. It produces documents
  and stores them; the owner decides.

---

## النشر على GitHub Pages (البرنامج نفسه)

`index.html` في جذر الريبو هو البرنامج المبني، و`assets/` و`fonts/` جنبه، و`404.html` نسخة منه
عشان أي لينك جوه البرنامج يفتح صح. مفيش أي حاجة تتبني على السيرفر وقت النشر.

1. Settings → Pages → Source: **Deploy from a branch** → Branch: `main` → Folder: `/ (root)` → Save.
2. العنوان بيبقى `https://thesalahovic5.github.io/ms-academy-ai/`.
3. العناوين جوه البرنامج بعد `#` (مثال `/#/maktaba`) عشان تشتغل من أي مكان.

لإعادة بناء البرنامج بعد أي تعديل في `app/src`:

```bash
cd app && npm install && npm run build
cd .. && cp -r app/dist/assets app/dist/fonts . && cp app/dist/index.html index.html && cp app/dist/index.html 404.html
```

## دالة التنفيذ (Supabase Edge Function)

`supabase/functions/run-job/index.ts` — كل نداء بيعمل **خطوة واحدة** بس (نداء موديل واحد)،
بيحفظ نتيجته في القاعدة، وبعدين بينادي نفسه تكمّل. كده الشغل بيكمّل جوّه حد الـ150 ثانية
بتاع الخطة المجانية، ولو المتصفح اتقفل الشغل مابيقفش.

نشرها مرة واحدة:

```bash
supabase functions deploy run-job
supabase secrets set GEMINI_API_KEY=... FUNCTION_URL=https://<project-ref>.functions.supabase.co/run-job
```

`SUPABASE_URL` و`SUPABASE_SERVICE_ROLE_KEY` بيتحطوا تلقائي في الدوال.

الأمان: الدالة بترفض أي نداء من غير توكن صاحب الحساب (Supabase JWT)، ومفتاح Gemini
عمره ما بيوصل للمتصفح. حدود الخصوصية مطبقة جوّه الدالة قبل أي نداء موديل، زي السيرفر بالظبط.

الجداول: شغّل `supabase/schema-phase1.sql` بعدين `supabase/schema-jobs.sql`.
