# Nemu on Android (APK)

Nemu is already installable from Chrome ("Install app"), and has app shortcuts (long-press the icon: Add by voice, Reminders, What's next) and Share-to-Nemu. For a Play Store / sideload APK:

## Route A: wrap the PWA (no native code). Do this first.
1. Deploy to GitHub Pages and confirm Lighthouse shows "Installable".
2. Go to pwabuilder.com, enter the page URL, choose Android, download the package (a Trusted Web Activity built with Bubblewrap).
3. Upload `assetlinks.json` from the package to `https://<you>.github.io/.well-known/assetlinks.json` (for a project page at `/Nemu/` this must live on the root `<you>.github.io` repo, or use a custom domain). Without it the app shows a browser bar.
4. Keep `start_url`, `scope` and the icons as they are; the package copies them.
Result: a real APK with the same code, offline, voice button, share target and shortcuts.

## Route B: a real home-screen widget and closed-app alerts (needs native code)
A PWA cannot draw a widget. Wrap with Capacitor, then add a small native layer:
- `AppWidgetProvider` showing the next 3 tasks (read from a JSON file the web layer writes with `@capacitor/preferences`), with two buttons that open `./?view=widget` and `./?voice=1`.
- `@capacitor/local-notifications` to schedule alerts from each task's reminder time (works when the app is closed).
- An App Action / `android.intent.action.SEND` intent filter so "Hey Google, ... Nemu" and Share text open `./?add=<text>`.
This layer is not written or tested here (no Android toolchain in this environment). Treat Route A as the base and add B only when you need the widget.

## Voice wording that works
Say what, then when: "Hi Nemu, remind me to call Aisha tomorrow at 3pm." Weak: "remind me about that thing later" (no what, no when). Nemu always shows a preview and waits for your tap.
