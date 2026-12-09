import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS shops(
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tel TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL,
  open_min INTEGER NOT NULL DEFAULT 600,
  close_min INTEGER NOT NULL DEFAULT 1140,
  closed_days TEXT NOT NULL DEFAULT '2',
  line_token TEXT,
  line_secret TEXT,
  line_friend_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS menus(
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  price INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS customers(
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tel TEXT NOT NULL DEFAULT '',
  tel_norm TEXT,
  memo TEXT NOT NULL DEFAULT '',
  line_user_id TEXT,
  reminded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(shop_id, tel_norm)
);
CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  menu_id INTEGER REFERENCES menus(id) ON DELETE SET NULL,
  menu_name TEXT NOT NULL,
  price INTEGER NOT NULL,
  date TEXT NOT NULL,
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK(status IN ('booked','done','canceled')),
  source TEXT NOT NULL CHECK(source IN ('web','shop')),
  code TEXT NOT NULL,
  reminded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(shop_id, code)
);
CREATE INDEX IF NOT EXISTS bookings_day ON bookings(shop_id, date);
CREATE INDEX IF NOT EXISTS bookings_customer ON bookings(customer_id);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
`;

export function openDb(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return db;
}

// 書き込みをまとめて行う。BEGIN IMMEDIATE で他の書き込みを待たせるので、
// 「空きを確認してから入れる」の間に別の予約が割り込むことはない。
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
