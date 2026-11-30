---
inclusion: always
---

# Product: SceneBeat

SceneBeat is a client-side web app (built for Kiroween 2026). The user pastes a podcast or video transcript (Chinese and/or English). SceneBeat:

1. Splits the transcript into sentences on English (`. ! ?`) and Chinese (`。 ！ ？ ； …`) terminators and on line breaks.
2. Assigns each sentence one of four motion scene templates, first match wins:
   - `quote`: text inside `"…"`, `“…”`, `「…」`, `『…』`
   - `timeline`: a year (1000 to 2999), a date, or a sequence marker (`first`, `then`, `首先`, `2025年`, ...)
   - `big-number`: a number, percentage, currency amount, or Chinese numeral with a unit (`万 亿 倍 %`)
   - `keyword-highlight`: fallback, with 1 to 3 keywords
   Each scene also gets a Scene_Variant, derived from its text at render time (never stored in the storyboard JSON): `big-number` is currency, percent (with a filled bar), multiplier, scaled count, or plain, with an up or down arrow when the text says the value rose or fell; `quote` is short (centred, large mark) or long (left-aligned with a rule), with a Speaker attribution when one is named; `timeline` is year, date (kicker plus hero), sequence step (track with nodes), or plain; `keyword-highlight` is a statement or a question, with the first keyword under a marker sweep and the others underlined.
3. Gives each scene a reading-pace duration: `1000 + 250 * englishWords + 200 * chineseChars` ms, clamped to [2000, 8000].
4. Lets the user edit each scene in place in its list row: force a template from the row's coloured template chip, and, on the selected scene's row, edit the text (inline, always one scene, never re-split) or reset an edited scene to automatic. Edits are keyed by source text and occurrence rank, so they survive changes elsewhere in the transcript; "Load sample" and "Clear" reconcile them the same way.
5. Previews the scenes in a Player with Play/Pause/Previous/Next. The stage is a canvas painted by the same renderer as the video (identical frames): a dark base gradient, a template-coloured glow, film grain, and a vignette, with staggered per-template entrances (count-up numbers, drawn bars and tracks, marker sweeps), still text while reading, and a 240 ms exit on every scene but the last. With reduced motion the preview only fades (200 ms); the video always uses full motion. Without a 2D canvas the Player shows the settled text as DOM. The stage follows the selected aspect ratio: `16:9` (1920x1080), `9:16` (1080x1920, text kept clear of the top 12% and bottom 20%), `1:1` (1080x1080), `4:5` (1080x1350).
6. Lists every scene as one compact row (position, text clamped to two lines, coloured template chip), with an "Edited" marker on edited scenes only, and a compact summary of per-template counts.
7. Exports, after validating the edited storyboard:
   - Video: silent, rendered in the browser (canvas plus MediaRecorder, 30 fps, real-time), MP4 (H.264) when supported, else WebM. Named `scenebeat-video-<16x9|9x16|1x1|4x5>-YYYYMMDD-HHmmss.<mp4|webm>`. Shows progress and Cancel; stops if the tab is hidden.
   - Subtitles: SRT (default) or WebVTT, one cue per scene timed cumulatively from durations, UTF-8 without BOM, named `scenebeat-subtitles-YYYYMMDD-HHmmss.<srt|vtt>`.
   - Storyboard JSON: `scenebeat-storyboard-YYYYMMDD-HHmmss.json`.
8. Works as an installable PWA (production build only):
   - Install: an "Install app" button when the browser offers it, Add to Home Screen instructions on iOS Safari; hidden when installed or dismissed.
   - Offline: a service worker precaches the whole app shell, so every feature (including video export) works offline after the first visit. A one-time "Ready to work offline" notice appears.
   - Updates: a non-blocking "New version available" prompt with Reload and Later; Reload is disabled during a render or while a scene editor is open, and the page never reloads on its own.
   - Saved work: transcript, scene edits, aspect ratio, and export choices are saved in `localStorage` (`scenebeat:work:v1`) 500 ms after a change and restored on the next launch; "Clear" removes them. Saved on this device only.
   - OS integration: manifest shortcuts "New transcript" (`?action=new`) and "Load sample" (`?action=sample`), a GET Web Share Target (`title`, `text`, `url`) that becomes the transcript, and `launch_handler` `focus-existing`. Replacing a non-empty, different transcript asks for confirmation.
   - App-like layout (every build, not only the PWA): one screen that never scrolls. The root document is viewport-sized with no overflow or overscroll; the app frame fills the visible area (`100dvh`, safe-area insets, Window Controls Overlay title bar) under a fixed app bar. The layout follows the viewport: three columns at 1280 px and wider (Transcript | full-height Preview | Scenes above Download) that fill the window, with fixed-width side columns and the centre column taking the rest, two columns from 768 px (Transcript above Scenes | Preview above Download), and one panel at a time with a bottom tab bar (Transcript, Preview, Scenes, Download) below 768 px or below 560 px tall. Long content scrolls inside its own region (textarea, scene list, download panel); the Player stage scales to fit the width and height of its region. During a render the Download tab shows the percentage, and after a render ends it shows a "New result" marker until the Download panel is seen. Works at `/` and under a sub-path such as `/scenebeat/`.

## Scope boundaries (MVP)

- Runs entirely in the browser as a static Vite build. No network requests; the service worker only fetches app shell files from the deployment base.
- In scope since `.kiro/specs/scenebeat-edit-export/`: in-browser silent video rendering (canvas plus MediaRecorder) and SRT/WebVTT subtitle files.
- In scope since `.kiro/specs/scenebeat-pwa/`: installation, offline app shell, update prompt, saved work in `localStorage`, shortcuts, share target, and launch handling.
- In scope since `.kiro/specs/scenebeat-app-layout/`: the single-screen layout (wide, medium, and compact modes), scroll regions, the fitted Player stage, and the compact tab bar with its Download progress and "New result" marker. It changes only where and at what size things are shown.
- Out of scope: accounts, backend, network requests, audio processing or audio tracks, and native video-editor project formats (CapCut drafts, `.prproj`, `.drp`, FCPXML). SRT is the import path for those editors.
- Also out of scope: push notifications, background sync, periodic background sync, runtime caching outside the app shell, `file_handlers` and `protocol_handlers` (no storyboard import), a light theme, syncing saved work between devices, and coordinating saved work between open windows (last write wins).
- Layout exclusions: new features or controls other than the tab bar and its Download progress and "New result" marker, user-resizable split panes, persisting the active panel or any layout choice, auto-scrolling the scene list to follow the playing scene, an orientation lock, a print layout, and changes to exports, the web app manifest, or the service worker. (A light theme is already excluded above.)
- In scope since `.kiro/specs/scenebeat-scene-list/`: the compact scene list (one row per scene, the template chosen from the chip, the "Edited" marker, edit text and reset on the selected row, inline text editing, and the compact summary). It replaces the per-scene editor block of `scenebeat-edit-export`; the override rules stay the same.
- Scene list exclusions: new scene features (reordering, deleting, merging, splitting, or adding scenes), bulk actions, changes to the override rules or the saved-work format, auto-scrolling the list to follow the playing scene, a context menu, swipe gestures, and changes to the Player, the Download panel, the Transcript panel, or the tab bar.
- In scope since `.kiro/specs/scenebeat-scene-visuals/`: Scene_Variants per template, the palette and type scale, the canvas Player stage shared with the video renderer, per-element scene motion, the reduced-motion fade, and the hidden text alternative of the canvas.
- Scene visuals exclusions: new scene templates, images, stock media, icon fonts, audio, user-facing style or theme pickers, per-scene style overrides, new storyboard JSON fields, downloaded or newly bundled fonts, animation libraries or other runtime dependencies, changes to the scene list, the Download panel, the Transcript panel, the tab bar, the playback controls, the progress bar, and the layout breakpoints. (A light theme is already excluded above.)
- Do not add features outside the specs in `.kiro/specs/scenebeat-mvp/`, `.kiro/specs/scenebeat-edit-export/`, `.kiro/specs/scenebeat-pwa/`, `.kiro/specs/scenebeat-app-layout/`, `.kiro/specs/scenebeat-scene-list/`, and `.kiro/specs/scenebeat-scene-visuals/` without asking.

## Storyboard JSON

Top level: `version`, `createdAt` (ISO 8601), `sceneCount` (equals `scenes.length`), `scenes`. Each scene: `index` (equals its array position), `text`, `template`, `durationMs` (integer in [2000, 8000]), `data` (`value`, `keywords`, `quote`, or `label` depending on template). SceneBeat writes version `"1.1"`, which adds `templateSource` (`"auto"` or `"manual"`) on every scene directly after `template`. Version `"1.0"` files (no `templateSource`) stay valid; any other version is an error. Key order is fixed so serialization round-trips byte-for-byte. `src/core/validate.ts` is the single source of truth for these rules.
