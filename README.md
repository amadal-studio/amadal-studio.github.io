# Amadal Studio

Video editing and motion graphics in the browser, online and offline. No server, account or build step: GitHub Pages serves these files as they are.

| File | What it holds |
| --- | --- |
| `index.html` | Layout, timeline, tools, canvas renderer |
| `app/motion.js` | Keyframes, effect definitions, upgrade of older projects. Preview and export share it |
| `app/panel.js`, `app/graph.js` | Effect Controls, Effects library, layer lanes, graph editor |
| `app/media.js`, `app/store.js` | Media references, waveforms, proxies, projects in IndexedDB |
| `app/export.js` | Frame-exact MP4 export and sound mix |
| `app/pwa.js`, `sw.js` | Install, offline copy, updates |
| `lib/` | [Mediabunny](https://mediabunny.dev) 1.66.8 (MPL-2.0) and its AAC encoder (FFmpeg, LGPL-2.1), unmodified |

**After changing any file, run `node tools/release.mjs`.** It updates the version stamp in `sw.js`; without it, people who already have the app keep the old copy.

Run locally: `npx serve .` or any static server. Tests: `node tests/studio.test.js` (needs Playwright and ffmpeg).
