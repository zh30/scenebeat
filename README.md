# SceneBeat

SceneBeat turns a podcast or video transcript into an animated motion storyboard, entirely in the browser. Built for Kiroween 2026.

## Features

- **Transcript input**: paste Chinese and/or English text, or load the built-in sample. The storyboard regenerates 300 ms after you stop typing.
- **Sentence splitting** on English (`. ! ?`) and Chinese (`。 ！ ？ ； …`) terminators and on line breaks. Runs such as `?!` or `……` count as one boundary, closing quotes and brackets stay with their sentence, and decimals like `3.5` are not split.
- **Template assignment**: each sentence gets one of four motion templates. The first matching rule wins:
  1. `quote`: text inside `"…"`, `“…”`, `「…」`, or `『…』`
  2. `timeline`: a year (1000 to 2999), a date, or a sequence marker (`first`, `then`, `next`, `finally`, `after that`, `首先`, `然后`, `接着`, `最后`, `之后`, `2025年`)
  3. `big-number`: a number, percentage, currency amount, or Chinese numeral with a unit (`万`, `亿`, `倍`, `%`)
  4. `keyword-highlight`: the fallback, showing 1 to 3 keywords from the sentence
- **Reading-pace durations**: `1000 + 250 × English words + 200 × Chinese characters` ms, clamped to 2000 to 8000 ms.
- **Player** with Play, Pause, Previous, and Next, a "current / total" position label, motion scenes painted on a canvas (details below), and an opacity-only fade when the OS requests reduced motion.
- **Presenting**: show the scenes full screen on black, one at a time, and step through them with the keyboard or a presentation clicker (details below).
- **Storyboard list** showing every scene with its template, the current scene, and per-template counts. Click a row to jump to that scene.
- **Scene editing** in the storyboard list (details below): change a scene's template, fix its text, or reset it to the automatic result.
- **Video shape**: pick 16:9, 9:16, 1:1, or 4:5. The preview takes the same shape and line breaks as the exported video.
- **Export** in three formats, all generated locally in the browser with no network requests:
  - **Video**: a silent video of your scenes (MP4 or WebM).
  - **Subtitles**: an SRT or WebVTT file with one caption per scene.
  - **Storyboard (JSON)**: a validated file named `scenebeat-storyboard-YYYYMMDD-HHmmss.json`.
- **Installable app** that works offline after the first visit and remembers your work on this device (details below).

### Install and offline use

- **Install as an app**: in Chrome or Edge on desktop or Android, click the "Install app" button in the header (or the install icon in the address bar). On iPhone or iPad, open SceneBeat in Safari, tap **Share**, then **Add to Home Screen**; SceneBeat shows this hint in the header. You can dismiss the button or hint, and it stays hidden after that.
- **Works offline**: after the first visit, the whole app is stored in the browser, so it opens and every feature works without a connection, including video export. A one-time "Ready to work offline" notice tells you when this is done.
- **Saved on this device only**: your transcript, scene edits, video shape, and export choices are saved in this browser's local storage and restored the next time you open SceneBeat. Nothing is uploaded or synced to other devices. "Clear" also removes the saved copy. Very large transcripts (over about one million characters) are not saved, and SceneBeat tells you when that happens or when the browser blocks storage.
- **Updates**: when a new version is available, SceneBeat shows "New version available" with **Reload** and **Later**. It never reloads on its own. Reload is disabled while a video is rendering or a scene's text editor is open.
- **App shortcuts** (installed app in Chrome on Android and desktop): right-click the dock or taskbar icon, or long-press the home-screen icon, for **New transcript** and **Load sample**. If you already have a transcript, SceneBeat asks before replacing it.
- **Share into SceneBeat** (installed app on Android and ChromeOS): share text from another app to SceneBeat and it becomes the transcript, again with a confirmation if a different transcript is open. Opening a shortcut or sharing reuses the open SceneBeat window, and waits until a running video render finishes.

### Single-screen layout

SceneBeat fits in one screen and the page itself never scrolls. The window is split into four panels (Transcript, Preview, Scenes, Download), and each panel scrolls on its own. The arrangement depends on the window size:

| Layout | Window size | Arrangement |
|---|---|---|
| Wide | at least 1280 × 560 px | Three columns: Transcript on the left, Preview filling the centre, Scenes above Download on the right. The columns fill the window: Transcript and Scenes have fixed widths, and the centre column takes the rest. |
| Medium | 768 to 1279 px wide, at least 560 px tall | Two columns: Transcript above Scenes on the left, Preview above Download on the right. |
| Compact | under 768 px wide or under 560 px tall | One panel at a time, switched with the tab bar at the bottom. The Download tab shows render progress, and a dot marks a new result. |

The video preview always fits its area, whatever the video shape. Resizing the window or switching tabs keeps your text, open scene editor, playback position, and running render.

### Editing scenes

The storyboard list shows one compact row per scene: its number, up to two lines of text, and a coloured template chip. The Scenes header shows "All scenes", the scene total, and the hint "Click to preview"; the per-template counts sit above the rows. Click a row to select it and preview it in the Player.

On the selected row, the edit and reset buttons share the first line with the text when the list is wide enough: with a mouse, from 24rem (384 px at the default text size) for an unedited row and from 26.5rem (424 px) for an edited one; with touch, from 25rem (400 px) and 28rem (448 px). On narrower lists they move to a right-aligned second line.

- **Template chip**: click or tap the chip on any row to open the browser's own picker and choose one of the four templates. A chosen template always wins over the automatic one, and SceneBeat picks sensible highlighted data for it (for example, the first word of the sentence when a `big-number` scene has no number). Choosing the template already shown changes nothing.
- **Edit text** (pencil button, on the selected row only): correct typos or transcription errors, then press Save (or Enter). Line breaks become spaces, and the scene stays one scene even if the new text contains several sentences. The scene's duration is recomputed from the new text. Empty text is rejected with "Scene text can't be empty." Escape or Cancel closes the editor without changes.
- **Reset to automatic** (reset button, on the selected row when it is edited): undo all edits to that scene. Other scenes keep their edits.

Edited scenes show an "Edited" marker; untouched scenes show none. While a video renders, the chips and edit buttons are disabled, but rows can still be selected. Edits never change the transcript box. They show up at once in the Player and in every export.

Edits survive changes elsewhere in the transcript. Each edit is tied to its original sentence text (and, for repeated sentences, to which copy it is), so it stays with that sentence when you change other sentences. If you change or delete the sentence itself, or press "Clear" or "Load sample", the edit is dropped.

### Scene visuals

Each template has several looks, picked from the sentence itself (no settings, nothing extra in the storyboard JSON):

- **Big number**: currency, percent (with a bar that fills to the value), multiplier, scaled count (`万`, `亿`, `million`), or plain. Numbers count up to their value, and an up or down arrow appears when the sentence says the value rose or fell.
- **Quote**: short quotes are centred under a large quote mark; long ones are left-aligned beside a drawn rule. A named speaker ("Lisa Su said", "张老师说") becomes the attribution line; pronouns such as "she" or "她" don't count.
- **Timeline**: a year, a date (the year above, the day as the hero), a sequence step (`first`, `then`, `最后`) on a track with three nodes, or plain.
- **Keyword highlight**: a statement or a question; the first keyword gets a marker sweep, the others an underline.

The Player and the video export use one canvas renderer, so the preview shows exactly the frames the video will have. Elements enter one after another in under a second, then stay still while you read; every scene except the last leaves in a quick 240 ms exit. With reduced motion the preview only fades; the exported video always has full motion. Chinese lines never start with closing punctuation, and in 9:16 the text stays clear of the top 12% and bottom 20%, where TikTok and Reels put their buttons. Only system fonts are used.

### Presenting

Click **Present** in the Player controls (next to the position label) to show the storyboard full screen on a black background, starting at the current scene. The scene keeps the selected video shape and is fitted to the screen. Present is available in every layout, and disabled when there are no scenes or while a video is rendering. If you pasted text a moment ago, SceneBeat builds the storyboard from it first.

- **Moving between scenes**: each scene plays its entrance and then stays on screen until you move on. Use these keys, which also cover most presentation clickers:

  | Action | Keys |
  |---|---|
  | Next scene | Right arrow, Down arrow, Page Down, Space, Enter |
  | Previous scene | Left arrow, Up arrow, Page Up, Backspace |
  | First / last scene | Home / End |

  A held key moves one scene per press, and keys pressed with Ctrl, Cmd, or Alt are left to the browser. A clicker's "start show" button (F5) does not reload the page. Clicking or tapping the stage only shows the controls.
- **Controls**: Previous, Next, the scene position, **Auto-advance**, and **Exit presentation** sit at the bottom of the screen. They and the mouse pointer hide after 2 seconds without mouse movement and come back when you move the mouse or press Tab. Clicker presses don't bring them back.
- **Auto-advance**: off when the presentation starts. Turn it on to play the scenes with their preview timing, continuing from the current frame. It stops on the last scene, and turns off when you switch to another tab or app.
- **Leaving**: press **Escape** or click **Exit presentation**. The Player then shows the scene you ended on, paused, with your text, edits, and open editor unchanged, and focus returns to Present.
- **iPhone and other browsers without full screen**: the presentation covers the whole window instead (including the notch areas, with the controls kept clear of them). Escape and Exit presentation close it the same way.
- **Screen stays on**: while presenting, SceneBeat asks the browser to keep the display awake, and asks again when you come back to the tab. Browsers that don't support this, or refuse, simply let the screen dim as usual.

### Video shapes

| Shape | Size (pixels) | Good for |
|---|---|---|
| 16:9 | 1920 × 1080 | Landscape · YouTube |
| 9:16 | 1080 × 1920 | Portrait · TikTok, Reels, Shorts, 抖音 |
| 1:1 | 1080 × 1080 | Square |
| 4:5 | 1080 × 1350 | Portrait post · Instagram |

16:9 is selected when the app opens. Changing the shape keeps your edits and the current playback position. Text that doesn't fit the frame is shrunk in steps (each kind of text has a minimum size) and, if it still doesn't fit, cut off with `…`.

### Video export

SceneBeat draws each scene onto a canvas and records it with the browser's built-in MediaRecorder. Nothing is uploaded.

- **File type**: MP4 (H.264) when the browser can record it, for example recent Chrome, Edge, and Safari. Otherwise WebM, for example Firefox and older Chrome. The file is named `scenebeat-video-<shape>-YYYYMMDD-HHmmss.mp4` (or `.webm`), where `<shape>` is `16x9`, `9x16`, `1x1`, or `4x5`.
- **No sound**: the video has no audio track. Add music or voice in your editor.
- **Rendering takes real time**: a 60-second storyboard takes about 60 seconds to render. A progress bar shows the percentage and the current scene, and you can cancel at any time.
- **Keep the tab visible while rendering.** Browsers pause drawing in hidden tabs, so SceneBeat stops the export if you switch tabs or minimize the window. Start it again with the tab in front.
- **WebM limitation**: WebM files recorded by Chrome have no duration in the file header, so some players show an unknown length or can't seek until the file has fully loaded. Most editors open them fine. Instagram and TikTok expect MP4, so convert WebM files to MP4 before posting (for example with HandBrake or your video editor's export).
- **Supported browsers**: recent versions of Chrome, Edge, Firefox, and Safari. If a browser can't record video, the Video option is disabled with an explanation, and subtitle and storyboard downloads still work.

### Subtitle export

Choose **Subtitles**, then **SRT** (works almost everywhere, the default) or **WebVTT** (web players and YouTube). You get one caption per scene, timed from the scene durations, so captions line up with the exported video. Files are UTF-8 and named `scenebeat-subtitles-YYYYMMDD-HHmmss.srt` (or `.vtt`).

Importing the file (menu names may differ slightly between versions):

- **CapCut / 剪映**: in the desktop app, open **Text → Local captions** (文本 → 本地字幕), click **Import**, and choose the `.srt` file. The captions land on a text track at the start of the timeline.
- **Premiere Pro**: **File → Import**, choose the `.srt` file, then drag it from the Project panel onto the timeline. It becomes a captions track you can restyle.
- **DaVinci Resolve**: **File → Import → Subtitle**, choose the `.srt` file, then drag it from the Media Pool onto the timeline.
- **YouTube**: in YouTube Studio, open the video, go to **Subtitles → Add → Upload file**, choose **With timing**, and pick the `.srt` or `.vtt` file.

Put the subtitles at the start of the timeline, together with the SceneBeat video, so the times match.

Out of scope: accounts, a backend, network requests, audio processing, and native project files for video editors (CapCut drafts, Premiere `.prproj`, DaVinci `.drp`, FCPXML). Use the SRT file to bring captions into those editors. In-browser silent video export was out of scope for the MVP and is now in scope (see `.kiro/specs/scenebeat-edit-export/`).

## Prerequisites

- Node.js 22.12 or later (`^22.12.0 || >=24.0.0`, as required by the installed Vite, Vitest, and jsdom)
- pnpm 12 (`corepack enable` picks up the version pinned in `package.json`)

## Getting started

```sh
pnpm install   # install dependencies
pnpm dev       # start the Vite dev server
pnpm build     # type-check (tsc --noEmit) and build static files into dist/
pnpm preview   # serve the production build locally
pnpm test      # run all unit and property-based tests once (Vitest)
```

## PWA development

The service worker is registered only in the production build; `pnpm dev` never registers one, so development never serves stale cached files. To try install, offline use, and updates locally, use `pnpm build && pnpm preview`. Service workers only run over HTTPS or on `localhost`, so a deployed copy must be served over HTTPS.

```sh
pnpm generate:pwa-assets   # regenerate the icons and favicon in public/
pnpm build && pnpm check:pwa   # build, then check dist/ for the manifest, service worker, precache list, and relative URLs
```

`pnpm check:pwa` exits with code 0 when the build passes and 1 otherwise, printing each problem. `pnpm build` never runs `generate:pwa-assets`; the generated files under `public/` are committed.

**Screenshots**: `pnpm build && pnpm render:screenshots` renders the install-dialog screenshots from the built app with headless Chrome (set `CHROME_PATH` if Chrome is not in the default place) and replaces `public/screenshots/`; commit the result. `generate:pwa-assets` no longer writes screenshots. If a run fails now and then with "stage did not settle", run it again.

**Deploying under a sub-path**: the build uses relative URLs throughout, so the same `dist/` works at the site root and under a sub-path such as `https://zh30.github.io/scenebeat/`. Upload `dist/` as is; no base setting is needed.

### Manual Chrome checklist

1. Run `pnpm build && pnpm preview` and open DevTools **Application → Manifest**: no errors or warnings; icons, screenshots, shortcuts, share target, and Window Controls Overlay are listed; the installability section reports no issues.
2. **Application → Service workers**: `sw.js` is activated with a scope equal to the page base. **Cache storage**: the `workbox-precache-v2-…` cache lists `index.html`, all bundles, the manifest, and the icons, but no `screenshots/` file and no `og-image.png`.
3. **Network → Offline**, then reload: the app loads. Paste a transcript, edit a scene, and export SRT, JSON, and a video.
4. Install from the address-bar install icon and from the in-app "Install app" button; the installed window opens without browser UI. Right-click the dock or taskbar icon: "New transcript" and "Load sample" work, with the confirmation when a transcript exists.
5. In the installed window, toggle the title bar (the Window Controls Overlay chevron): the header moves into the title bar, dragging works on empty areas, and the buttons still click.
6. Update prompt: change a visible string, rebuild, keep the preview tab open, and reload once: "New version available" appears. Start a video render and confirm Reload is disabled with its note; open a scene editor and confirm the editing note. "Reload" loads the new version with the transcript intact.
7. Saved work: edit, close the window, reopen: the transcript, edits, video shape, and export choice are restored.
8. Share target: open `./?text=Hello%20world.&title=Note` directly (share sheets deliver this only on Android and ChromeOS).
9. Sub-path: run `pnpm exec vite preview --base /scenebeat/` and repeat steps 1 to 3 at `http://localhost:4173/scenebeat/`.
10. iOS Safari (device or simulator): the install hint shows in the tab; after Add to Home Screen the app opens standalone, with content clear of the notch and home indicator and no overscroll bounce.

### Manual install screenshots checklist

Real Chrome capture states, canvas pixels, system fonts, and how Chrome's install dialog shows the images can't be checked in tests.

1. On macOS with Chrome, run `pnpm build && pnpm render:screenshots`: it exits with code 0 and lists seven files, each 1280 × 720 or 750 × 1334 and under 1024 KB. Open each file: the headline and subline are readable; the app capture shows the intended state with no notice, install button, dialog, caret, or focus ring; and the canvas stage (not the plain text fallback) is visible.
2. Run it a second time: `git diff --stat public/screenshots` may show byte changes, but the images look the same.
3. `pnpm build && pnpm check:pwa` passes. Run `pnpm preview`, then in desktop Chrome or Edge open the install dialog from the address bar: the richer install dialog shows the four wide images in order W1 to W4 and the full app description without truncation.
4. Chrome on Android (the same build served over HTTPS or through `chrome://inspect` port forwarding): the install sheet shows the three narrow images in order N1 to N3.
5. DevTools **Application → Manifest**: no warning about screenshots, `form_factor`, sizes, or the description; all seven screenshots are listed with their labels.
6. DevTools **Application → Cache storage**: the `workbox-precache-v2-…` cache has no `screenshots/` entry and no `og-image.png`.
7. Share the site URL in a chat app or a link preview debugger: the description shown starts with the first sentence of the app description.

### Manual layout checklist

jsdom computes no sizes and never scrolls, so the single-screen layout is checked by hand. Run `pnpm build && pnpm preview` and open the DevTools device toolbar. At each size, `[scrollX, scrollY, document.scrollingElement.scrollTop]` in the console must stay `[0, 0, 0]` after scrolling with the wheel, trackpad, touch emulation, and Space or Page Down outside the panels.

1. Sizes: 320×320 (and at 200% zoom), 375×667, 390×844, 844×390 (compact), 767×1024 (compact), 768×1024, 820×1180, 1024×768, 1279×800 (medium), 1280×800, 1440×900, 1920×1080, 2560×1440 (wide, panels fill the window). In each: the frame ends at the viewport bottom, there is no page scrollbar, the layout is the expected one, and columns are at or above their minimum widths.
   - **1a. Wide column widths**: at 1280×800, 1366×768, 1440×900, 1600×900, 1920×1080, and 2560×1440, measure in the Elements panel the border box of each panel and the list width (`.sb-list__rows` `clientWidth` minus its 8 px padding). Expected Transcript / centre / Scenes widths: 340 / 470 / 382 px (1280), 360 / 484 / 434 px (1366), 360 / 558 / 434 px (1440), 360 / 718 / 434 px (1600), 360 / 1038 / 434 px (1920), and 360 / 1678 / 434 px (2560); list width about 332 px at 1280 and 384 px from 1366. From 1366 px with the sample loaded, the selected (unedited) row is one line tall (54 px); an edited selected row keeps its buttons on a second line at every wide size. At 1280×800 the video shape picker is one row and the 16:9 stage is at least 240 px tall.
   - **1b. Full-height Preview**: at 1280×800, 1440×900, 1920×1080, 2560×1440, and 1280×560, with the sample loaded and no notices, check that the centre column holds only the Preview panel from the top to the bottom of the panel area, and that the right column shows Scenes above Download. For each video shape, measure `.sb-player__stage-region` and `.sb-player__screen`. Expected screen sizes (± 4 px), as 16:9 / 9:16 / 1:1 / 4:5:
     - 1280×800: 428 × 241, 252 × 448, 428 × 428, 358 × 448
     - 1440×900: 516 × 290, 308 × 548, 516 × 516, 438 × 548
     - 1920×1080: 996 × 560, 410 × 728, 728 × 728, 582 × 728
     - 2560×1440: 1636 × 920, 612 × 1088, 1088 × 1088, 870 × 1088
     - 1280×560: 370 × 208 for 16:9, with no Preview scroll

     If the stage region height differs from "viewport height − 352 px" by more than 8 px, record the measured Preview content height and correct the "Wide column heights" table in `.kiro/specs/scenebeat-app-layout/design.md`. Expected Download / Scenes panel heights with "Video" chosen: 437 / 271 px at 1280×800 (Download scrolls about 60 px to its button), 478 / 330 px at 1440×900 (Download button visible without scrolling), 478 / 510 px at 1920×1080, 478 / 870 px at 2560×1440, and 260 / 208 px at 1280×560. The three format cards are stacked in one column, and the SRT/WebVTT pills wrap without clipping. Choosing "Subtitles" or starting a render makes the Download panel scroll, while the Scenes panel shrinks to no less than 208 px. Tab from the Player's Next button goes to the first Download control, then to the Scenes panel. With the offline-ready notice shown, the Download button scrolls clear of it. The scene rows look as before at 1366×768 and 1440×900. Medium (1024×768, 1080×802) and compact (390×844) look as before.
2. Each panel scrolls on its own, shows a scrollbar, and stops at its ends without moving the page: Transcript with a long transcript, Scenes with 100 scenes, Download with all notices, Preview at a short window height.
3. Player: all four video shapes fill the stage area by width or height; in a very short window the Preview panel scrolls and the stage stays 120 px tall.
   - **3a. Medium fit**: at 1080×802 and 1024×768, with the sample loaded and no notices, measure in the Elements panel. For each video shape the stage is at least 240 px tall at 1080×802 and at least 220 px at 1024×768. The Preview panel's `scrollHeight` equals its `clientHeight`, so the controls and position are visible. The Transcript panel shows "Load sample", "Clear", and the saved note without scrolling. The Scenes panel is at least 208 px tall, and the Download panel at least 160 px tall and scrolls. Compare the measured Preview content without the stage (expected about 280 px) and the Transcript content (461 px) with `--sb-preview-need` and `--sb-transcript-need` in `src/styles/app.css`, and adjust the constants if they differ by more than their slack. Repeat at 1280×800 and 1440×900 (wide, where the Preview panel has no Download panel below it) and at 768×1024 (medium portrait) and check that nothing is clipped.
   - **3b. Video shape buttons**: at 1024, 1080, 1280, 1440, and 1920 px wide the picker is one row showing "16:9 Landscape", "9:16 Portrait", "1:1 Square", and "4:5 Portrait post" in full, with no "…". At 390×844 and in a 768×1024 window it is two rows of two, with the platform lists wrapping. VoiceOver reads "16:9 Landscape · YouTube" in both arrangements. In compact the Download panel fills the panel area (no 50% height cap).
4. Compact tabs: tabs switch panels; an open scene editor with unsaved text survives switching; start a render, switch to Scenes, and watch the percentage on the Download tab, then the "New result" dot when it ends.
5. On-screen keyboard (real Android Chrome and iOS Safari devices): focus the transcript and a scene editor field. The field stays visible above the keyboard and the tab bar hides; after closing the keyboard the tab bar returns and the page is not shifted.
6. Notices: trigger the offline-ready notice and the update prompt. The last controls of each bottom panel can scroll clear of them, and in compact the notices sit above the tab bar.
7. Replace confirmation: open `./?text=Hello.` with a transcript present. The page does not scroll, and after "Replace" focus moves to the Preview heading.
8. Installed window with the Window Controls Overlay on and off; iOS standalone with the notch and home indicator.
9. Sub-path: run `pnpm exec vite preview --base /scenebeat/`, repeat step 1 at two sizes, then run `pnpm check:pwa`.
10. Keyboard-only pass in wide, medium, and compact: the tab order follows the panel order (Transcript, Preview, Download, Scenes; in wide, Download sits at the bottom right and still comes before Scenes), focus outlines are not cut off at panel edges, and the arrow keys move between tabs.

### Manual scene list checklist

jsdom computes no sizes and has no native picker, so the compact scene list is checked by hand. Run `pnpm dev` (or `pnpm build && pnpm preview`), load the sample, and use the DevTools device toolbar.

1. Widths: measure the list width as the `.sb-list__rows` content box (`clientWidth` minus 8). Check the Scenes panel at 280 px (compact 320×640), a 500 px compact window (list width 434 px), medium 1024×768 (438 px) and 1080×802 (466 px), the wide side column at 1440×900 (about 384 px), and 384 px (wide 1920×1080). At each: no horizontal scroll in the list; a one-line row is at most 56 px tall; "Edited" is never cut off. With a mouse (fine pointer), the selected row's buttons sit on the first line at 434, 438, and 466 px, both for an unedited and for an edited selected row. At 384 px an unedited selected row shows its buttons on the first line, and an edited one puts them on a second line at every wide size. Elsewhere they sit on the first line only when the text keeps at least 160 px (unedited) or 104 px (edited), otherwise on a right-aligned second line. Repeat 434 px with touch emulation (coarse pointer): the buttons are on the first line for an unedited selected row (needs 25rem = 400 px) and on the second line for an edited one (needs 28rem = 448 px).
2. Long text: paste a 300-character Chinese sentence, a 60-character URL, and a long English sentence. Each row, including the selected one, shows at most two lines ending in "…"; the Player shows the full text; text can be selected by dragging, and double-clicking selects a word without opening the editor.
3. Chip and native picker: clicking opens the picker with four names and the current one checked; Tab to a chip and open it with Space, Enter, or Alt+Down; arrows move and Enter chooses; Escape and clicking outside close without a change; choosing the shown template leaves the row unedited; changing a non-selected row keeps the Player position. With touch emulation and on a real phone, tapping just outside the pill (inside 44 px) opens the native picker, and iOS Safari does not zoom.
4. Keyboard and focus: in the selected row the Tab order is row, chip, edit, reset. Play with focus on "Edit text": focus follows to that button on the next row and the list does not scroll. Reset moves focus to "Edit text"; Save and Cancel return focus to "Edit text"; focus outlines are not clipped by the panel.
5. Editor: Enter saves, Shift+Enter does nothing, Escape cancels, and Enter while choosing a Chinese IME candidate does not save. Empty text shows "Scene text can't be empty." under the field. The editing row's dashed highlight differs from the selected row's. Pressing Next in the Player keeps the editor and its draft.
6. Render lock: start a video export. Chips are dimmed with their names visible, edit and editor controls are disabled, and rows can still be selected. After Cancel everything is enabled again.
7. Header and summary: at a 320 px panel content width, the Scenes header shows "All scenes", the scene total, and "Click to preview" on one line. The per-template count line is one line at most 28 px tall at 320 px and in the wide side column at 1440×900. At 200% browser text size both wrap without being cut off.
8. Contrast (DevTools colour picker): the scene number, chip text, and "Edited" are at least 4.5:1 against their backgrounds; action icons and the selected-row border are at least 3:1.
9. Reduced motion (DevTools **Rendering → prefers-reduced-motion: reduce**): selecting rows, opening the editor, and showing the buttons change instantly.
10. Screen reader (VoiceOver): a row reads as "3 Then we launched the beta. Edited, button, current"; the chip reads "Template for scene 3, Timeline, pop-up button" (or "combo box").

### Manual scene visuals checklist

Real glyphs, canvas pixels, frame pacing, and screen readers can't be checked in jsdom. Run `pnpm dev` in Chrome and load the sample.

1. Step through every scene look (use the template chip to force templates on a few unrelated sentences) in 16:9, 9:16, 1:1, and 4:5.
2. Check the timing at normal speed and slowed 4× (DevTools Animations panel): staggered elements read as one sequence, nothing moves while you read, and the exit is quick.
3. Export MP4 (and WebM by disabling MP4 support) for each shape. Compare the preview and the file at the start, mid-entrance, the settled frame, and mid-exit of the same scene, and check that the export skips no frames.
4. Turn on reduced motion in the operating system: the preview only fades (200 ms), and the exported video is unchanged.
5. Lay a TikTok or Reels screenshot over a 9:16 frame: text and decorations stay clear of the top 12% and the bottom 20%.
6. Record a 30-second Performance trace of the preview at 1920×1080: the painter's self time is at most 8 ms at the 95th percentile, and at most 2% of frames take over 20 ms.
7. Read a scene with VoiceOver or NVDA: the text alternative is read once, and the position label is the only live announcement.
8. Check Chinese line breaks in long quotes and statements: no line starts with a closing bracket or with punctuation such as `，` or `。`.
9. Stub `HTMLCanvasElement.prototype.getContext` to return `null` and reload: the Player shows the settled text as DOM and fades between scenes.
10. Watch the count-up of a value with a prefix (for example `$25,000` in "Revenue reached $25,000.") in 16:9 and 9:16. The right edge stays fixed, so `$` sits at its final position while digits appear from the right, and a gap shows early in the count. If the gap looks wrong, switch to a centred count-up (see "Count-up anchor" in the scene-visuals design).

### Manual presenting checklist

Real fullscreen changes, clicker keys, the screen wake lock, pointer hiding, canvas sharpness on large displays, and screen reader announcements can't be checked in jsdom. Run `pnpm dev` (or `pnpm build && pnpm preview`) and load the sample.

1. Chrome, Edge, and Safari on macOS with a second display or projector: paste a transcript and press Present at once; step with the arrow keys and Space; move the window to the other display while presenting (the stage refits, with no blur); leave with Escape and with "Exit presentation". The editor is where you left it and focus is on Present.
2. A presentation clicker sending Page Up and Page Down (and, if it has them, F5 and Escape): one scene per press, no page reload, and the controls stay hidden.
3. Safari on iPhone: the presentation covers the screen including the notch areas, the controls stay inside the safe area, rotating refits the stage, and the close button works.
4. An iPad (Safari, prefixed fullscreen): the presentation enters full screen, and the system swipe-down exit closes it once.
5. Reduced motion on (macOS and iOS): the stage only fades, and the controls appear and disappear without a fade.
6. Screen wake lock: set the laptop's screen timeout to 1 minute and present without Auto-advance for 2 minutes without input; the screen stays on. Switch to another app and back: the lock is requested again (Chrome DevTools **Application** shows no errors).
7. A 4K display at device pixel ratio 1 and 2: text edges are sharp at both, and the Performance panel shows frame paint times close to the 1920×1080 budget at ratio 1 (the canvas is 3840×2160 in both cases).
8. Auto-advance: turn it on while a scene is holding (no jump back to the entrance), let it run to the end (it stops on the last scene and the toggle turns off), and switch tabs while it runs (it is off when you return).
9. VoiceOver: the dialog is announced as "Presentation", the position is announced on each scene change, and the scene text can be read by moving the virtual cursor.

## Link preview image

When someone pastes the SceneBeat link into Facebook, YouTube (community posts and comments), X, LinkedIn, Slack or iMessage, the preview card uses `public/og-image.png` (1200 × 630) and the Open Graph and Twitter Card tags in `index.html`.

- **Design source:** `scripts/og/og-image.html`. Edit it, then run `pnpm render:og-image` to re-render the PNG with headless Chrome (set `CHROME_PATH` if Chrome is not in the default place). The script fails if the output is not exactly 1200 × 630.
- **Site address:** crawlers need absolute URLs, so `index.html` uses `%VITE_SITE_URL%`. The deploy workflow sets it from the `SITE_URL` repository variable (see Deployment); local builds default to `https://scenebeat.zhanghe.dev/` unless you run `VITE_SITE_URL=https://your-domain/ pnpm build`.
- **Offline cache:** the image is left out of the service worker precache, because only crawlers need it.
- **Checking a preview:** previews only work once the site is public. After deploying, paste the URL into the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and click "Scrape Again"; Facebook caches previews, so do this after every image change.

## Deployment (Cloudflare)

SceneBeat is deployed to **Cloudflare Workers static assets** at <https://scenebeat.zhanghe.dev/> by GitHub Actions. There is no server code: `wrangler.jsonc` serves the built `dist/` folder, falls back to `index.html` for unknown paths, and `public/_headers` sets caching (the service worker and HTML are always revalidated; hashed `assets/*` are cached for a year).

- **CI** (`.github/workflows/ci.yml`) runs tests, build and `pnpm check:pwa` on every pull request and push to `main`.
- **Release** (`.github/workflows/deploy.yml`) runs when you push a version tag `vX.Y.Z` that points at a commit on `main`. It installs, tests, builds, checks the PWA output, deploys with Wrangler, and creates a GitHub Release with generated notes.

To release:

```sh
git switch main && git pull
git tag v1.0.0
git push origin v1.0.0
```

To redeploy an existing tag, run the "Deploy to Cloudflare" workflow from the Actions tab and enter the tag. Tags that are not `vX.Y.Z`, or that point at a commit outside `main`, fail before anything is deployed.

### Repository settings needed

| Kind | Name | Value |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API token with **Account → Workers Scripts → Edit** |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID |
| Variable | `SITE_URL` | Public address with a trailing slash: `https://scenebeat.zhanghe.dev/` |

`SITE_URL` is used for the absolute Open Graph image URLs, so it must match the address people share.

To try a deploy locally: `pnpm build && pnpm exec wrangler deploy --dry-run`.

## Storyboard JSON format

SceneBeat exports version `"1.1"`. It adds one field per scene, `templateSource`, placed right after `template`: `"auto"` when SceneBeat chose the template, `"manual"` when you picked it. Version `"1.0"` files (the MVP format, with no `templateSource`) are still accepted by the validator and the hook. Everything else is the same in both versions.

An exported storyboard looks like this:

```json
{
  "version": "1.1",
  "createdAt": "2026-10-31T12:00:00.000Z",
  "sceneCount": 2,
  "scenes": [
    {
      "index": 0,
      "text": "Revenue grew 45% last quarter.",
      "template": "big-number",
      "templateSource": "auto",
      "durationMs": 2250,
      "data": {
        "value": "45%"
      }
    },
    {
      "index": 1,
      "text": "She said \"ship it\".",
      "template": "quote",
      "templateSource": "manual",
      "durationMs": 2000,
      "data": {
        "quote": "ship it"
      }
    }
  ]
}
```

Top-level fields:

| Field | Type | Rule |
|---|---|---|
| `version` | string | `"1.1"` (current) or `"1.0"` (MVP format) |
| `createdAt` | string | ISO 8601 timestamp |
| `sceneCount` | integer | Equals `scenes.length` |
| `scenes` | array | Scenes in playback order |

Scene fields:

| Field | Type | Rule |
|---|---|---|
| `index` | integer | Equals the scene's position in `scenes` (0, 1, 2, …) |
| `text` | string | Non-empty, trimmed sentence text |
| `template` | string | `big-number`, `keyword-highlight`, `quote`, or `timeline` |
| `templateSource` | string | Version 1.1 only, and required there: `"auto"` or `"manual"`. Not allowed in version 1.0 |
| `durationMs` | integer | Display time in ms, from 2000 to 8000 |
| `data` | object | Template-specific highlighted data (below) |

`data` by template:

| Template | `data` |
|---|---|
| `big-number` | `{ "value": string }`, the first numeric match (or the sentence's first word when you chose the template for a sentence without a number) |
| `keyword-highlight` | `{ "keywords": string[] }`, 1 to 3 keywords |
| `quote` | `{ "quote": string }`, the text inside the quotation marks (or the whole sentence when there are none) |
| `timeline` | `{ "label": string }`, the matched year, date, or sequence marker (or the sentence's first word when there is none) |

The file uses two-space indentation and a fixed key order (`version`, `createdAt`, `sceneCount`, `scenes`; within a scene `index`, `text`, `template`, `templateSource` in version 1.1, `durationMs`, `data`), so serializing, parsing, and serializing again gives identical text. The rules are enforced by `src/core/validate.ts`.

To validate a file from the command line:

```sh
pnpm exec tsx scripts/validate-storyboard.ts path/to/file.storyboard.json
```

The script prints each error as `path: message` and exits with code 1 on validation errors or malformed JSON, and 0 otherwise.

## Kiro setup

- **Steering files** in `.kiro/steering/` describe the product, the tech stack, and the directory structure, so Kiro follows the project's conventions.
- **Storyboard validation hook** in `.kiro/hooks/` runs `scripts/validate-storyboard.ts` whenever a `*.storyboard.json` or `scenebeat-storyboard-*.json` file is saved in the workspace, and reports any validation errors.
- The spec for the MVP (requirements, design, and tasks) is in `.kiro/specs/scenebeat-mvp/`. The spec for scene editing, subtitles, and video export is in `.kiro/specs/scenebeat-edit-export/`. The spec for the installable, offline PWA (install, offline use, updates, saved work, shortcuts, and share target) is in `.kiro/specs/scenebeat-pwa/`.

## License

[MIT](LICENSE)
