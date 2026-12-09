// 定期処理：前日のお知らせを LINE で送る。日本時間 9時〜20時の間だけ送る。
import * as R from './repo.js';
import { push } from './line.js';
import { todayJST, nowMinJST, addDays, hm, md } from './time.js';

export async function sendDayBeforeReminders(db, { now = new Date(), fetchImpl = globalThis.fetch } = {}) {
  const min = nowMinJST(now);
  if (min < 9 * 60 || min >= 20 * 60) return 0;
  const tomorrow = addDays(todayJST(now), 1);
  let sent = 0;
  for (const b of R.remindTargets(db, tomorrow)) {
    const text = `${b.customer_name}さま\n明日 ${md(b.date)} ${hm(b.start_min)}から、${b.menu_name}のご予約をいただいています。お待ちしております。\n${b.shop_name}${b.shop_tel ? `（${b.shop_tel}）` : ''}`;
    try {
      await push(fetchImpl, b.line_token, b.line_user_id, text);
      R.markBookingReminded(db, b.id, now.toISOString());
      sent++;
    } catch (e) {
      console.error(`reminder ${b.id}: ${e.message}`);
    }
  }
  return sent;
}
