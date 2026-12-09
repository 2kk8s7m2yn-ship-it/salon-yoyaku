import { serve } from '@hono/node-server';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { sendDayBeforeReminders } from './jobs.js';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DATABASE_PATH || './data/salon.db';
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

mkdirSync(dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);
const app = createApp({ db, baseUrl: BASE_URL, secureCookie: BASE_URL.startsWith('https://') });

serve({ fetch: app.fetch, port: PORT }, (info) => console.log(`listening on :${info.port}`));

const tick = () => sendDayBeforeReminders(db).then((n) => n && console.log(`sent ${n} reminders`)).catch(console.error);
setInterval(tick, 10 * 60e3);
tick();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { db.close(); process.exit(0); });
