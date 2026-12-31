# Adjustable J.A.R.V.I.S — V1.6

A standalone, browser-only holographic assistant: a glowing cyan/blue HUD, a procedural hologram face that breathes, blinks and reacts, live telemetry, and press-to-talk chat. No backend, no database, no shared code or assets from any other project.

- **Live app:** https://your-jarvis-holo.vercel.app
- **Source repo:** https://github.com/drackonious1/adjustable-jarvis

The app makes no network requests on its own. Fonts and every asset are bundled locally. It contacts Google Gemini only when you save your own API key and send a message or press **Test connection**.

---

## Use it

1. Open the live app on a computer or phone (use HTTPS; the Vercel URL is HTTPS).
2. **Talk:** tap the round mic button and speak. Tap it again to stop listening. The hologram switches to LISTENING, PROCESSING, then RESPONDING, and the reply is spoken with your browser's voice.
3. **Type:** enter a message in the box below the conversation and press Enter or the arrow button.
4. **Quick commands:** use the three buttons on the right (desktop) or below the conversation (phone): *What can you do?*, *Tell me a joke*, *Check my systems*.
5. **Adjust:** open the **Adjust** panel to change colours, glow, speed, opacity, particle density, background, name, greeting, voice, and Gemini settings. Changes preview live and save automatically.

### Without a Gemini key (offline mode)

Everything above works with no key at all. The local reply engine handles:

- greetings, farewells, small talk, thanks, compliments and identity questions
- time and date
- jokes, facts and quotes
- coin flip, dice rolls (for example `roll 2d6`), random numbers and rock-paper-scissors
- safe mental maths (for example `what is 12 times 8`, `15% of 80`)
- battery level and a systems/device report using browser readings
- help text explaining what it can do

Open-ended questions get a friendly fallback reply that points you to the Gemini key setting.

### With a free Google Gemini key

1. Go to <https://aistudio.google.com/apikey> and create a free Google AI Studio API key.
2. Open **Adjust → Intelligence** in the app.
3. Paste the key into **Gemini API key**. It is kept only in this browser's `localStorage` and is never written to the source repo or sent anywhere except Google.
4. Leave **Gemini model** as `gemini-3.8-flash`, or enter another model ID that supports `generateContent`.
5. Press **Test connection** — you should see a confirmation and the round-trip time. (A failed test shows the reason, for example a rejected key.)
6. Close the panel and chat normally. When a key is saved, the conversation badge reads **Gemini key saved** and replies come from Gemini. If a request fails (bad key, free-tier limit, offline, timeout), the app falls back to the local reply engine and shows the reason under that reply.

**REST details used in this version** (checked against Google's docs in December 2026):

- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
- Auth header: `x-goog-api-key: <your key>` (no key is ever in the page source)
- Default model: `gemini-3.8-flash` (a current free-tier model)
- For `gemini-3*` models the request asks for `thinkingConfig.thinkingLevel: "low"` so spoken replies come back quickly. Other model IDs are sent without that field.
- The request includes a short system instruction to answer in one to three plain-text spoken sentences, plus the latest 12 turns of conversation history.

If Google renames the free model later, paste a newer model ID into **Adjust → Intelligence → Gemini model** without changing code. API-key restrictions (HTTP referrer/IP) and quota are controlled by your Google AI Studio key settings.

---

## Adjustable settings

Everything is saved automatically in your browser under the localStorage key `adjustableJarvis.settings.v1`. Nothing is stored on a server. **Reset defaults** restores the defaults below but deliberately keeps your saved key.

| Setting | Default | Range / notes |
| --- | --- | --- |
| Assistant name | `JARVIS` | up to 16 characters; updates the header, orb, replies and mic label |
| Greeting | `{timeOfDay}, Dale. All systems are online. What can I do for you?` | `{timeOfDay}` becomes morning/afternoon/evening |
| Hologram colour | `#39dcff` | colour picker or presets: Arc, Ion, Bio, Solar, Ultra |
| Accent colour | `#5b82ff` | colour picker or presets |
| Glow strength | `65` | 0–100 |
| Animation speed | `1` | 0.2–2.0x |
| Hologram opacity | `0.94` | 0.2–1.0 |
| Particle density | `55` | 0–100; affects hologram particles and neural-network nodes |
| Background effect | `grid` | `grid`, `stars`, or `matrix` (matrix rain) |
| HUD scanlines | on | toggle |
| Interface sounds | on | toggle; short WebAudio chimes, no audio files |
| Voice replies | on | toggle; when off, replies stay on screen and the hologram still reacts |
| Voice | browser default | pick any installed speech-synthesis voice |
| Voice rate / pitch | `1.0x` / `0.95` | 0.6–1.6x / 0.6–1.5 |
| Listening language | `English (US)` | en-US, en-GB, en-AU, en-IN, en-CA |
| Gemini API key | empty | browser-only; never committed |
| Gemini model | `gemini-3.8-flash` | editable model ID |

### Change the defaults

All defaults and presets live in **`src/config.js`** (`DEFAULT_SETTINGS`, `COLOR_PRESETS`, `LANGUAGES`, limits). Edit that file, rebuild, and a fresh browser (or **Reset defaults**) picks up the new values. Existing browsers keep the settings they already saved locally.

---

## Run locally

Requires Node.js 20.19+ or 22.12+ (Vite 8).

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # production build in dist/
npm run preview   # preview the production build on http://localhost:4173
```

The app is a static single page. Deploying is just serving `dist/` (for example Vercel with build command `npm run build` and output directory `dist`).

### Project layout

```
index.html            HUD markup, panels, conversation, settings dialog
public/favicon.svg    local favicon
src/config.js         ALL defaults, presets, limits, copy, Gemini URLs
src/main.js           boot, state machine, chat flow, Gemini fallback, wiring
src/hologram.js       Canvas 2D hologram face/shoulders, blink, mouth, circuits, particles
src/background.js     Canvas grid / stars / matrix-rain effects
src/brain.js          Neural-network graph and oscilloscope
src/telemetry.js      clock, battery/device readings, JS heap, threads, FPS
src/voice.js          speech recognition + speech synthesis helpers and cancellation
src/offline.js        local reply engine (no key needed)
src/gemini.js         browser-only Gemini REST client and friendly error mapping
src/settings-ui.js    Adjust panel binding, presets, test buttons, autosave status
src/sound.js          WebAudio chimes
src/style.css         style entry; imports the five files in src/styles/
src/styles/           base/background, panels/stage, console/reactor/telemetry, settings, responsive/motion
```

The hologram, brain, background and reactor are drawn procedurally in the browser on canvas/SVG/CSS. There are no hot-linked images, fonts or scripts. Orbitron and Rajdhani fonts are bundled from `@fontsource`.

---

## Privacy and security

- Your Gemini key stays in this browser's `localStorage` (`adjustableJarvis.settings.v1`). It is not in the bundle, the repo, any cookie, analytics or server log.
- Messages go either nowhere (offline mode) or directly from your browser to `generativelanguage.googleapis.com`. There is no proxy server.
- Do not use a shared or public computer to save your key. Use Google AI Studio's key restrictions if you want to limit where the key works.
- Browser features reported in telemetry: battery, device type, memory class, JS heap and FPS are best-effort browser APIs. Some browsers hide battery or heap; unavailable values show as dashes rather than guesses. The page cannot read real CPU load or system RAM on the web.

---

## Browser support and known limits

- **Voice input** uses the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). It works in current Chrome and Edge on desktop and Android, and Safari on iOS/macOS where supported. Firefox does not ship speech recognition; the mic button shows a friendly hint and typing still works. Microphone permission and HTTPS are required; speech recognition may also need a network connection depending on the browser.
- **Voice output** uses `speechSynthesis`; available voices depend on the device. If playback is blocked or no voice starts, the app resets to standby after about 3.5 seconds and tells you the reply is on screen.
- **Gemini success responses** need your own valid key. Error handling and automatic offline fallback were tested with an invalid key; a successful live Gemini answer could not be tested here without a real key. Use **Test connection** first.
- **Autoplay:** mobile browsers may require a first tap before speech or chimes are allowed. The app primes speech on the first tap/keypress.
- **Camera/AR, smart-home control:** not included. The assistant never claims to control devices.
- **Telemetry:** clock and date are live; battery/charging, device type, memory class, JS heap, threads and FPS appear when the browser exposes them. FPS depends on the device GPU; the canvas glow work is kept light for phones.
- The hologram is a stylised procedural android face with circuit traces, not a pre-rendered 3D model.

---

## Deploying your own copy

1. Fork or clone `drackonious1/adjustable-jarvis`.
2. In Vercel, create a **new** project from that repo (Framework preset: Vite; Build command `npm run build`; Output directory `dist`).
3. No environment variables are needed. Never put a Gemini key into Vercel settings or the repo — each user enters their own key in the browser.

Built for Dale as a standalone project.
