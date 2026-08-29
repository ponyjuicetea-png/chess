# 木魂象棋

React + Supabase 的象棋遊戲雛形，包含木質棋子、吃子火焰、兵卒過河長矛造型、AI 模式與 Supabase 連線模式。

## 本機啟動

目前這台環境沒有偵測到 `npm`。安裝 Node.js LTS 後，在專案根目錄執行：

```bash
npm install
npm run dev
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

連線模式會使用 Auth、`games`、`moves`、Realtime，走棋驗證會先呼叫 `validate-move`。

## Pikafish WASM

把 Pikafish 的瀏覽器 worker 檔放到：

```text
public/pikafish/pikafish.js
```

若檔案不存在，AI 模式會自動使用內建的本機後備 AI。
