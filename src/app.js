import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import * as R from './repo.js';
import * as V from './views.js';
import { CSS } from './style.js';
import { freeSlots, isOpenDay, HORIZON_DAYS } from './slots.js';
import { todayJST, nowMinJST, isYmd, addDays, parseHm, hm, md } from './time.js';
import { hashPassword, verifyPassword, createSession, sessionShopId, destroySession, limiter, SESSION_DAYS } from './auth.js';
import * as line from './line.js';

const MSG = {
  added: '予約を入れました', done: '来店済みにしました', booked: '元に戻しました', canceled: '予約を取り消しました',
  memo: 'メモを保存しました', saved: '保存しました', sent: 'LINEで送りました', marked: '連絡済みにしました',
  welcome: 'ようこそ。まず営業時間とメニューを確かめてください',
};
const ERR = {
  TAKEN: 'その時間はすでに埋まっています', CLOSED: '定休日です', OUT_OF_HOURS: '営業時間外です', PAST: '過ぎた日時には入れられません',
  TOO_FAR: 'その日はまだ予約を受け付けていません', BAD_MENU: 'メニューを選び直してください', BAD_TIME: '時刻を選び直してください',
  BAD_CUSTOMER: 'お客さまを選び直してください', NAME: 'お名前を入れてください', LINE_FAIL: 'LINEで送れませんでした。LINE連携の設定を確かめてください',
  BAD_INPUT: '入力内容を確かめてください', NOT_FOUND: '予約が見つかりません',
};
const DUMMY_HASH = hashPassword('dummy-password-for-timing');
const STATUSES = new Set(['done', 'booked', 'canceled']);
const toInt = (s) => (/^\d{1,9}$/.test(String(s ?? '')) ? Number(s) : null);
const str = (s, max) => String(s ?? '').trim().slice(0, max);
const ipOf = (c) => (c.req.header('x-forwarded-for') || '').split(',')[0].trim() || 'local';

export function revisitMessage(shop, r, baseUrl) {
  return `${r.customer.name}さま\nいつも${shop.name}をご利用いただきありがとうございます。前回のご来店から${r.since}日ほど経ちました。そろそろ${r.lastMenu}の時期かと思い、ご連絡しました。\nご予約はこちらから：${baseUrl}/r/${shop.slug}`;
}

export function createApp({ db, now = () => new Date(), fetchImpl = globalThis.fetch, secureCookie = false, baseUrl = '' } = {}) {
  const app = new Hono();
  const loginLimit = limiter(10, 15 * 60e3);
  const signupLimit = limiter(5, 60 * 60e3);
  const bookLimit = limiter(20, 60 * 60e3);
  const base = (c) => baseUrl || `${c.req.header('x-forwarded-proto') || new URL(c.req.url).protocol.replace(':', '')}://${c.req.header('host')}`;
  const clock = () => { const d = now(); return { today: todayJST(d), nowMin: nowMinJST(d) }; };

  app.use('*', async (c, next) => {
    // 別のサイトから送られたフォームは受け付けない（LINE の Webhook は署名で確かめるので除く）
    if (c.req.method === 'POST' && !c.req.path.startsWith('/line/')) {
      const origin = c.req.header('origin');
      if (origin && origin !== 'null') {
        let host = '';
        try { host = new URL(origin).host; } catch {}
        if (host !== c.req.header('host')) return c.text('Forbidden', 403);
      }
    }
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'same-origin');
    c.header('X-Frame-Options', 'DENY');
    c.header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  });

  app.get('/style.css', (c) => c.body(CSS, 200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }));
  app.get('/healthz', (c) => c.text('ok'));
  app.get('/', (c) => c.html(V.landing()));

  // ---------- 登録・ログイン ----------
  const startSession = (c, shopId) => setCookie(c, 'sid', createSession(db, shopId), {
    httpOnly: true, sameSite: 'Lax', secure: secureCookie, path: '/', maxAge: SESSION_DAYS * 86400,
  });

  app.get('/signup', (c) => c.html(V.signupPage({})));
  app.post('/signup', async (c) => {
    const b = await c.req.parseBody();
    const v = { name: str(b.name, 60), slug: str(b.slug, 30).toLowerCase(), email: str(b.email, 200).toLowerCase() };
    const pw = String(b.password ?? '');
    const fail = (error) => c.html(V.signupPage({ error, v }), 400);
    if (!signupLimit(ipOf(c))) return fail('しばらく時間をおいてお試しください');
    if (!v.name) return fail('お店の名前を入れてください');
    if (!/^[a-z0-9-]{3,30}$/.test(v.slug) || R.RESERVED_SLUGS.has(v.slug)) return fail('予約ページのURLに使えない文字列です');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return fail('メールアドレスを確かめてください');
    if (pw.length < 8 || pw.length > 200) return fail('パスワードは8文字以上にしてください');
    if (R.shopBySlug(db, v.slug)) return fail('そのURLはすでに使われています');
    if (R.shopByEmail(db, v.email)) return fail('そのメールアドレスはすでに登録されています');
    const id = R.createShop(db, { ...v, pwHash: hashPassword(pw) });
    startSession(c, id);
    return c.redirect('/admin/settings?msg=welcome', 303);
  });

  app.get('/login', (c) => c.html(V.loginPage({})));
  app.post('/login', async (c) => {
    const b = await c.req.parseBody();
    const email = str(b.email, 200).toLowerCase();
    if (!loginLimit(ipOf(c))) return c.html(V.loginPage({ error: 'しばらく時間をおいてお試しください', email }), 429);
    const shop = R.shopByEmail(db, email);
    const ok = verifyPassword(String(b.password ?? ''), shop ? shop.pw_hash : DUMMY_HASH);
    if (!shop || !ok) return c.html(V.loginPage({ error: 'メールアドレスかパスワードが違います', email }), 401);
    startSession(c, shop.id);
    return c.redirect('/admin', 303);
  });

  app.post('/logout', (c) => {
    destroySession(db, getCookie(c, 'sid'));
    deleteCookie(c, 'sid', { path: '/' });
    return c.redirect('/', 303);
  });

  // ---------- 店主の画面 ----------
  app.use('/admin/*', async (c, next) => {
    const id = sessionShopId(db, getCookie(c, 'sid'));
    const shop = id && R.shopById(db, id);
    if (!shop) return c.req.method === 'GET' ? c.redirect('/login') : c.text('Unauthorized', 401);
    c.set('shop', shop);
    await next();
  });

  const flashOf = (c) => {
    const q = c.req.query();
    if (q.err && ERR[q.err]) return { err: 1, text: ERR[q.err] };
    if (q.msg === 'canceled' && toInt(q.id)) {
      return { text: MSG.canceled, undo: V.undoForm(q.id) };
    }
    return MSG[q.msg] ? { text: MSG[q.msg] } : null;
  };

  const adminSlots = (shop, date, menuId) => {
    const menu = R.menuById(db, shop.id, menuId);
    if (!menu) return [];
    return freeSlots({ shop, date, minutes: menu.minutes, busy: R.busyOn(db, shop.id, date), ...clock(), admin: true });
  };

  app.get('/admin', (c) => {
    const shop = c.get('shop');
    const { today } = clock();
    const q = c.req.query();
    const date = isYmd(q.date) ? q.date : today;
    const start = date >= today && date <= addDays(today, 9) ? today : date;
    const counts = R.countsByDay(db, shop.id, start, addDays(start, 9));
    const days = Array.from({ length: 10 }, (_, k) => {
      const d = addDays(start, k);
      return { date: d, open: isOpenDay(shop, d), n: counts[d] || 0 };
    });
    if (!days.some((d) => d.date === date)) days.unshift({ date, open: isOpenDay(shop, date), n: 0 });
    const list = R.bookingsOn(db, shop.id, date);
    const sel = toInt(q.b) ? list.find((b) => b.id === toInt(q.b)) : null;
    const menus = R.listMenus(db, shop.id);
    const firstActive = menus.find((m) => m.active);
    return c.html(V.ledgerPage({
      shop, date, today, days, list, sel, visits: sel ? R.visitsOf(db, sel.customer_id) : [],
      menus, customers: R.listCustomers(db, shop.id), slots: firstActive ? adminSlots(shop, date, firstActive.id) : [], flash: flashOf(c),
    }));
  });

  app.get('/admin/api/slots', (c) => {
    const shop = c.get('shop');
    const { date, menu } = c.req.query();
    if (!isYmd(date) || !toInt(menu)) return c.json({ slots: [] }, 400);
    return c.json({ slots: adminSlots(shop, date, toInt(menu)).map(hm) });
  });

  app.post('/admin/bookings', async (c) => {
    const shop = c.get('shop');
    const b = await c.req.parseBody();
    const date = isYmd(b.date) ? b.date : clock().today;
    const back = (q) => c.redirect(`/admin?date=${date}&${q}`, 303);
    const start = parseHm(b.start);
    const customerId = toInt(b.customer_id);
    const name = str(b.name, 60);
    if (start == null || !toInt(b.menu_id)) return back('err=BAD_INPUT');
    if (!customerId && !name) return back('err=NAME');
    try {
      const r = R.createBooking(db, { shop, menuId: toInt(b.menu_id), date, start, source: 'shop', customerId, name, tel: str(b.tel, 20), ...clock() });
      return back(`b=${r.id}&msg=added`);
    } catch (e) {
      if (e instanceof R.BookingError) return back(`err=${e.code}`);
      throw e;
    }
  });

  app.post('/admin/bookings/:id/:status', (c) => {
    const shop = c.get('shop');
    const id = toInt(c.req.param('id'));
    const status = c.req.param('status');
    if (!id || !STATUSES.has(status)) return c.notFound();
    let b;
    try {
      b = R.setStatus(db, shop.id, id, status);
    } catch (e) {
      if (!(e instanceof R.BookingError)) throw e;
      const bk = R.bookingById(db, shop.id, id);
      return c.redirect(`/admin?date=${bk ? bk.date : ''}&err=${e.code}`, 303);
    }
    return c.redirect(status === 'canceled' ? `/admin?date=${b.date}&msg=canceled&id=${id}` : `/admin?date=${b.date}&b=${id}&msg=${status}`, 303);
  });

  app.post('/admin/customers/:id/memo', async (c) => {
    const shop = c.get('shop');
    const b = await c.req.parseBody();
    const id = toInt(c.req.param('id'));
    if (id) R.setMemo(db, shop.id, id, String(b.memo ?? '').slice(0, 2000));
    const back = String(b.back || '');
    const safe = /^\/admin(\?[\w=&-]*)?$/.test(back) ? back : '/admin';
    return c.redirect(`${safe}${safe.includes('?') ? '&' : '?'}msg=memo`, 303);
  });

  // ---------- 再来店 ----------
  const dueWithMessages = (c, shop) => R.dueCustomers(db, shop.id, clock().today)
    .map((r) => ({ ...r, message: revisitMessage(shop, r, base(c)) }));

  app.get('/admin/remind', (c) => {
    const shop = c.get('shop');
    return c.html(V.remindPage({ shop, items: dueWithMessages(c, shop), flash: flashOf(c) }));
  });

  app.post('/admin/remind/:id/send', async (c) => {
    const shop = c.get('shop');
    const id = toInt(c.req.param('id'));
    const r = dueWithMessages(c, shop).find((x) => x.customer.id === id);
    if (!r || !r.customer.line_user_id || !shop.line_token) return c.redirect('/admin/remind?err=LINE_FAIL', 303);
    try {
      await line.push(fetchImpl, shop.line_token, r.customer.line_user_id, r.message);
    } catch (e) {
      console.error(e.message);
      return c.redirect('/admin/remind?err=LINE_FAIL', 303);
    }
    R.markReminded(db, shop.id, id, clock().today);
    return c.redirect('/admin/remind?msg=sent', 303);
  });

  app.post('/admin/remind/:id/done', (c) => {
    const id = toInt(c.req.param('id'));
    if (id) R.markReminded(db, c.get('shop').id, id, clock().today);
    return c.redirect('/admin/remind?msg=marked', 303);
  });

  // ---------- 設定 ----------
  app.get('/admin/settings', (c) => {
    const shop = c.get('shop');
    return c.html(V.settingsPage({ shop, menus: R.listMenus(db, shop.id), flash: flashOf(c), baseUrl: base(c) }));
  });

  app.post('/admin/settings/shop', async (c) => {
    const shop = c.get('shop');
    const b = await c.req.parseBody({ all: true });
    const open = parseHm(b.open), close = parseHm(b.close);
    const closed = [b.closed ?? []].flat().map(toInt).filter((x) => x != null && x <= 6);
    const name = str(b.name, 60);
    if (!name || open == null || close == null || open % 30 || close % 30 || open >= close) return c.redirect('/admin/settings?err=BAD_INPUT', 303);
    R.updateShop(db, shop.id, { name, tel: str(b.tel, 20), open_min: open, close_min: close, closed_days: [...new Set(closed)].sort().join(',') });
    return c.redirect('/admin/settings?msg=saved', 303);
  });

  app.post('/admin/settings/line', async (c) => {
    const shop = c.get('shop');
    const b = await c.req.parseBody();
    if (b.clear) {
      R.updateLine(db, shop.id, {});
      return c.redirect('/admin/settings?msg=saved', 303);
    }
    const url = str(b.line_friend_url, 200);
    if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) return c.redirect('/admin/settings?err=BAD_INPUT', 303);
    R.updateLine(db, shop.id, {
      line_token: str(b.line_token, 500) || shop.line_token,
      line_secret: str(b.line_secret, 200) || shop.line_secret,
      line_friend_url: url,
    });
    return c.redirect('/admin/settings?msg=saved', 303);
  });

  const saveMenu = async (c, id) => {
    const shop = c.get('shop');
    const b = await c.req.parseBody();
    const name = str(b.name, 40), minutes = toInt(b.minutes), price = toInt(b.price);
    if (!name || !minutes || minutes % 30 || minutes > 480 || price == null || price > 1e6) return c.redirect('/admin/settings?err=BAD_INPUT', 303);
    if (id && !R.menuById(db, shop.id, id)) return c.notFound();
    R.saveMenu(db, shop.id, id, { name, minutes, price, active: !!b.active });
    return c.redirect('/admin/settings?msg=saved', 303);
  };
  app.post('/admin/menus', (c) => saveMenu(c, null));
  app.post('/admin/menus/:id', (c) => {
    const id = toInt(c.req.param('id'));
    return id ? saveMenu(c, id) : c.notFound();
  });

  // ---------- お客さま向けの予約 ----------
  const publicDates = (shop, today) => Array.from({ length: 14 }, (_, k) => {
    const d = addDays(today, k);
    return { date: d, open: isOpenDay(shop, d) };
  });
  const webSlots = (shop, date, menu) =>
    freeSlots({ shop, date, minutes: menu.minutes, busy: R.busyOn(db, shop.id, date), ...clock() });

  app.get('/r/:slug', (c) => {
    const shop = R.shopBySlug(db, c.req.param('slug'));
    if (!shop) return c.html(V.notFound(), 404);
    const q = c.req.query();
    const menus = R.listMenus(db, shop.id, true);
    const menu = menus.find((m) => m.id === toInt(q.menu));
    if (!menu) return c.html(V.bookMenus({ shop, menus }));
    const { today } = clock();
    const dates = publicDates(shop, today);
    const date = isYmd(q.date) && q.date >= today && q.date <= addDays(today, HORIZON_DAYS)
      ? q.date : (dates.find((d) => d.open && webSlots(shop, d.date, menu).length) || dates.find((d) => d.open) || dates[0]).date;
    if (!dates.some((d) => d.date === date)) dates.push({ date, open: isOpenDay(shop, date) });
    const slots = webSlots(shop, date, menu);
    const start = parseHm(q.time);
    if (start != null && slots.includes(start)) return c.html(V.bookForm({ shop, menu, date, start }));
    return c.html(V.bookSlots({ shop, menu, date, dates, slots }));
  });

  app.post('/r/:slug/book', async (c) => {
    const shop = R.shopBySlug(db, c.req.param('slug'));
    if (!shop) return c.html(V.notFound(), 404);
    const b = await c.req.parseBody();
    const menu = R.menuById(db, shop.id, toInt(b.menu));
    const start = parseHm(b.time);
    if (!menu || !menu.active || !isYmd(b.date) || start == null) return c.redirect(`/r/${shop.slug}`, 303);
    const v = { name: str(b.name, 60), tel: str(b.tel, 20) };
    const again = (error, status = 400) => c.html(V.bookForm({ shop, menu, date: b.date, start, error, v }), status);
    if (b.website) return c.text('Bad Request', 400);
    if (!bookLimit(ipOf(c))) return again('しばらく時間をおいてお試しください', 429);
    if (!v.name) return again('お名前を入れてください');
    if ((R.telNorm(v.tel) || '').length < 10) return again('電話番号を確かめてください');
    try {
      const r = R.createBooking(db, { shop, menuId: menu.id, date: b.date, start, source: 'web', ...v, ...clock() });
      return c.redirect(`/r/${shop.slug}/done/${r.code}`, 303);
    } catch (e) {
      if (!(e instanceof R.BookingError)) throw e;
      if (e.code === 'TAKEN') return again('申し訳ありません。その時間はたった今埋まりました。日時を選び直してください', 409);
      return again(ERR[e.code] || ERR.BAD_INPUT);
    }
  });

  app.get('/r/:slug/done/:code', (c) => {
    const shop = R.shopBySlug(db, c.req.param('slug'));
    const b = shop && R.bookingByCode(db, shop.id, c.req.param('code'));
    if (!b || b.status === 'canceled') return c.html(V.notFound(), 404);
    return c.html(V.bookDone({ shop, b }));
  });

  // ---------- LINE Webhook ----------
  app.post('/line/webhook/:slug', async (c) => {
    const shop = R.shopBySlug(db, c.req.param('slug'));
    const body = await c.req.text();
    if (!shop || !line.verifySignature(shop.line_secret, body, c.req.header('x-line-signature'))) return c.text('Unauthorized', 401);
    let events = [];
    try { events = JSON.parse(body).events || []; } catch { return c.text('Bad Request', 400); }
    for (const ev of events) {
      const say = (text) => ev.replyToken && shop.line_token
        ? line.reply(fetchImpl, shop.line_token, ev.replyToken, text).catch((e) => console.error(e.message)) : null;
      if (ev.type === 'follow') {
        await say(`${shop.name}です。友だち追加ありがとうございます。\nネット予約のあとに表示される予約番号（6文字）をこのトークに送ると、前日にご予約のお知らせが届きます。`);
      } else if (ev.type === 'message' && ev.message?.type === 'text' && ev.source?.userId) {
        const m = /[A-Z0-9]{6}/.exec(String(ev.message.text).toUpperCase().replace(/\s/g, ''));
        const b = m && R.bookingByCode(db, shop.id, m[0]);
        if (b && b.status !== 'canceled') {
          R.linkLine(db, shop.id, b.customer_id, ev.source.userId);
          await say(`${b.customer_name}さま、LINEの連携ができました。\n${md(b.date)} ${hm(b.start_min)}〜 ${b.menu_name}\n前日にこちらでお知らせします。`);
        } else if (m) {
          await say('予約番号が見つかりませんでした。予約完了画面の6文字の番号をお確かめください。');
        }
      }
    }
    return c.text('ok');
  });

  app.notFound((c) => c.html(V.notFound(), 404));
  app.onError((e, c) => {
    console.error(e);
    return c.text('エラーが起きました。時間をおいてお試しください。', 500);
  });
  return app;
}
