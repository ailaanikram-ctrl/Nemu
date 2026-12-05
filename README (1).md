# Nemu interpret function (bounded Qwen)

1. Copy `../engine.js` into this folder, then deploy `index.ts` + `interpret.mjs` + `engine.js` as a Supabase Edge Function named `interpret` (JWT verification ON).
2. Secrets: `QWEN_API_KEY`, `ALLOWED_ORIGIN` (exactly your site origin, e.g. `https://yourname.github.io`). Optional: `QWEN_MODEL` (default `qwen-plus`), `QWEN_BASE_URL` (default is the DashScope international OpenAI-compatible address; confirm it for your account/region), `RATE_PER_MIN`.
3. In Nemu: You > Helper > paste `https://<project>.supabase.co/functions/v1/interpret`, Save, Test. Add your public anon key under Advanced so the browser can pass the JWT check.

Guarantees (tested, `tests/server.test.mjs`): wrong origin refused; oversize and bad JSON refused; non-task text never reaches the model; model output is parsed, stripped of HTML and unknown keys, and unsafe links and bad dates are dropped; any failure returns an error and Nemu falls back to the offline reader. Real model calls are NOT tested here (no network): run the Test button once after deploying.
The rate limiter is in memory per instance; use a shared store for production.
