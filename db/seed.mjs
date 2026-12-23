import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';

const dir = process.argv[2];
if (!dir) throw new Error('Pass the dataset folder path');
const sql = neon(process.env.DATABASE_URL);

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
  await sql.query(statement);
}

for (const table of ['restaurants', 'dishes']) {
  const data = readFileSync(join(dir, `${table}.json`), 'utf8');
  await sql.query(
    `insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb)
     on conflict (id) do nothing`,
    [data],
  );
  const [row] = await sql.query(`select count(*)::int as n from ${table}`);
  console.log(table, row.n);
}
