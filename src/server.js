import { serve } from '@hono/node-server';
import { mkdirSync, readdirSync, chownSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { sendDayBeforeReminders } from './jobs.js';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DATABASE_PATH || './data/salon.db';
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

mkdirSync(dirname(DB_PATH), { recursive: true });

// 保存用ディスクは root の持ち物としてつながることがある。
// root で起動したときは保存先の持ち主を APP_UID に変えてから、その一般ユーザーに切り替える。
const APP_UID = Number(process.env.APP_UID || 0);
if (APP_UID && process.getuid?.() === 0) {
  const dir = dirname(DB_PATH);
  chownSync(dir, APP_UID, APP_UID);
  for (const f of readdirSync(dir)) chownSync(join(dir, f), APP_UID, APP_UID);
  process.setgid(APP_UID);
  process.setuid(APP_UID);
}
const db = openDb(DB_PATH);
const app = createApp({ db, baseUrl: BASE_URL, secureCookie: BASE_URL.startsWith('https://') });

serve({ fetch: app.fetch, port: PORT }, (info) => console.log(`listening on :${info.port}`));

const tick = () => sendDayBeforeReminders(db).then((n) => n && console.log(`sent ${n} reminders`)).catch(console.error);
setInterval(tick, 10 * 60e3);
tick();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { db.close(); process.exit(0); });
