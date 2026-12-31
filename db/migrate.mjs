import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

function loadUnpooledUrl() {
  if (process.env.DATABASE_URL_UNPOOLED) {
    return process.env.DATABASE_URL_UNPOOLED;
  }
  for (const file of ['.env', '.env.local']) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    const match = text.match(/^DATABASE_URL_UNPOOLED=(.+)$/m);
    if (match) {
      return match[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  throw new Error('DATABASE_URL_UNPOOLED is not set in environment or .env/.env.local');
}

const connectionString = loadUnpooledUrl();
const sql = fs.readFileSync(path.resolve(process.cwd(), 'db/schema.sql'), 'utf8');

const client = new Client({ connectionString });
await client.connect();
try {
  await client.query(sql);
  const res = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'savings_boxes'",
  );
  console.log('Verified Postgres table:', res.rows[0]?.table_name);
} finally {
  await client.end();
}
