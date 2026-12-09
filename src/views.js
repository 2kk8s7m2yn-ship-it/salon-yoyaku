import { html, raw, yen } from './html.js';
import { hm, md, WD, weekday, todayJST } from './time.js';

const FONT = 'https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap';

export function layout({ title, body, shop, active, pub = false, narrow = false }) {
  const nav = shop ? html`<nav>
      <a href="/admin" class="${active === 'ledger' ? 'on' : ''}">台帳</a>
      <a href="/admin/remind" class="${active === 'remind' ? 'on' : ''}">再来店</a>
      <a href="/admin/settings" class="${active === 'settings' ? 'on' : ''}">設定</a>
      <a href="/r/${shop.slug}" target="_blank" rel="noopener">予約ページ</a>
      <form method="post" action="/logout"><button>ログアウト</button></form>
    </nav>` : '';
  return `<!DOCTYPE html>${html`<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="${FONT}">
<link rel="stylesheet" href="/style.css"></head><body>
${pub ? body : html`<header><a class="logo" href="${shop ? '/admin' : '/'}"><span class="han">予</span>ひとりサロン予約帳</a>${nav}</header>
<main class="${narrow ? 'narrow' : ''}">${body}</main>`}
</body></html>`}`;
}

const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}時間${m % 60 ? `${m % 60}分` : ''}` : `${m}分`);
const flashBox = (f) => f && html`<div class="flash ${f.err ? 'err' : ''}"><span>${f.text}</span>${f.undo || ''}</div>`;

// ---------- 公開ページ ----------
export const landing = () => layout({ title: 'ひとりサロン予約帳', body: html`
<section class="lp"><div>
  <h1>一人で営むサロンの、予約と顧客台帳</h1>
  <p>LINEに貼るだけのネット予約、電話予約と一緒に見られる台帳、そろそろ来店の時期のお客さまへのお知らせ。施術中に電話へ出られない悩みを減らします。</p>
  <div class="btns"><a class="btn r" href="/signup">お店を登録する</a><a class="btn o" href="/login">ログイン</a></div>
</div><div class="panel"><h2>できること</h2><ul>
  <li>お客さまはリンクから3ステップで予約。アプリも会員登録もいりません</li>
  <li>ネット予約と電話予約を一つの台帳で管理。二重予約は起きません</li>
  <li>来店履歴とカルテのメモをお客さまごとに保存</li>
  <li>LINEで前日のお知らせと再来店のご案内を送信</li>
</ul></div></section>` });

export const signupPage = ({ error, v = {} }) => layout({ title: 'お店を登録', narrow: true, body: html`
<h1>お店を登録</h1>${flashBox(error && { err: 1, text: error })}
<form method="post" action="/signup">
  <label for="name">お店の名前</label><input id="name" name="name" required maxlength="60" value="${v.name || ''}">
  <label for="slug">予約ページのURL（半角英小文字・数字・ハイフン、3〜30文字）</label>
  <input id="slug" name="slug" required pattern="[a-z0-9\\-]{3,30}" value="${v.slug || ''}" placeholder="akari">
  <p class="note">例：akari にすると予約ページは /r/akari になります。</p>
  <label for="email">メールアドレス</label><input id="email" name="email" type="email" required autocomplete="email" value="${v.email || ''}">
  <label for="password">パスワード（8文字以上）</label><input id="password" name="password" type="password" required minlength="8" autocomplete="new-password">
  <div class="btns"><button class="btn r w">登録する</button></div>
</form><p class="note" style="margin-top:16px">登録済みの方は<a href="/login">ログイン</a></p>` });

export const loginPage = ({ error, email = '' }) => layout({ title: 'ログイン', narrow: true, body: html`
<h1>ログイン</h1>${flashBox(error && { err: 1, text: error })}
<form method="post" action="/login">
  <label for="email">メールアドレス</label><input id="email" name="email" type="email" required autocomplete="email" value="${email}">
  <label for="password">パスワード</label><input id="password" name="password" type="password" required autocomplete="current-password">
  <div class="btns"><button class="btn w">ログイン</button></div>
</form><p class="note" style="margin-top:16px">はじめての方は<a href="/signup">お店を登録</a></p>` });

export const notFound = () => layout({ title: 'ページが見つかりません', narrow: true, body: html`<h1>ページが見つかりません</h1><p><a href="/">トップへ戻る</a></p>` });

// ---------- 台帳 ----------
export function ledgerPage({ shop, date, today, days, list, sel, visits, menus, customers, slots, flash }) {
  const rev = list.reduce((s, b) => s + b.price, 0);
  const used = list.reduce((s, b) => s + b.end_min - b.start_min, 0);
  const freeMin = Math.max(0, shop.close_min - shop.open_min - used);
  const [, m, d] = date.split('-').map(Number);
  let rows = [];
  if (!days.find((x) => x.date === date)?.open && !list.length) rows = html`<div class="closed">定休日です</div>`;
  else {
    let cur = shop.open_min;
    const gap = (a, b) => html`<div class="row gap"><span class="t">${hm(a)}</span><span class="who">空き ${dur(b - a)}</span></div>`;
    for (const b of list) {
      if (b.start_min > cur) rows.push(gap(cur, b.start_min));
      const tag = b.status === 'done' ? html`<span class="tag g">来店済み</span>` : b.source === 'web' ? html`<span class="tag">ネット予約</span>` : html`<span class="tag g">電話</span>`;
      rows.push(html`<a class="row ${sel?.id === b.id ? 'sel' : ''} ${b.status === 'done' ? 'done' : ''}" href="/admin?date=${date}&b=${b.id}">
        <span class="t">${hm(b.start_min)}</span><span class="who"><b>${b.customer_name}</b><span>${b.menu_name}・〜${hm(b.end_min)}</span></span>${tag}</a>`);
      cur = Math.max(cur, b.end_min);
    }
    if (cur < shop.close_min) rows.push(gap(cur, shop.close_min));
  }
  const panel = sel ? detail(sel, visits, date) : addForm({ date, menus, customers, slots, open: days.find((x) => x.date === date)?.open });
  return layout({ title: '台帳', shop, active: 'ledger', body: html`
<h1>${m}月${d}日（${WD[weekday(date)]}）${date === today ? 'の予約' : ''}</h1>
${flashBox(flash)}
<div class="days">${days.map((x) => html`<a class="day ${x.date === date ? 'on' : ''}" href="/admin?date=${x.date}">
  <small>${x.date === today ? '今日' : WD[weekday(x.date)]}</small><b>${Number(x.date.slice(8))}</b><small>${x.open ? `${x.n}件` : '定休'}</small></a>`)}</div>
<div class="sum"><div>予約<b>${list.length}件</b></div><div>見込み売上<b>${yen(rev)}</b></div>
  <div>空き時間<b>${dur(freeMin)}</b></div></div>
<div class="grid"><div class="book">${rows}</div><aside class="panel">${panel}</aside></div>
<script>${raw(SLOT_JS)}</script>` });
}

function detail(b, visits, date) {
  return html`<h2>${b.customer_name} さま</h2>
  <dl class="kv"><dt>時間</dt><dd>${hm(b.start_min)}〜${hm(b.end_min)}</dd><dt>メニュー</dt><dd>${b.menu_name}（${yen(b.price)}）</dd>
  <dt>電話</dt><dd>${b.customer_tel ? html`<a href="tel:${b.customer_tel}">${b.customer_tel}</a>` : '未登録'}</dd>
  <dt>予約番号</dt><dd>${b.code}</dd>
  <dt>来店</dt><dd>${visits.length ? `これまで${visits.length}回・前回 ${md(visits[0].date)}` : 'はじめて'}</dd></dl>
  ${visits.length ? html`<label>これまでの来店</label><ul class="hist">${visits.slice(0, 8).map((v) => html`<li>${md(v.date)} ${v.menu_name}</li>`)}</ul>` : ''}
  <form method="post" action="/admin/customers/${b.customer_id}/memo">
    <input type="hidden" name="back" value="/admin?date=${date}&b=${b.id}">
    <label for="memo">カルテのメモ</label><textarea id="memo" name="memo" maxlength="2000">${b.memo ?? ''}</textarea>
    <div class="btns"><button class="btn o">メモを保存</button></div></form>
  <div class="btns">
    ${b.status === 'booked' ? html`<form method="post" action="/admin/bookings/${b.id}/done"><button class="btn">来店済みにする</button></form>` : ''}
    ${b.status === 'done' ? html`<form method="post" action="/admin/bookings/${b.id}/booked"><button class="btn o">来店済みを戻す</button></form>` : ''}
    <form method="post" action="/admin/bookings/${b.id}/canceled"><button class="btn o">予約を取り消す</button></form>
    <a class="btn o" href="/admin?date=${date}">閉じる</a></div>`;
}

function addForm({ date, menus, customers, slots, open }) {
  if (!open) return html`<h2>定休日</h2><p class="note">ほかの日を選んでください。定休日は設定で変えられます。</p>`;
  const active = menus.filter((x) => x.active);
  return html`<h2>電話の予約を入れる</h2><p class="note">左の予約を選ぶと、お客さまのカルテが開きます。</p>
  <form method="post" action="/admin/bookings" id="addf">
    <input type="hidden" name="date" value="${date}">
    <label for="fc">お客さま</label><select id="fc" name="customer_id"><option value="">新しいお客さま</option>
      ${customers.map((c) => html`<option value="${c.id}">${c.name}${c.tel ? `（${c.tel}）` : ''}</option>`)}</select>
    <div id="newc"><label for="fn">お名前</label><input id="fn" name="name" maxlength="60" autocomplete="off">
    <label for="ft">電話番号</label><input id="ft" name="tel" inputmode="tel" maxlength="20" autocomplete="off"></div>
    <label for="fm">メニュー</label><select id="fm" name="menu_id" data-date="${date}">
      ${active.map((x) => html`<option value="${x.id}">${x.name}（${x.minutes}分・${yen(x.price)}）</option>`)}</select>
    <label for="fs">開始時刻</label><select id="fs" name="start">
      ${slots.length ? slots.map((s) => html`<option value="${hm(s)}">${hm(s)}</option>`) : html`<option value="">空きがありません</option>`}</select>
    <div class="btns"><button class="btn r" id="fadd" ${slots.length ? '' : 'disabled'}>予約を入れる</button></div>
  </form>`;
}

// メニューを変えたときに開始時刻の候補を取り直す（JavaScript なしでも送信時にサーバーで確認する）
const SLOT_JS = `{const fm=document.getElementById('fm'),fs=document.getElementById('fs'),fc=document.getElementById('fc'),nc=document.getElementById('newc'),fb=document.getElementById('fadd');
if(fc){const t=()=>{nc.hidden=!!fc.value};fc.addEventListener('change',t);t()}
if(fm){fm.addEventListener('change',async()=>{try{const r=await fetch('/admin/api/slots?date='+encodeURIComponent(fm.dataset.date)+'&menu='+encodeURIComponent(fm.value));const j=await r.json();
fs.replaceChildren(...(j.slots.length?j.slots.map(s=>new Option(s,s)):[new Option('空きがありません','')]));fb.disabled=!j.slots.length}catch(e){}})}}`;

// ---------- 再来店 ----------
export function remindPage({ shop, items, flash }) {
  return layout({ title: '再来店のお知らせ', shop, active: 'remind', body: html`
<h1>そろそろ来店の時期のお客さま ${items.length}人</h1>${flashBox(flash)}
<p class="note">いつもの来店間隔から目安日を計算し、まだ次の予約がない人を表示します。お知らせを送った人は30日間表示しません。</p>
<div class="cards">${items.length ? items.map((r) => html`<div class="card">
  <h3>${r.customer.name} さま <span class="tag ${r.left < 0 ? '' : 'g'}">${r.left < 0 ? `${-r.left}日過ぎ` : r.left === 0 ? '今日' : `あと${r.left}日`}</span></h3>
  <p class="note">前回 ${md(r.last)}・${r.lastMenu}・来店${r.visits}回・いつもの間隔は約${r.interval}日</p>
  <div class="msg" id="m${r.customer.id}">${r.message}</div>
  <div class="btns" style="margin-top:0">
    ${r.customer.line_user_id && shop.line_token ? html`<form method="post" action="/admin/remind/${r.customer.id}/send"><button class="btn r">LINEで送る</button></form>`
      : html`<button type="button" class="btn r" data-copy="m${r.customer.id}">文面をコピー</button>`}
    <form method="post" action="/admin/remind/${r.customer.id}/done"><button class="btn o">連絡済みにする</button></form>
  </div></div>`) : html`<p class="note">今はお知らせが必要なお客さまはいません。</p>`}</div>
<script>${raw(`document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=document.getElementById(b.dataset.copy).textContent;
navigator.clipboard.writeText(t).then(()=>{b.textContent='コピーしました';setTimeout(()=>b.textContent='文面をコピー',2000)},()=>{b.textContent='文面を選んでコピーしてください'})})`)}</script>` });
}

// ---------- 設定 ----------
export function settingsPage({ shop, menus, flash, baseUrl }) {
  const closed = new Set(String(shop.closed_days).split(',').filter(Boolean).map(Number));
  const times = [];
  for (let t = 360; t <= 1380; t += 30) times.push(t);
  const sel = (name, v) => html`<select id="${name}" name="${name}">${times.map((t) => html`<option value="${hm(t)}" ${t === v ? 'selected' : ''}>${hm(t)}</option>`)}</select>`;
  const url = `${baseUrl}/r/${shop.slug}`;
  return layout({ title: '設定', shop, active: 'settings', body: html`
<h1>設定</h1>${flashBox(flash)}
<div class="set">
<section class="panel"><h2>お店の情報と営業時間</h2>
<p class="note">予約ページのURL：<code>${url}</code><br>このURLをLINE公式アカウントのリッチメニューやInstagramのプロフィールに貼ってください。</p>
<form method="post" action="/admin/settings/shop">
  <label for="name">お店の名前</label><input id="name" name="name" required maxlength="60" value="${shop.name}">
  <label for="tel">電話番号（予約完了画面に表示）</label><input id="tel" name="tel" inputmode="tel" maxlength="20" value="${shop.tel}">
  <div class="two"><div><label for="open">開店</label>${sel('open', shop.open_min)}</div><div><label for="close">閉店</label>${sel('close', shop.close_min)}</div></div>
  <label>定休日</label><div class="wk">${[...WD].map((w, i) => html`<label class="chk"><input type="checkbox" name="closed" value="${i}" ${closed.has(i) ? 'checked' : ''}>${w}</label>`)}</div>
  <div class="btns"><button class="btn">保存</button></div>
</form></section>
<section class="panel"><h2>メニュー</h2><p class="note">所要時間は30分単位です。「受付」を外すとネット予約に表示されません。</p>
<div class="mrow note mhead"><span>メニュー名</span><span>所要時間（分）</span><span>料金（円）</span></div>
${menus.map((x) => html`<form method="post" action="/admin/menus/${x.id}" class="mrow">
  <input name="name" required maxlength="40" value="${x.name}" aria-label="メニュー名">
  <input name="minutes" type="number" min="30" max="480" step="30" required value="${x.minutes}" aria-label="所要時間（分）">
  <input name="price" type="number" min="0" max="1000000" step="100" required value="${x.price}" aria-label="料金（円）">
  <label class="chk"><input type="checkbox" name="active" value="1" ${x.active ? 'checked' : ''}>受付</label>
  <button class="btn o">保存</button></form>`)}
<form method="post" action="/admin/menus" class="mrow">
  <input name="name" required maxlength="40" placeholder="新しいメニュー" aria-label="メニュー名">
  <input name="minutes" type="number" min="30" max="480" step="30" required value="60" aria-label="所要時間（分）">
  <input name="price" type="number" min="0" max="1000000" step="100" required placeholder="料金" aria-label="料金（円）">
  <span></span><button class="btn">追加</button></form>
</section>
<section class="panel"><h2>LINE連携</h2>
<p class="note">LINE Developers で Messaging API チャネルを作り、次の値を入れてください。Webhook URL には <code>${baseUrl}/line/webhook/${shop.slug}</code> を設定します。お客さまが友だち追加して予約番号を送ると、前日のお知らせと再来店のご案内がLINEで届くようになります。</p>
<form method="post" action="/admin/settings/line">
  <label for="lt">チャネルアクセストークン（長期）</label><input id="lt" name="line_token" type="password" autocomplete="off" placeholder="${shop.line_token ? '設定済み（変えるときだけ入力）' : ''}">
  <label for="ls">チャネルシークレット</label><input id="ls" name="line_secret" type="password" autocomplete="off" placeholder="${shop.line_secret ? '設定済み（変えるときだけ入力）' : ''}">
  <label for="lf">友だち追加URL（例：https://lin.ee/xxxx）</label><input id="lf" name="line_friend_url" type="url" maxlength="200" value="${shop.line_friend_url || ''}">
  <label class="chk"><input type="checkbox" name="clear" value="1">LINE連携を解除する</label>
  <div class="btns"><button class="btn">保存</button></div>
</form></section>
</div>` });
}

// ---------- お客さま向けの予約 ----------
function pubLayout(shop, step, body, title) {
  return layout({ title: `${title}｜${shop.name}`, pub: true, body: html`<div class="pub">
<div class="pub-top"><b>${shop.name}</b><small>ネット予約・24時間受付</small></div>
<div class="steps">${[0, 1, 2, 3].map((i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div>
<div class="pub-body">${body}</div></div>` });
}

export const bookMenus = ({ shop, menus }) => pubLayout(shop, 0, html`<h2>メニューを選んでください</h2>
${menus.length ? menus.map((x) => html`<a class="opt" href="/r/${shop.slug}?menu=${x.id}"><b>${x.name}</b><span>${x.minutes}分・${yen(x.price)}</span></a>`)
    : html`<p class="note">ただいまネット予約を受け付けていません。</p>`}
${shop.tel ? html`<p class="note" style="margin-top:20px">お電話でのご予約：<a href="tel:${shop.tel}">${shop.tel}</a></p>` : ''}`, 'メニュー');

export function bookSlots({ shop, menu, date, dates, slots }) {
  return pubLayout(shop, 1, html`<a class="back" href="/r/${shop.slug}">← ${menu.name}</a><h2>日時を選んでください</h2>
<div class="days">${dates.map((x) => html`<a class="day ${x.date === date ? 'on' : ''} ${x.open ? '' : 'off'}" href="/r/${shop.slug}?menu=${menu.id}&date=${x.date}">
  <small>${WD[weekday(x.date)]}</small><b>${Number(x.date.slice(8))}</b><small>${Number(x.date.slice(5, 7))}月</small></a>`)}</div>
<p style="margin-top:12px"><b>${md(date)}</b> の空き</p>
<div class="slots">${slots.length ? slots.map((s) => html`<a class="slot" href="/r/${shop.slug}?menu=${menu.id}&date=${date}&time=${hm(s)}">${hm(s)}</a>`)
    : html`<p class="note" style="grid-column:1/-1">この日は空きがありません。ほかの日を選んでください。</p>`}</div>`, '日時');
}

export function bookForm({ shop, menu, date, start, error, v = {} }) {
  return pubLayout(shop, 2, html`<a class="back" href="/r/${shop.slug}?menu=${menu.id}&date=${date}">← 日時を選び直す</a><h2>ご予約内容</h2>
${flashBox(error && { err: 1, text: error })}
<dl class="kv panel"><dt>日時</dt><dd>${md(date)} ${hm(start)}〜${hm(start + menu.minutes)}</dd><dt>メニュー</dt><dd>${menu.name}</dd><dt>料金</dt><dd>${yen(menu.price)}</dd></dl>
<form method="post" action="/r/${shop.slug}/book">
  <input type="hidden" name="menu" value="${menu.id}"><input type="hidden" name="date" value="${date}"><input type="hidden" name="time" value="${hm(start)}">
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  <label for="bn">お名前</label><input id="bn" name="name" required maxlength="60" autocomplete="name" value="${v.name || ''}">
  <label for="bt">電話番号</label><input id="bt" name="tel" required inputmode="tel" maxlength="20" autocomplete="tel" value="${v.tel || ''}">
  <div class="btns"><button class="btn r w">この内容で予約する</button></div>
</form>`, '確認');
}

export function bookDone({ shop, b }) {
  return pubLayout(shop, 3, html`<h2>ご予約を受け付けました</h2>
<dl class="kv panel"><dt>予約番号</dt><dd><b>${b.code}</b></dd><dt>日時</dt><dd>${md(b.date)} ${hm(b.start_min)}〜${hm(b.end_min)}</dd><dt>メニュー</dt><dd>${b.menu_name}（${yen(b.price)}）</dd></dl>
${shop.line_friend_url && shop.line_token ? html`<div class="panel" style="margin-top:16px"><h3>LINEで前日のお知らせを受け取る</h3>
  <p>友だち追加したあと、トークで予約番号 <b>${b.code}</b> を送ってください。</p>
  <a class="btn r" href="${shop.line_friend_url}">LINEで友だち追加</a></div>` : ''}
<p class="note" style="margin-top:16px">変更・キャンセルはお電話でお願いします。${shop.tel ? html`<a href="tel:${shop.tel}">${shop.tel}</a>` : ''}</p>`, '完了');
}

export { todayJST };

export const undoForm = (id) => html`<form method="post" action="/admin/bookings/${id}/booked"><button>元に戻す</button></form>`;
