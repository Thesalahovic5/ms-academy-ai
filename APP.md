# The app itself (static, standalone)

`index.html` at the repository root is the built app. It is what GitHub Pages serves at
`https://thesalahovic5.github.io/ms-academy-ai/`.

It does not depend on Instinct at runtime: routing, storage and the database connection are all
local or Supabase. The only thing the standalone build cannot do is send a WhatsApp message by
itself; the relay button says so plainly instead of pretending.

## Rebuilding it

```bash
cd app
npm install
npm run build
cp -r dist/assets dist/fonts ..
cp dist/index.html ../index.html
cp dist/index.html ../404.html   # so deep links work on GitHub Pages
```

Source lives in `app/src`. `app/src/instinct-shim.tsx` replaces the hosting-only module with
plain React equivalents (router, local storage, owner context, a relay stub that reports failure
honestly).

## What is in the build

- Twelve employees with real portrait photographs and first-person Egyptian Arabic messages.
- My library browser over the owner's own export, with grade/type/term filters and favourites.
- Exam factory using his own generator, byte-identical to the original, with track labels.
- Preparation: lesson plan, unit capsule and word cards, generated from his unit data.
- Student records against Supabase with owner sign-in and row level security.
- Company finance ledger and company schedule, both with audit logs.
- The academic director page, the service connection card, and the employee task queue.
