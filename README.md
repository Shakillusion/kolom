# Kolom 2

A free writing assistant for Windows and Android. It fixes grammar and spelling, explains each mistake, rewrites text in 13 tones, and turns Banglish into proper English.

## Files

| File | What it is |
| --- | --- |
| `dist/Kolom-Setup-2.0.2.exe` | Windows installer (64-bit Windows 10/11). Copy it to any PC and run it. |
| `dist/Kolom.apk` | Android app (Android 7.0 or newer). |

## Windows

1. Quit the old Kolom first: right-click its tray icon (bottom-right, near the clock), then **Quit Kolom**.
2. Run `Kolom-Setup-2.0.2.exe`. The installer isn't code-signed, so Windows may say "Windows protected your PC". Click **More info**, then **Run anyway**.
3. On this PC, your Groq key and learning history from the old Kolom carry over automatically. On a new PC, open **Settings → AI keys** and paste a free key.

| Shortcut | What it does |
| --- | --- |
| **Ctrl+Alt+G** | Review card next to your text. Mistakes are underlined: red for correctness, blue for clarity, purple for translation. Click one, then **Accept** or **Dismiss**. **Rewrite** shows every tone. Keys: Enter replaces, Tab switches Fix/Rewrite, A accepts, D dismisses, 1–9 picks a tone, Esc closes. |
| **Ctrl+Alt+F** | Quick fix. Your text is corrected in place, then a tone bar appears (Natural, Friendly, Formal, Casual, Lead, Poetic, Professional, Polite; change them in Settings → Quick fix tones): hover a tone to preview it, click to swap it in. Undo puts your original back, and the expand icon opens the full review. |
| **Ctrl+Alt+K** | Opens the Kolom window: Write, Progress, Practice, Settings. |

If nothing is selected, Kolom uses the whole text box. You can change shortcuts, theme (System/Light/Dark), tones, and the language for explanations (English or Bangla) in Settings.

## Android

1. Copy `Kolom.apk` to your phone and open it. Allow "Install unknown apps" for your file manager when asked. Play Protect may warn because the app isn't from the Play Store; choose **Install anyway**.
2. Open Kolom → **Settings** → paste your free API key → **Test**.
3. **Kolom Keyboard (best way):** in Kolom → Settings → Kolom Keyboard, tap **Turn on**, then **Choose**. While you type in any app, the bar above the keys has **Fix** (corrects your text in place, then shows tone chips: Natural, Friendly, Formal, Casual, Lead, Poetic… tap one to swap; ↶ undoes), **Tones** (every tone as a full card), and **Explain** (each mistake underlined and explained). Banglish is translated by Fix too. If you select part of the text, Kolom works on just that part. The globe key switches back to your other keyboard; hold the space bar to pick one, or slide on it to move the cursor. Kolom's writing help is off in password boxes.
4. Or select text → tap **⋮** in the copy/paste menu → **Kolom: fix & rewrite**.

## Privacy

Your text goes only to the AI service of the key in use (Groq, Gemini, OpenRouter, or your own server). Keys stay on your device: encrypted with Windows' own protection on PC, and in the app's private storage on Android.

## Building from source

- Windows: `npm install`, then `npm run dist` (needs `resources/KolomHelper.exe`, compiled from `native/KolomHelper.cs` with the .NET Framework `csc.exe`).
- Android: `bash android/build.sh` (needs JDK 17 and Android SDK platform 35 + build-tools 35.0.0). The signing key is in `C:\Users\fc\kolom-build\` (`kolom-release.keystore` and `kolom-release.pass`). Keep both safe: future updates must be signed with the same key, or Android refuses to install them over the old version.
