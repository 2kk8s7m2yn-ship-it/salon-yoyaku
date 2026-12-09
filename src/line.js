// LINE Messaging API とのやり取り。
// 各店舗が自分の LINE 公式アカウントのチャネルアクセストークンとチャネルシークレットを設定する。
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.line.me/v2/bot/message';

export function verifySignature(secret, body, signature) {
  if (!secret || !signature) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(body).digest('base64'));
  const got = Buffer.from(String(signature));
  return want.length === got.length && timingSafeEqual(want, got);
}

async function call(fetchImpl, token, path, payload) {
  const res = await fetchImpl(`${API}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`LINE API ${path} failed: ${res.status}`);
}

export const push = (fetchImpl, token, to, text) =>
  call(fetchImpl, token, 'push', { to, messages: [{ type: 'text', text }] });

export const reply = (fetchImpl, token, replyToken, text) =>
  call(fetchImpl, token, 'reply', { replyToken, messages: [{ type: 'text', text }] });
