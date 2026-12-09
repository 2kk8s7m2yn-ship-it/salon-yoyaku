// データベースへの読み書きをまとめる。SQL はここ以外に書かない。
import { randomInt } from 'node:crypto';
import { tx } from './db.js';
import { checkSlot } from './slots.js';
import { addDays, diffDays } from './time.js';

export const DEFAULT_MENUS = [
  ['カット', 60, 4800],
  ['カット＋カラー', 120, 9800],
  ['カット＋パーマ', 90, 8500],
  ['ヘッドスパ', 30, 3000],
];

export const RESERVED_SLUGS = new Set(['admin', 'login', 'logout', 'signup', 'r', 'line', 'api', 'static', 'style', 'www']);

export const telNorm = (tel) => String(tel || '').replace(/\D/g, '') || null;

export class BookingError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// ---- 店舗 ----
export const shopById = (db, id) => db.prepare('SELECT * FROM shops WHERE id = ?').get(id);
export const shopBySlug = (db, slug) => db.prepare('SELECT * FROM shops WHERE slug = ?').get(slug);
export const shopByEmail = (db, email) => db.prepare('SELECT * FROM shops WHERE email = ?').get(email);

export function createShop(db, { slug, name, email, pwHash }) {
  return tx(db, () => {
    const { lastInsertRowid: id } = db.prepare('INSERT INTO shops(slug, name, email, pw_hash) VALUES(?,?,?,?)')
      .run(slug, name, email, pwHash);
    const ins = db.prepare('INSERT INTO menus(shop_id, name, minutes, price, sort) VALUES(?,?,?,?,?)');
    DEFAULT_MENUS.forEach(([n, m, p], i) => ins.run(id, n, m, p, i));
    return Number(id);
  });
}

export function updateShop(db, id, f) {
  db.prepare('UPDATE shops SET name=?, tel=?, open_min=?, close_min=?, closed_days=? WHERE id=?')
    .run(f.name, f.tel, f.open_min, f.close_min, f.closed_days, id);
}

export function updateLine(db, id, f) {
  db.prepare('UPDATE shops SET line_token=?, line_secret=?, line_friend_url=? WHERE id=?')
    .run(f.line_token || null, f.line_secret || null, f.line_friend_url || null, id);
}

// ---- メニュー ----
export const listMenus = (db, shopId, activeOnly = false) =>
  db.prepare(`SELECT * FROM menus WHERE shop_id = ? ${activeOnly ? 'AND active = 1' : ''} ORDER BY sort, id`).all(shopId);
export const menuById = (db, shopId, id) => db.prepare('SELECT * FROM menus WHERE shop_id = ? AND id = ?').get(shopId, id);

export function saveMenu(db, shopId, id, { name, minutes, price, active }) {
  if (id) {
    db.prepare('UPDATE menus SET name=?, minutes=?, price=?, active=? WHERE shop_id=? AND id=?')
      .run(name, minutes, price, active ? 1 : 0, shopId, id);
  } else {
    const { n } = db.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM menus WHERE shop_id = ?').get(shopId);
    db.prepare('INSERT INTO menus(shop_id, name, minutes, price, sort, active) VALUES(?,?,?,?,?,1)')
      .run(shopId, name, minutes, price, n);
  }
}

// ---- お客さま ----
export const customerById = (db, shopId, id) => db.prepare('SELECT * FROM customers WHERE shop_id = ? AND id = ?').get(shopId, id);
export const listCustomers = (db, shopId) => db.prepare('SELECT id, name, tel FROM customers WHERE shop_id = ? ORDER BY name').all(shopId);

function findOrCreateCustomer(db, shopId, name, tel) {
  const norm = telNorm(tel);
  if (norm) {
    const c = db.prepare('SELECT * FROM customers WHERE shop_id = ? AND tel_norm = ?').get(shopId, norm);
    if (c) return c.id;
  }
  const { lastInsertRowid } = db.prepare('INSERT INTO customers(shop_id, name, tel, tel_norm) VALUES(?,?,?,?)')
    .run(shopId, name, tel || '', norm);
  return Number(lastInsertRowid);
}

export const setMemo = (db, shopId, id, memo) =>
  db.prepare('UPDATE customers SET memo = ? WHERE shop_id = ? AND id = ?').run(memo, shopId, id);

export const visitsOf = (db, customerId) =>
  db.prepare("SELECT date, menu_name FROM bookings WHERE customer_id = ? AND status = 'done' ORDER BY date DESC").all(customerId);

// ---- 予約 ----
const CODE_CHARS = 'ACDEFGHJKLMNPQRTUVWXY34679'; // 読み違えやすい文字を除く
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

const BOOKING_SELECT = `SELECT b.*, c.name AS customer_name, c.tel AS customer_tel, c.memo AS memo, c.line_user_id AS line_user_id
  FROM bookings b JOIN customers c ON c.id = b.customer_id`;

export const bookingsOn = (db, shopId, date) =>
  db.prepare(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.date = ? AND b.status != 'canceled' ORDER BY b.start_min`).all(shopId, date);

export const bookingById = (db, shopId, id) =>
  db.prepare(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.id = ?`).get(shopId, id);

export const bookingByCode = (db, shopId, code) =>
  db.prepare(`${BOOKING_SELECT} WHERE b.shop_id = ? AND b.code = ?`).get(shopId, String(code).toUpperCase());

export const countsByDay = (db, shopId, from, to) =>
  Object.fromEntries(db.prepare(`SELECT date, COUNT(*) AS n FROM bookings
    WHERE shop_id = ? AND date BETWEEN ? AND ? AND status != 'canceled' GROUP BY date`).all(shopId, from, to).map((r) => [r.date, r.n]));

export function busyOn(db, shopId, date, excludeId = 0) {
  return db.prepare(`SELECT start_min, end_min FROM bookings
    WHERE shop_id = ? AND date = ? AND status != 'canceled' AND id != ?`).all(shopId, date, excludeId)
    .map((r) => [r.start_min, r.end_min]);
}

// 空きの確認と登録を一つのトランザクションで行うので、二重予約は起きない。
export function createBooking(db, { shop, menuId, date, start, source, customerId, name, tel, today, nowMin }) {
  return tx(db, () => {
    const menu = menuById(db, shop.id, menuId);
    if (!menu || (source === 'web' && !menu.active)) throw new BookingError('BAD_MENU');
    const err = checkSlot({ shop, date, start, minutes: menu.minutes, busy: busyOn(db, shop.id, date), today, nowMin, admin: source === 'shop' });
    if (err) throw new BookingError(err);
    let cid = customerId;
    if (cid) {
      if (!customerById(db, shop.id, cid)) throw new BookingError('BAD_CUSTOMER');
    } else {
      cid = findOrCreateCustomer(db, shop.id, name, tel);
    }
    let code;
    do code = newCode(); while (db.prepare('SELECT 1 FROM bookings WHERE shop_id = ? AND code = ?').get(shop.id, code));
    const { lastInsertRowid } = db.prepare(`INSERT INTO bookings(shop_id, customer_id, menu_id, menu_name, price, date, start_min, end_min, source, code)
      VALUES(?,?,?,?,?,?,?,?,?,?)`).run(shop.id, cid, menu.id, menu.name, menu.price, date, start, start + menu.minutes, source, code);
    return { id: Number(lastInsertRowid), code };
  });
}

export function setStatus(db, shopId, id, status) {
  return tx(db, () => {
    const b = bookingById(db, shopId, id);
    if (!b) throw new BookingError('NOT_FOUND');
    // 取り消しを戻すときは、その間に枠が埋まっていないか確かめる
    if (b.status === 'canceled' && status !== 'canceled') {
      const busy = busyOn(db, shopId, b.date, b.id);
      if (busy.some(([s, e]) => b.start_min < e && b.end_min > s)) throw new BookingError('TAKEN');
    }
    db.prepare('UPDATE bookings SET status = ? WHERE shop_id = ? AND id = ?').run(status, shopId, id);
    return b;
  });
}

// ---- 再来店 ----
// いつもの来店間隔（来店2回以上なら平均、1回なら60日）から目安日を出し、
// 次の予約がなく、目安日まで10日以内か過ぎている人を返す。30日以内にお知らせ済みの人は除く。
export function dueCustomers(db, shopId, today) {
  const rows = db.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM bookings f WHERE f.customer_id = c.id AND f.status = 'booked' AND f.date >= ?) AS upcoming
    FROM customers c WHERE c.shop_id = ?`).all(today, shopId);
  const out = [];
  for (const c of rows) {
    if (c.upcoming) continue;
    if (c.reminded_at && diffDays(c.reminded_at.slice(0, 10), today) < 30) continue;
    const v = visitsOf(db, c.id);
    if (!v.length) continue;
    const last = v[0].date;
    const interval = v.length > 1 ? Math.round(diffDays(v[v.length - 1].date, last) / (v.length - 1)) : 60;
    const dueDate = addDays(last, Math.max(interval, 7));
    const left = diffDays(today, dueDate);
    if (left <= 10) out.push({ customer: c, last, lastMenu: v[0].menu_name, interval, dueDate, left, since: diffDays(last, today), visits: v.length });
  }
  return out.sort((a, b) => a.left - b.left);
}

export const markReminded = (db, shopId, customerId, date) =>
  db.prepare('UPDATE customers SET reminded_at = ? WHERE shop_id = ? AND id = ?').run(date, shopId, customerId);

// ---- LINE ----
export const linkLine = (db, shopId, customerId, userId) =>
  db.prepare('UPDATE customers SET line_user_id = ? WHERE shop_id = ? AND id = ?').run(userId, shopId, customerId);

// 前日のお知らせを送る対象（LINE連携済み・明日の予約・未送信）
export const remindTargets = (db, tomorrow) => db.prepare(`SELECT b.*, c.name AS customer_name, c.line_user_id,
    s.name AS shop_name, s.tel AS shop_tel, s.line_token
  FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN shops s ON s.id = b.shop_id
  WHERE b.date = ? AND b.status = 'booked' AND b.reminded_at IS NULL
    AND c.line_user_id IS NOT NULL AND s.line_token IS NOT NULL`).all(tomorrow);

export const markBookingReminded = (db, id, at) =>
  db.prepare('UPDATE bookings SET reminded_at = ? WHERE id = ?').run(at, id);
