// Supabase Edge Function / Deno entry. Deploy with JWT verification ON.
// Secrets: QWEN_API_KEY, ALLOWED_ORIGIN (e.g. https://yourname.github.io), optional QWEN_MODEL, QWEN_BASE_URL, RATE_PER_MIN.
// @ts-nocheck
import './engine.js';            // copy ../engine.js next to this file; it registers globalThis.NemuEngine
import { handle } from './interpret.mjs';
Deno.serve(req => handle(req, Deno.env.toObject(), fetch, globalThis.NemuEngine));
