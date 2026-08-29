# 木魂象棋

React + Supabase 的象棋遊戲雛形，包含木質棋子、吃子火焰、兵卒過河長矛造型、AI 模式與 Supabase 連線模式。

## 本機啟動

安裝 Node.js LTS 後，在專案根目錄執行：

```bash
npm install
npm start
```

複製 `.env.example` 成 `.env.local`，填入 Supabase 專案資訊：

```bash
VITE_SUPABASE_URL=你的 Supabase URL
VITE_SUPABASE_ANON_KEY=你的 anon key
VITE_PIKAFISH_WORKER_URL=/pikafish/pikafish.js
```

## Supabase

資料表與 RLS 在：

```text
supabase/migrations/20260815000000_xiangqi_schema.sql
```

Edge Function 在：

```text
supabase/functions/validate-move
```

部署：

```bash
supabase db push
supabase functions deploy validate-move
```

連線模式會自動建立匿名訪客身份，不需要玩家輸入 email。建立房間後複製邀請連結，另一位玩家點連結會自動加入房間。

多人連線要能用，Supabase Dashboard 必須確認：

1. Authentication > Sign In / Providers 開啟 Anonymous Sign-Ins。
2. `games` 和 `moves` 表已建立。
3. `moves` 表已加入 Realtime publication。
4. `validate-move` Edge Function 已部署。
5. GitHub Actions 已設定 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`。

## Pikafish WASM

把 Pikafish 的瀏覽器 worker 檔放到：

```text
public/pikafish/pikafish.js
```

若檔案不存在，AI 模式會自動使用內建的本機後備 AI。
