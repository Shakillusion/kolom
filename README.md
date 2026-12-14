# Kolom

A free writing assistant for Windows and Android. It fixes grammar and spelling, explains each mistake, rewrites text in different tones, turns Banglish into proper English, and comes with its own Android keyboard that types English and Bangla.

## Download

**[⬇ Download the latest version](https://github.com/Shakillusion/kolom/releases/latest)**: open the link, scroll to **Assets**, and pick:

| File | What it is |
| --- | --- |
| `Kolom-Setup-x.x.x.exe` | Windows installer (64-bit Windows 10/11) |
| `Kolom-x.x.x.apk` | Android app and Kolom Keyboard (Android 7.0 or newer) |

The two "Source code" files on that page are only the code; you don't need them to use Kolom.

## Windows

1. If an older Kolom is running, quit it first: right-click its icon near the clock, then **Quit Kolom**.
2. Run `Kolom-Setup-x.x.x.exe`. The installer isn't code-signed, so Windows may say "Windows protected your PC". Click **More info**, then **Run anyway**. Your keys and settings carry over.
3. On a new PC, open **Settings → AI keys** and paste a free key (Groq or Google Gemini).

| Shortcut | What it does |
| --- | --- |
| **Ctrl+Shift+Space** | Review card next to your text. Mistakes are underlined: red for correctness, blue for clarity, purple for translation. Click one, then **Accept** or **Dismiss**. **Rewrite** shows every tone. |
| **Ctrl+Alt+F** | Quick fix. Your text is corrected in place and a tone bar appears (Natural, Friendly, Formal, Casual, Lead, Poetic, Professional, Polite): hover a tone to preview it, click to swap it in. Undo puts your original back. |
| **Ctrl+Alt+K** | Opens the Kolom window: Write, Progress, Practice, Settings. |

**Turn Kolom off in apps:** in Settings → "Turn Kolom off in apps", pick apps like Figma or Photoshop. While that app is in front, Kolom's shortcuts stop completely, so the app gets its own keys.

If nothing is selected, Kolom uses the whole text box. Shortcuts, theme, tones and the explanation language (English or Bangla) can be changed in Settings.

## Android

1. Open `Kolom-x.x.x.apk` on your phone. Allow "Install unknown apps" when asked. Play Protect may warn because the app isn't from the Play Store; choose **Install anyway**.
2. Open Kolom → **Settings** → paste your free API key → **Test**.
3. Turn on the keyboard: Kolom → **Settings → Kolom Keyboard** → **Turn on**, then **Choose**.

### Kolom Keyboard

- **Fix, Tones, Explain** on the bar above the keys work in any app. If you select part of the text, Kolom works on just that part.
- **Word suggestions:** completes words and fixes spelling as you type, offline, and learns the words you use.
- **Bangla typing:** tap 🌐 to switch English ⇄ বাংলা, then type Banglish (`ami tomake bhalobashi`) and it becomes Bangla (আমি তোমাকে ভালোবাসি), with Bangla word suggestions. The full-stop key types **।**.
- **Enter in chats adds a new line;** hold Enter to send. Change this in Settings → "Enter key sends messages".
- Emoji, voice typing (English and বাংলা), italic letters, and settings for auto capitals, double-space full stop, vibration, sound and key preview.
- Long-press 🌐 or the space bar to switch to another keyboard; slide on the space bar to move the cursor.
- Kolom's writing help is off in password boxes.

Or, without the keyboard: select text → tap **⋮** in the copy/paste menu → **Kolom: fix & rewrite**.

## Free API keys

Fix, Tones and Explain need a free AI key. Typing, Bangla, suggestions and emoji never use one. Kolom has 3 key slots and moves on to the next key when one reaches its free limit.

| Service | Get a key |
| --- | --- |
| Groq (fastest) | console.groq.com/keys |
| Google Gemini | aistudio.google.com/apikey |
| OpenRouter (free models) | openrouter.ai/keys |

## Privacy

Your text goes only to the AI service of the key in use. Keys stay on your device: encrypted with Windows' own protection on PC, and in the app's private storage on Android. Word suggestions and Bangla typing run fully offline.

## Building from source

- Windows: `npm install`, then `npm run dist` (needs `resources/KolomHelper.exe`, compiled from `native/KolomHelper.cs` with the .NET Framework `csc.exe`).
- Android: `bash android/build.sh` (needs JDK 17 and Android SDK platform 35 + build-tools 35.0.0). It signs the APK with a release keystore kept outside this repository. Keep that keystore safe: future updates must be signed with the same key, or Android refuses to install them over the old version.
