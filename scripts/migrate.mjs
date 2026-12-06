// تشغيل الـ schema من غير ما تفتح SQL Editor.
// محتاج DATABASE_URL (Connection string من Supabase → Settings → Database).
// لو مش موجود، السكربت بيقولك تلصق الملف إيدك بدل ما يفشل بصمت.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(join(here, '..', 'supabase', 'schema.sql'), 'utf8');
const url = process.env.DATABASE_URL || '';

if (!url) {
    console.log('DATABASE_URL مش موجود.');
    console.log('افتح Supabase → SQL Editor → New query، والصق محتوى supabase/schema.sql وشغّله.');
    console.log('أو شغّل: DATABASE_URL="postgres://..." npm run migrate');
    process.exit(0);
}

const { default: pg } = await import('pg').catch(() => ({ default: null }));
if (!pg) {
    console.log('مكتبة pg مش متسطبة. شغّل: npm i pg --no-save');
    process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
await client.query(sql);
const { rows } = await client.query(
    "select table_name from information_schema.tables where table_schema='public' and table_name in ('jobs','tasks','outputs','approvals') order by table_name",
);
console.log('تم. الجداول الموجودة:', rows.map((row) => row.table_name).join(', ') || 'مفيش');
await client.end();
