import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayJST, nowMinJST, addDays, diffDays, weekday, isYmd, parseHm, hm } from '../src/time.js';
import { checkSlot, freeSlots } from '../src/slots.js';
import { html, raw } from '../src/html.js';
import { verifySignature } from '../src/line.js';
import { hashPassword, verifyPassword } from '../src/auth.js';
import { createHmac } from 'node:crypto';

test('日本時間で日付と時刻を出す', () => {
  const d = new Date('2026-12-08T16:30:00Z'); // 日本時間 12/9 1:30
  assert.equal(todayJST(d), '2026-12-09');
  assert.equal(nowMinJST(d), 90);
});

test('日付の計算', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(diffDays('2026-12-01', '2027-01-01'), 31);
  assert.equal(weekday('2026-12-09'), 3);
  assert.ok(isYmd('2028-02-29'));
  assert.ok(!isYmd('2026-02-30'));
  assert.equal(parseHm('10:30'), 630);
  assert.equal(parseHm('10:75'), null);
  assert.equal(hm(570), '9:30');
});

const shop = { open_min: 600, close_min: 1140, closed_days: '2' };
const base = { shop, today: '2026-12-09', nowMin: 600 };

test('空き枠：営業時間・定休日・重なり・過去', () => {
  assert.equal(checkSlot({ ...base, date: '2026-12-15', start: 660, minutes: 60, busy: [] }), 'CLOSED'); // 火曜
  assert.equal(checkSlot({ ...base, date: '2026-12-10', start: 1110, minutes: 60, busy: [] }), 'OUT_OF_HOURS');
  assert.equal(checkSlot({ ...base, date: '2026-12-10', start: 660, minutes: 60, busy: [[690, 750]] }), 'TAKEN');
  assert.equal(checkSlot({ ...base, date: '2026-12-10', start: 660, minutes: 30, busy: [[690, 750]] }), null);
  assert.equal(checkSlot({ ...base, date: '2026-12-09', start: 600, minutes: 60, busy: [] }), 'PAST');
  assert.equal(checkSlot({ ...base, date: '2026-12-09', start: 600, minutes: 60, busy: [], admin: true }), null);
  assert.equal(checkSlot({ ...base, date: '2026-12-07', start: 660, minutes: 60, busy: [], admin: true }), 'PAST');
  assert.equal(checkSlot({ ...base, date: '2027-03-01', start: 660, minutes: 60, busy: [] }), 'TOO_FAR');
});

test('空き枠の一覧', () => {
  const s = freeSlots({ ...base, date: '2026-12-10', minutes: 120, busy: [[600, 720], [900, 960]] });
  assert.deepEqual(s.map(hm), ['12:00', '12:30', '13:00', '16:00', '16:30', '17:00']);
});

test('HTMLは埋め込んだ値をエスケープする', () => {
  assert.equal(String(html`<p>${'<script>"x"</script>'}</p>`), '<p>&lt;script&gt;&quot;x&quot;&lt;/script&gt;</p>');
  assert.equal(String(html`<p>${raw('<b>')}${['a', html`<i>${'&'}</i>`]}</p>`), '<p><b>a<i>&amp;</i></p>');
});

test('LINEの署名検証', () => {
  const body = '{"events":[]}';
  const sig = createHmac('sha256', 'sec').update(body).digest('base64');
  assert.ok(verifySignature('sec', body, sig));
  assert.ok(!verifySignature('sec', body + ' ', sig));
  assert.ok(!verifySignature('', body, sig));
  assert.ok(!verifySignature('sec', body, 'short'));
});

test('パスワードのハッシュ', () => {
  const h = hashPassword('correct horse');
  assert.ok(verifyPassword('correct horse', h));
  assert.ok(!verifyPassword('wrong', h));
  assert.ok(!verifyPassword('x', 'garbage'));
});
