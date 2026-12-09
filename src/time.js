// 日付と時刻はすべて日本時間（Asia/Tokyo）で扱う。
// 日付は 'YYYY-MM-DD' の文字列、時刻は 0:00 からの分（例: 10:30 → 630）。
const TZ = 'Asia/Tokyo';
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const WD = '日月火水木金土';

export function todayJST(now = new Date()) {
  return dateFmt.format(now);
}

export function nowMinJST(now = new Date()) {
  const [h, m] = timeFmt.format(now).split(':').map(Number);
  return h * 60 + m;
}

function toUTC(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function isYmd(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return new Date(toUTC(s)).toISOString().slice(0, 10) === s;
}

export function addDays(ymd, n) {
  return new Date(toUTC(ymd) + n * 864e5).toISOString().slice(0, 10);
}

export function diffDays(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 864e5);
}

export function weekday(ymd) {
  return new Date(toUTC(ymd)).getUTCDay();
}

export function hm(min) {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}

export function parseHm(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && v <= 1440 ? v : null;
}

export function md(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}/${d}(${WD[weekday(ymd)]})`;
}
