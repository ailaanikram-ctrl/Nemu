# Nemu source dump: audit and decisions

Input: `NEMU_SOURCE_DUMP.txt`, 20.5 MB, 231 files flattened into one text file (no folders, no dates, no git history).

## 1. What the dump actually is
Four different products mixed together:

| Lineage | Files | Status |
|---|---|---|
| **Nemu 3 app** (Today / Tasks / Wellbeing / You, `nemu-v3` storage, Supabase push) | `app.js`, `style.css`, `sw.js` | The real product. **Its `index.html` and `manifest.webmanifest` are missing from the dump.** |
| **Outcome Engine page** ("Nemu Outcome Engine", `nemu-v10-outcomes`) | `index.html` (53 KB, self-contained) | A different app. It does not match `app.js`/`style.css`. The deploy workflow copies it next to Nemu 3 files, so the two collided. |
| **Engine experiments** phases 1-10, v29-v35, `nemu-*.js`, dashboards, `PHASE*.md`, `test-*` | ~120 files | Research prototypes. None are loaded by the app. |
| **"Nemu-next" TypeScript backend** (sync, teams, capture, wellbeing, Supabase edge function) | ~70 `.ts`, `.sql` | First-draft server code ("not run in the offline build environment"). Not wired to any UI. |

## 2. Duplicates
**Exact copies (same bytes):** `engine.js` = `src/engine.js`; `engine.test.js` = `tests/engine.test.js`; `Open V34 Interactive Demo.html` = `outcome-task-demo-v34.html`; `test-output.txt` = `test-phase1-output.txt`.

**Near copies:** `nemu-knowledge-input.js` = `-v29.js` = `-v30.js` (identical), `-v31.js` 94 % same; `knowledge-input-dashboard.html` = `-v29` = `-v30` (identical); `KNOWLEDGE-INPUT-BATCHES-11-20.md` ~ `21-30.md`.

**Five patches for the same bug** ("first sentence becomes the title"): `Download Nemu Hard Fix.js` (v2.0), `Parser Fix v1.3`, `Smart Input v1.1`, `nemu-smart-input.js`, `the Nemu fix file.js` (v4.0). Each monkey-patches `app.js`, and each writes to a different key (`nemu_tasks_v2`).

**Three incompatible storage keys:** `nemu-v3`, `nemu_tasks_v2`, `nemu-v10-outcomes`. Tasks saved in one were invisible in the others.

**The 20 MB of "knowledge" is ~99 % repetition.** `nemu-knowledge-v32.json` has 4,000 verbs, 4,000 examples, 4,000 plans. Unique: **20 verbs, 100 examples, 100 plans**, each repeated 40 times with new IDs. The 10/20/30/40-batch files are the same content grown by repetition. Nothing useful is lost by dropping them.

## 3. "Latest version" is not the best version
Numerically latest: V35 engine suite (V33, V34 before it). I ran them against everyday input.

| Input | V35 / V34 | V33 | `nemuTaskInterpreter` | **Engine v4** |
|---|---|---|---|---|
| Call the dentist tomorrow at 9 AM | "Complete the required work", no date | "Siapkan 9 salinan item" | ok, but title keeps "tomorrow", date off by 8 h (UTC bug) | **Call the dentist, tomorrow 9:00** |
| buy milk, eggs and bread | "Complete the required work" | "Siapkan item" | ok | **ok** |
| Submit ... every day at 2, 6 and 10 PM | 1 task, no times | garbage | 3 tasks, garbage titles | **1 task, 3 times** |
| Esok jam 9 pagi semak stok... | "Complete the required work" | "Hantar 9 salinan stok" | 1 task | **1 task, 3 steps, split offered** |

V33-V35 only work on the exact sentences their tests use (the DSR memo and the poster message). They are overfitted. V35 also has no knowledge, no dates and no UI.

**Decision:** keep the Nemu 3 product shell; write one new interpreter (`engine.js`) that takes the good parts: EN/MS date, time, repeat and priority reading from `nemuTaskInterpreter`; clause/fallback/checklist rules from V34/V35 (the DSR case still gives 1 task, 1 step, 1 fallback); the action-verb lexicon from the knowledge files.

## 4. Bugs found in the old code
1. Deploy workflow copied only 5 files; any new script would 404 in production.
2. `due()` / `nemuTaskInterpreter` built dates with `toISOString()` in places, shifting Malaysia times by 8 hours.
3. Repeat was only "1 day" or "7 days"; no weekdays, monthly, or several times a day.
4. Preview and save used `result.tasks[0]` only (the "one-time-only" bug in INTEGRATION.md).
5. `sw.js` cache `nemu-v15` never matched the app version; icons and `app.js` were not cached.
6. No edit screen, no priority, no steps, no countdown, no written events, no undo, no backup restore.
7. 17 files had broken characters (UTF-8 read as Windows-1252). Repaired.
8. Imported/AI data was trusted without checks. Now every field is cleaned and sized.

## 5. What was built (Nemu 4.0.0)
One interpreter, one storage key (`nemu-v4`) with one-time migration from the three old keys, and all functions from the build list. See README. Tests: 21 engine + 28 browser steps, all passing.

## 6. Not included (and why)
- `.ts` backend, teams, sync: draft code, never run, no UI. Parked, not deleted.
- Real home-screen widget and closed-app alerts: need native or a push server.
- Equilibra (food/nutrition) merge: separate app; Nemu keeps the simple water/meal/move counts.

## 7. Safe to delete from the repo
All `Download ... .js`, `nemu-*-phase*.js`, `nemu-knowledge-*.json`, `knowledge-*.html`, `test-*`, `build_*.py`, `PHASE*.md`, `V3x-*.md`, `src/`, `tests/engine.test.js` (old), old `index.html` (v10).
