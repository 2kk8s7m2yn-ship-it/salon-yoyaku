// 空き枠の計算。データベースに依存しない純粋な関数だけを置く。
import { weekday, diffDays } from './time.js';

export const STEP = 30;          // 予約の刻み（分）
export const HORIZON_DAYS = 60;  // ネット予約を受け付ける先の日数

export function closedSet(shop) {
  return new Set(String(shop.closed_days || '').split(',').filter(Boolean).map(Number));
}

export function isOpenDay(shop, date) {
  return !closedSet(shop).has(weekday(date));
}

export function overlaps(start, end, busy) {
  return busy.some(([a, b]) => start < b && end > a);
}

// 予約できるかを判定する。理由のコードを返し、問題なければ null。
// admin=true のときは「今より前の時刻」と「受付期間」の制限をかけない（店主の手入力用）。
export function checkSlot({ shop, date, start, minutes, busy, today, nowMin, admin = false }) {
  if (!isOpenDay(shop, date)) return 'CLOSED';
  if (start % STEP !== 0) return 'BAD_TIME';
  if (start < shop.open_min || start + minutes > shop.close_min) return 'OUT_OF_HOURS';
  const ahead = diffDays(today, date);
  if (ahead < 0) return 'PAST';
  if (!admin) {
    if (ahead > HORIZON_DAYS) return 'TOO_FAR';
    if (ahead === 0 && start <= nowMin) return 'PAST';
  }
  if (overlaps(start, start + minutes, busy)) return 'TAKEN';
  return null;
}

export function freeSlots(opts) {
  const out = [];
  for (let s = opts.shop.open_min; s + opts.minutes <= opts.shop.close_min; s += STEP) {
    if (!checkSlot({ ...opts, start: s })) out.push(s);
  }
  return out;
}
