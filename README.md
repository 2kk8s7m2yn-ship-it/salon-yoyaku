# ひとりサロン予約帳

一人で営む美容室・整体・ネイルサロン向けの、予約と顧客台帳のサービスです。

- **お客さま**：LINEやInstagramに貼られたリンクから、メニュー → 日時 → 名前と電話番号の3ステップで予約できます。会員登録はいりません。
- **店主**：ネット予約と電話予約を一つの台帳で管理します。来店履歴とカルテのメモを残し、来店の時期が来たお客さまに再来店のお知らせを送れます。
- **LINE連携**（任意）：お客さまが予約番号をLINEに送ると連携され、前日のお知らせと再来店のご案内がLINEで届きます。

> 個人のポートフォリオ用の作品です。実店舗での運用はしていない、制作・検証の段階のものです。

## 制作の分担

- **私（作者）**：要件の整理、コンセプトと機能の提案、利用者目線での改善、ブラウザでの動作確認
- **生成AI（Claude）**：コードの多くを実装

使用技術：Node.js 22（組み込みの SQLite）、[Hono](https://hono.dev/)、自動テスト23件（`node --test`）

## 画面

| お客さま:メニュー | お客さま:日時 | お客さま:受付完了 | 店主:今日の台帳 |
|---|---|---|---|
| ![メニューを選ぶ画面](docs/screenshots/1_menu.png) | ![日時を選ぶ画面](docs/screenshots/2_slots.png) | ![予約の受付完了の画面](docs/screenshots/3_done.png) | ![店主の台帳の画面](docs/screenshots/4_admin.png) |

画面の名前・電話番号・お店はすべて見本のデータです。

## 動かし方

Node.js 22.5 以上が必要です（組み込みの SQLite を使います）。

```sh
npm install
npm start          # http://localhost:3000
npm test           # テスト
```

http://localhost:3000/signup でお店を登録すると、台帳と設定画面が使えます。予約ページは `/r/<お店のURL>` です。

## 設定（環境変数）

| 名前 | 内容 | 既定値 |
|---|---|---|
| `BASE_URL` | 公開するURL。`https://` で始めるとクッキーが Secure になる | リクエストから推定 |
| `DATABASE_PATH` | SQLite のファイル | `./data/salon.db` |
| `PORT` | 待ち受けるポート | `3000` |

## 本番に出すとき

データは SQLite のファイル1つに入るので、**永続化されるディスクのあるサーバー1台**で動かします（Fly.io のボリューム、Render の Disk、さくらのVPS など）。

```sh
docker build -t salon-yoyaku .
docker run -p 3000:3000 -v salon-data:/data -e BASE_URL=https://yoyaku.example.com salon-yoyaku
```

- HTTPS は前段（Fly.io や Caddy など）で終端してください。
- バックアップは `/data/salon.db` を定期的にコピーします（`sqlite3 salon.db ".backup backup.db"` が安全）。
- ログイン試行とネット予約の回数制限はプロセス内のメモリで数えています。複数台に増やす場合は外に出す必要があります。

## LINE連携の手順（お店ごと）

1. LINE公式アカウントを作り、LINE Developers で Messaging API を有効にする
2. チャネルアクセストークン（長期）とチャネルシークレットを、設定画面の「LINE連携」に入れる
3. Webhook URL に `https://<BASE_URL>/line/webhook/<お店のURL>` を設定し、「Webhookの利用」をオンにする
4. 友だち追加URL（`https://lin.ee/...`）を設定画面に入れる

お客さまは予約完了画面から友だち追加し、予約番号を送ると連携されます。前日のお知らせは日本時間9時〜20時の間に、10分おきの処理で送られます。

## 構成

| ファイル | 役割 |
|---|---|
| `src/server.js` | 起動、定期処理 |
| `src/app.js` | 画面とAPIのルーティング、入力の検証 |
| `src/repo.js` | データベースの読み書き（SQLはここだけ） |
| `src/slots.js` | 空き枠の計算 |
| `src/time.js` | 日本時間の日付・時刻 |
| `src/views.js` / `src/style.js` | 画面のHTMLとCSS |
| `src/auth.js` | パスワード、セッション、回数制限 |
| `src/line.js` / `src/jobs.js` | LINE Messaging API、前日のお知らせ |

## 安全のための仕組み

- 空き確認と予約登録を1つのトランザクションで行うため、同時に予約しても二重予約は起きません
- パスワードは scrypt でハッシュ化し、セッションはハッシュで保存します（HttpOnly・SameSite=Lax）
- 別サイトからのフォーム送信は Origin ヘッダーで拒否します。LINE の Webhook は署名を検証します
- 画面に出す値はすべてエスケープします。お店どうしのデータは shop_id で分けています

## まだ無いもの（次の候補）

- パスワードの再設定（メール送信）
- お客さま自身による予約の変更・キャンセル
- 新しいネット予約を店主のLINEやメールに知らせる機能
- 月額課金（Stripe）
- スタッフ複数人・席の数
