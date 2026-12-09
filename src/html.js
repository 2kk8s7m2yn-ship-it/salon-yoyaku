// HTML を組み立てる小さなヘルパー。埋め込む値は必ずエスケープされ、
// raw() か html`` で作ったものだけがそのまま入る。
class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = (s) => new Safe(String(s));

function val(v) {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(val).join('');
  if (v instanceof Safe) return v.s;
  return esc(v);
}

export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += val(v) + strings[i + 1]; });
  return new Safe(out);
}

export const yen = (n) => '¥' + Number(n).toLocaleString('ja-JP');
