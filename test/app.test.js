import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { sendDayBeforeReminders } from '../src/jobs.js';
import * as R from '../src/repo.js';

// 2026-12-09（水）日本時間 10:00 に固定
const NOW = new Date('2026-12-09T01:00:00Z');
let db, app, sent;
const fakeFetch = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200 }; };

beforeEach(() => {
  db = openDb();
  sent = [];
  app = createApp({ db, now: () => NOW, fetchImpl: fakeFetch, baseUrl: 'https://example.test' });
});

const form = (data, extra = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...extra },
  body: new URLSearchParams(data),
});
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

async function signup(slug = 'akari', email = 'a@example.test') {
  const res = await app.request('/signup', form({ name: 'hair room 灯', slug, email, password: 'password123' }));
  assert.equal(res.status, 303);
  return cookieOf(res);
}
const menuId = (slug, name = 'カット') => {
  const shop = R.shopBySlug(db, slug);
  return R.listMenus(db, shop.id).find((m) => m.name === name).id;
};

test('登録するとログイン状態になり台帳が開く', async () => {
  const sid = await signup();
  const res = await app.request('/admin', { headers: { Cookie: sid } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /12月9日（水）の予約/);
});

test('同じURLやメールでは登録できない', async () => {
  await signup();
  const res = await app.request('/signup', form({ name: 'x', slug: 'akari', email: 'b@example.test', password: 'password123' }));
  assert.equal(res.status, 400);
  const res2 = await app.request('/signup', form({ name: 'x', slug: 'admin', email: 'c@example.test', password: 'password123' }));
  assert.equal(res2.status, 400);
});

test('ログインとログアウト', async () => {
  await signup();
  const bad = await app.request('/login', form({ email: 'a@example.test', password: 'nope' }));
  assert.equal(bad.status, 401);
  const ok = await app.request('/login', form({ email: 'A@example.test', password: 'password123' }));
  assert.equal(ok.status, 303);
  const sid = cookieOf(ok);
  await app.request('/logout', form({}, { Cookie: sid }));
  const after = await app.request('/admin', { headers: { Cookie: sid } });
  assert.equal(after.status, 302);
});

test('お客さまのネット予約が台帳に載り、同じ枠は二重に取れない', async () => {
  const sid = await signup();
  const m = menuId('akari');
  const page = await app.request(`/r/akari?menu=${m}&date=2026-12-10&time=11:00`);
  assert.match(await page.text(), /この内容で予約する/);

  const res = await app.request('/r/akari/book', form({ menu: m, date: '2026-12-10', time: '11:00', name: '鈴木 花子', tel: '090-1234-5678' }));
  assert.equal(res.status, 303);
  const done = await app.request(res.headers.get('location'));
  assert.match(await done.text(), /ご予約を受け付けました/);

  const dup = await app.request('/r/akari/book', form({ menu: m, date: '2026-12-10', time: '11:30', name: '別の人', tel: '080-0000-0000' }));
  assert.equal(dup.status, 409);

  const ledger = await (await app.request('/admin?date=2026-12-10', { headers: { Cookie: sid } })).text();
  assert.match(ledger, /鈴木 花子/);
  assert.match(ledger, /ネット予約/);
});

test('同じ電話番号のお客さまは一人にまとまる', async () => {
  await signup();
  const m = menuId('akari', 'ヘッドスパ');
  await app.request('/r/akari/book', form({ menu: m, date: '2026-12-10', time: '11:00', name: '鈴木 花子', tel: '090-1234-5678' }));
  await app.request('/r/akari/book', form({ menu: m, date: '2026-12-11', time: '11:00', name: '鈴木花子', tel: '09012345678' }));
  assert.equal(R.listCustomers(db, R.shopBySlug(db, 'akari').id).length, 1);
});

test('定休日・営業時間外・過去の時刻は予約できない', async () => {
  await signup();
  const m = menuId('akari');
  for (const [date, time] of [['2026-12-15', '11:00'], ['2026-12-10', '18:30'], ['2026-12-09', '10:00']]) {
    const r = await app.request('/r/akari/book', form({ menu: m, date, time, name: 'x', tel: '090-1234-5678' }));
    assert.equal(r.status, 400, `${date} ${time}`);
  }
});

test('店主の電話予約・来店済み・取り消しと元に戻す', async () => {
  const sid = await signup();
  const m = menuId('akari');
  const add = await app.request('/admin/bookings', form({ date: '2026-12-09', start: '10:00', menu_id: m, name: '田中 健', tel: '' }, { Cookie: sid }));
  assert.match(add.headers.get('location'), /msg=added/);
  const id = Number(/b=(\d+)/.exec(add.headers.get('location'))[1]);

  await app.request(`/admin/bookings/${id}/done`, form({}, { Cookie: sid }));
  const shopId = R.shopBySlug(db, 'akari').id;
  assert.equal(R.bookingById(db, shopId, id).status, 'done');

  const cancel = await app.request(`/admin/bookings/${id}/canceled`, form({}, { Cookie: sid }));
  assert.match(cancel.headers.get('location'), /msg=canceled/);
  const ledger = await (await app.request(cancel.headers.get('location'), { headers: { Cookie: sid } })).text();
  assert.match(ledger, /元に戻す/);
  await app.request(`/admin/bookings/${id}/booked`, form({}, { Cookie: sid }));
  assert.equal(R.bookingById(db, shopId, id).status, 'booked');
});

test('取り消し中に埋まった枠は元に戻せない', async () => {
  const sid = await signup();
  const m = menuId('akari');
  const a = await app.request('/admin/bookings', form({ date: '2026-12-10', start: '11:00', menu_id: m, name: 'A' }, { Cookie: sid }));
  const id = Number(/b=(\d+)/.exec(a.headers.get('location'))[1]);
  await app.request(`/admin/bookings/${id}/canceled`, form({}, { Cookie: sid }));
  await app.request('/admin/bookings', form({ date: '2026-12-10', start: '11:00', menu_id: m, name: 'B' }, { Cookie: sid }));
  const r = await app.request(`/admin/bookings/${id}/booked`, form({}, { Cookie: sid }));
  assert.match(r.headers.get('location'), /err=TAKEN/);
});

test('ほかのお店の予約やお客さまには触れない', async () => {
  const sidA = await signup('akari', 'a@example.test');
  const sidB = await signup('hoshi', 'b@example.test');
  const add = await app.request('/admin/bookings', form({ date: '2026-12-10', start: '10:00', menu_id: menuId('akari'), name: 'Aの客' }, { Cookie: sidA }));
  const id = Number(/b=(\d+)/.exec(add.headers.get('location'))[1]);
  const r = await app.request(`/admin/bookings/${id}/canceled`, form({}, { Cookie: sidB }));
  assert.match(r.headers.get('location'), /err=NOT_FOUND/);
  assert.equal(R.bookingById(db, R.shopBySlug(db, 'akari').id, id).status, 'booked');
  const b = R.bookingById(db, R.shopBySlug(db, 'akari').id, id);
  await app.request(`/admin/customers/${b.customer_id}/memo`, form({ memo: 'のっとり' }, { Cookie: sidB }));
  assert.equal(R.customerById(db, R.shopBySlug(db, 'akari').id, b.customer_id).memo, '');
  const other = await app.request('/admin/bookings', form({ date: '2026-12-10', start: '12:00', menu_id: menuId('akari'), name: 'x' }, { Cookie: sidB }));
  assert.match(other.headers.get('location'), /err=BAD_MENU/);
});

test('名前に入れたタグは台帳でエスケープされる', async () => {
  const sid = await signup();
  await app.request('/r/akari/book', form({ menu: menuId('akari'), date: '2026-12-10', time: '11:00', name: '<script>alert(1)</script>', tel: '090-1234-5678' }));
  const t = await (await app.request('/admin?date=2026-12-10', { headers: { Cookie: sid } })).text();
  assert.ok(!t.includes('<script>alert(1)'));
  assert.ok(t.includes('&lt;script&gt;alert(1)'));
});

test('別のサイトからのフォーム送信は拒否する', async () => {
  const sid = await signup();
  const r = await app.request('http://localhost/admin/bookings', form({ date: '2026-12-10', start: '10:00', menu_id: menuId('akari'), name: 'x' },
    { Cookie: sid, Origin: 'https://evil.example', Host: 'localhost' }));
  assert.equal(r.status, 403);
});

test('メモ保存のあとは台帳の中にだけ戻る', async () => {
  const sid = await signup();
  const add = await app.request('/admin/bookings', form({ date: '2026-12-10', start: '10:00', menu_id: menuId('akari'), name: 'x' }, { Cookie: sid }));
  const b = R.bookingById(db, R.shopBySlug(db, 'akari').id, Number(/b=(\d+)/.exec(add.headers.get('location'))[1]));
  const r = await app.request(`/admin/customers/${b.customer_id}/memo`, form({ memo: 'ok', back: 'https://evil.example/' }, { Cookie: sid }));
  assert.equal(r.headers.get('location'), '/admin?msg=memo');
});

test('設定：営業時間・定休日・メニュー', async () => {
  const sid = await signup();
  await app.request('/admin/settings/shop', form([['name', '灯'], ['tel', '03-0000-0000'], ['open', '9:00'], ['close', '18:00'], ['closed', '1'], ['closed', '2']], { Cookie: sid }));
  const shop = R.shopBySlug(db, 'akari');
  assert.deepEqual([shop.open_min, shop.close_min, shop.closed_days], [540, 1080, '1,2']);
  const bad = await app.request('/admin/menus', form({ name: '眉カット', minutes: '45', price: '1000' }, { Cookie: sid }));
  assert.match(bad.headers.get('location'), /err=BAD_INPUT/);
  await app.request('/admin/menus', form({ name: '眉カット', minutes: '30', price: '1000' }, { Cookie: sid }));
  assert.ok(R.listMenus(db, shop.id).some((m) => m.name === '眉カット'));
  const js = await app.request('/admin/settings/line', form({ line_friend_url: 'javascript:alert(1)' }, { Cookie: sid }));
  assert.match(js.headers.get('location'), /err=BAD_INPUT/);
});

function setupLine() {
  const shop = R.shopBySlug(db, 'akari');
  R.updateLine(db, shop.id, { line_token: 'tok', line_secret: 'sec', line_friend_url: 'https://lin.ee/abc' });
}
const hook = (body, secret = 'sec') => app.request('/line/webhook/akari', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-line-signature': createHmac('sha256', secret).update(body).digest('base64') }, body,
});

test('LINE：署名のない通知は拒否し、予約番号でお客さまとつながる', async () => {
  await signup();
  setupLine();
  const res = await app.request('/r/akari/book', form({ menu: menuId('akari'), date: '2026-12-10', time: '11:00', name: '鈴木 花子', tel: '090-1234-5678' }));
  const code = res.headers.get('location').split('/').pop();
  const done = await (await app.request(res.headers.get('location'))).text();
  assert.match(done, /LINEで友だち追加/);

  const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'U1' }, message: { type: 'text', text: `予約番号 ${code.toLowerCase()}` } }] });
  assert.equal((await hook(body, 'wrong')).status, 401);
  assert.equal((await hook(body)).status, 200);
  const c = R.listCustomers(db, R.shopBySlug(db, 'akari').id)[0];
  assert.equal(R.customerById(db, R.shopBySlug(db, 'akari').id, c.id).line_user_id, 'U1');
  assert.equal(sent.length, 1);
  assert.match(sent[0].body.messages[0].text, /連携ができました/);
});

test('前日のお知らせは連携済みの人に一度だけ送る', async () => {
  await signup();
  setupLine();
  const res = await app.request('/r/akari/book', form({ menu: menuId('akari'), date: '2026-12-10', time: '11:00', name: '鈴木 花子', tel: '090-1234-5678' }));
  const code = res.headers.get('location').split('/').pop();
  await hook(JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'U1' }, message: { type: 'text', text: code } }] }));
  sent = [];
  assert.equal(await sendDayBeforeReminders(db, { now: NOW, fetchImpl: fakeFetch }), 1);
  assert.equal(sent[0].body.to, 'U1');
  assert.match(sent[0].body.messages[0].text, /明日 12\/10\(木\) 11:00/);
  assert.equal(await sendDayBeforeReminders(db, { now: NOW, fetchImpl: fakeFetch }), 0);
  // 夜は送らない
  assert.equal(await sendDayBeforeReminders(db, { now: new Date('2026-12-09T13:00:00Z'), fetchImpl: fakeFetch }), 0);
});

test('再来店：いつもの間隔を過ぎた人が出て、連絡済みにすると消える', async () => {
  const sid = await signup();
  const shop = R.shopBySlug(db, 'akari');
  const m = menuId('akari');
  for (const date of ['2026-09-02', '2026-10-01']) {
    const r = R.createBooking(db, { shop, menuId: m, date, start: 600, source: 'shop', name: '佐藤 美咲', tel: '090-1111-2222', today: '2026-09-01', nowMin: 0 });
    R.setStatus(db, shop.id, r.id, 'done');
  }
  const page = await (await app.request('/admin/remind', { headers: { Cookie: sid } })).text();
  assert.match(page, /佐藤 美咲/);
  assert.match(page, /前回のご来店から69日/);
  const c = R.listCustomers(db, shop.id)[0];
  await app.request(`/admin/remind/${c.id}/done`, form({}, { Cookie: sid }));
  const after = await (await app.request('/admin/remind', { headers: { Cookie: sid } })).text();
  assert.doesNotMatch(after, /佐藤 美咲/);
});
