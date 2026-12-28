# Amadal Studio

Video editing and motion graphics in the browser, online and offline. No server, account or build step: GitHub Pages serves these files as they are.

| File | What it holds |
| --- | --- |
| `index.html` | Layout, timeline, tools, canvas renderer |
| `app/motion.js` | Keyframes, effect definitions, upgrade of older projects. Preview and export share it |
| `app/panel.js`, `app/graph.js` | Effect Controls, Effects library, layer lanes, graph editor |
| `app/format.js` | Sequence size, frame rate and time code |
| `app/shapes.js`, `app/text.js`, `app/charts.js` | Vector shapes and paths, titles and counters, data charts and picture frames |
| `app/cuts.js`, `app/arrange.js`, `app/space.js`, `app/scrub.js` | Transitions and their picker, align and stagger, workspaces and Source Monitor, playhead |
| `app/simple.js` | Simple mode of Effect Controls: sliders and ready-made start, end and loop animations |
| `app/start.js`, `app/deliver.js` | New video window and files in order; export presets and the checks before a render |
| `app/timeline.js` | Linked picture and sound, In to Out range, track heights |
| `app/templates.js`, `app/catalogue.js`, `app/resize.js` | Template variables, library and brand kits; the 50 built-in templates; other sizes of a sequence |
| `app/media.js`, `app/store.js` | Media references, waveforms, proxies, projects in IndexedDB |
| `app/export.js` | Frame-exact MP4 export and sound mix |
| `app/pwa.js`, `sw.js` | Install, offline copy, updates |
| `lib/` | [Mediabunny](https://mediabunny.dev) 1.66.8 (MPL-2.0) and its AAC encoder (FFmpeg, LGPL-2.1), unmodified |

A template is an ordinary sequence with a list of typed variables that point at safe fields of its layers. Template files hold data only and are checked on import; nothing in them runs.

**After changing any file, run `node tools/release.mjs`.** It updates the version stamp in `sw.js`; without it, people who already have the app keep the old copy.

Run locally: `npx serve .` or any static server. Tests: `node tests/studio.test.js` (needs Playwright and ffmpeg).
