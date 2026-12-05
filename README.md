# Nemu 4

Tell it once. Start when it matters. Offline-first PWA, no build step, no dependencies.

## Files (all in the repo root, deployed to GitHub Pages `/Nemu/`)
`index.html` `app.js` `engine.js` `style.css` `sw.js` `manifest.webmanifest` `icon.svg` `icon-192.png` `icon-512.png` `icon-maskable-512.png`
`tests/` and `.github/workflows/static.yml` are not published.

## Deploy
1. Replace the repo contents with these files (delete the old `index.html`, `app.js`, `style.css`, `sw.js`, and every "Download ... fix" file).
2. Commit to `main`. The workflow runs the engine tests, then publishes.
3. Open the page once online. The service worker caches everything, so it then works offline.
4. Your older data (Nemu 3, the v2 patch files, the v10 Outcome page) is copied in automatically the first time. Old keys are not deleted.

## Qwen helper (optional, bounded)
`server/` holds the function that turns text into task fields. Only Nemu-style task text reaches the model; questions and chat are answered "I only handle Nemu things" on the device. See `server/README.md`. Android APK: `ANDROID.md`.

## Test
`npm test` runs engine + server tests. `python3 tests/browser.py` runs the 28-step browser test (needs Playwright + Chromium).

## What works
Today (now / next, energy, countdowns, calendar agenda), Tasks (filters, priority, steps, repeats, edit, undo), Plan (month calendar, written events, repeating events, countdowns, .ics import/export), Focus timer (2/10/25 min), Wellbeing counts, voice input, assistant box limited to Nemu functions, in-app reminders with snooze, optional notifications, optional Qwen/AI helper URL (validated), optional Supabase background push, backup/restore, share-target and `?add=` links, `?view=widget` mini screen.

## Honest limits
- A PWA cannot draw a real home-screen widget or alert when fully closed without a server. For that: use the optional background reminders, or wrap Nemu as an Android app.
- Siri / Google Assistant cannot send speech into Nemu directly. Use a Shortcut or Routine that opens the `?add=` link (shown in You).
