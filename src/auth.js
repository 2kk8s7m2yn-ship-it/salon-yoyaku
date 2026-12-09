import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const SESSION_DAYS = 30;

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  const [kind, saltHex, hashHex] = String(stored).split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const want = Buffer.from(hashHex, 'hex');
  const got = scryptSync(pw, Buffer.from(saltHex, 'hex'), want.length);
  return timingSafeEqual(want, got);
}

const sha = (s) => createHash('sha256').update(s).digest('hex');

export function createSession(db, shopId, now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions(token_hash, shop_id, expires_at) VALUES(?,?,?)')
    .run(sha(token), shopId, now + SESSION_DAYS * 864e5);
  return token;
}

export function sessionShopId(db, token, now = Date.now()) {
  if (!token) return null;
  const row = db.prepare('SELECT shop_id, expires_at FROM sessions WHERE token_hash = ?').get(sha(token));
  return row && row.expires_at > now ? row.shop_id : null;
}

export function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
}

// 簡易レート制限（プロセス内メモリ）。サーバー1台の運用を前提にしている。
export function limiter(max, windowMs) {
  const hits = new Map();
  return (key, now = Date.now()) => {
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    arr.push(now);
    hits.set(key, arr);
    if (hits.size > 10000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
    return arr.length <= max;
  };
}
