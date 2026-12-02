/**
 * Guide_Content: the twelve Guide_Sections of the in-app help guide
 * (scenebeat-help-guide Requirements 7 and 8, design "Guide content outline").
 *
 * Plain data, checked by `checkGuide` in `src/core/guide.ts`. UI names are `ui`
 * inlines written exactly as the app shows them; key names are `keys` inlines
 * of KeyboardEvent.key values. No Markdown, no HTML, no links.
 */
import type { GuideBlock, GuideSection, Inline, NoteTone, RichText } from '../core/guide.ts';
import { ASPECT_RATIOS } from '../core/aspectRatio.ts';
import { NEXT_KEYS, PREVIOUS_KEYS } from '../core/presenterKeys.ts';

// ---------- Inline helpers ----------

const ui = (text: string): Inline => ({ k: 'ui', text });
const code = (text: string): Inline => ({ k: 'code', text });
const strong = (text: string): Inline => ({ k: 'strong', text });
/** One key or a chord. */
const key = (...keys: string[]): Inline => ({ k: 'keys', keys });

/** Inlines joined by a separator, e.g. a list of keys or code names. */
function joined(items: readonly Inline[], separator = ', '): RichText {
  const out: Inline[] = [];
  items.forEach((item, index) => {
    if (index > 0) out.push(separator);
    out.push(item);
  });
  return out;
}

/** Each key as its own `keys` inline, comma-separated. */
const keyList = (keys: readonly string[]): RichText => joined(keys.map((k) => key(k)));
const codeList = (names: readonly string[]): RichText => joined(names.map(code));

// ---------- Block helpers ----------

const lead = (...text: Inline[]): GuideBlock => ({ kind: 'paragraph', text, lead: true });
const p = (...text: Inline[]): GuideBlock => ({ kind: 'paragraph', text });
const h = (title: string): GuideBlock => ({ kind: 'subheading', title });
const bullets = (...items: RichText[]): GuideBlock => ({ kind: 'list', style: 'bullets', items });
const steps = (...items: RichText[]): GuideBlock => ({ kind: 'list', style: 'steps', items });
const figure = (file: string): GuideBlock => ({ kind: 'figure', file });
const note = (tone: NoteTone, text: RichText, title?: string): GuideBlock =>
  title === undefined ? { kind: 'note', tone, text } : { kind: 'note', tone, title, text };
function table(
  id: string,
  caption: string,
  header: readonly string[],
  rows: readonly (readonly RichText[])[],
  rowHeaders = false,
): GuideBlock {
  return rowHeaders ? { kind: 'table', id, caption, header, rows, rowHeaders } : { kind: 'table', id, caption, header, rows };
}

// ---------- Sections ----------

const gettingStarted: GuideSection = {
  id: 'getting-started',
  title: 'Getting started',
  blocks: [
    lead('SceneBeat turns a podcast or video transcript into a storyboard of animated scenes, right in your browser.'),
    steps(
      ['Paste Chinese and/or English text into the Transcript box, or press ', ui('Load sample'), ' to try the built-in example.'],
      ['Stop typing for a moment. SceneBeat rebuilds the scenes 300 ms after your last keystroke.'],
      ['Watch the scenes in the Preview and adjust them in the Scenes list.'],
      ['Download a video, subtitles, or the storyboard from the Download panel.'],
    ),
    figure('transcript-panel.png'),
    h('How text becomes scenes'),
    p(
      'Each sentence becomes one scene. SceneBeat splits the text at the English marks ',
      code('. ! ?'),
      ', at the Chinese marks ',
      code('。 ！ ？ ； …'),
      ', and at line breaks.',
    ),
    bullets(
      ['Runs such as ', code('?!'), ' or ', code('……'), ' count as one break.'],
      ['Closing quotes and brackets stay with their sentence.'],
      ['Decimals such as ', code('3.5'), ' are not split.'],
    ),
    h('The four panels'),
    p(
      'SceneBeat has four panels: ',
      ui('Transcript'),
      ', ',
      ui('Preview'),
      ', ',
      ui('Scenes'),
      ', and ',
      ui('Download'),
      '. How they are arranged depends on the size of your window:',
    ),
    bullets(
      ['Wide windows show three columns: Transcript on the left, Preview in the centre, and Scenes above Download on the right.'],
      [
        'Medium windows show the Preview with Download below it, and a side column that switches between Transcript and Scenes with the ',
        ui('Transcript'),
        ' and ',
        ui('Scenes'),
        ' switch.',
      ],
      ['Small screens and short windows show one panel at a time. Switch panels with the tab bar at the bottom.'],
    ),
    p('The page itself never scrolls. Each panel scrolls on its own when its content is long.'),
    note('tip', [
      'The ',
      ui('Help'),
      ' button (the question mark at the top right) opens this guide again at any time.',
    ]),
  ],
};

const sceneStyles: GuideSection = {
  id: 'scene-styles',
  title: 'Scene styles',
  blocks: [
    lead('Each sentence gets one of four styles, chosen from its text. SceneBeat checks the rules in the order below, and the first rule that matches wins.'),
    table(
      'style-rules',
      'How SceneBeat picks a style',
      ['Style', 'Chosen when the sentence has', 'Example'],
      [
        [
          [ui('Quote')],
          ['Text inside ', code('"…"'), ', ', code('“…”'), ', ', code('「…」'), ', or ', code('『…』')],
          ['Our guest said, "Every haunted project starts with a single clear spec."'],
        ],
        [
          [ui('Timeline')],
          [
            'A year from 1000 to 2999, a date, or a sequence word such as ',
            ...codeList(['first', 'then', 'next', 'finally', 'after that', '首先', '然后', '接着', '最后', '之后', '2025年']),
          ],
          ['首先，我们把需求写成清晰的验收标准。'],
        ],
        [
          [ui('Big number')],
          ['A number, a percentage, a currency amount, or a Chinese numeral with ', ...codeList(['万', '亿', '倍']), ', or ', code('%')],
          ['Teams that wrote specs shipped 45% fewer bugs this season.'],
        ],
        [
          [ui('Keywords')],
          ['Anything else. The scene shows 1 to 3 keywords from the sentence.'],
          ['Tonight we talk about spooky prototypes and spec-driven development.'],
        ],
      ],
    ),
    figure('scene-styles.png'),
    p('Each style has several looks, picked from the sentence itself.'),
    h('Big number'),
    bullets(
      ['Currency, a percent with a bar that fills to the value, a multiplier, a scaled count (', ...codeList(['万', '亿', 'million']), '), or a plain number.'],
      ['The number counts up to its value.'],
      ['An up or down arrow appears when the sentence says the value rose or fell.'],
    ),
    h('Quote'),
    bullets(
      ['Short quotes are centred under a large quote mark.'],
      ['Long quotes are left-aligned beside a drawn rule.'],
      ['A named speaker, such as "Lisa Su said" or "张老师说", becomes the attribution line. Pronouns such as "she" or "她" don\'t count.'],
    ),
    h('Timeline'),
    bullets(
      ['A year.'],
      ['A date, with the year above and the day as the hero.'],
      ['A sequence step, such as ', code('first'), ', ', code('then'), ', or ', code('最后'), ', on a track with three nodes.'],
      ['Or a plain timeline scene.'],
    ),
    h('Keyword highlight'),
    bullets(
      ['A statement or a question. The template chip calls this style ', ui('Keywords'), '.'],
      ['The first keyword gets a marker sweep, and the others get an underline.'],
    ),
    p(
      'There are no settings for the look. It comes from the sentence and adds nothing to the storyboard file. To use a different style, change it with the chip (see Editing scenes).',
    ),
  ],
};

const editingScenes: GuideSection = {
  id: 'editing-scenes',
  title: 'Editing scenes',
  blocks: [
    lead('You can fix any scene in its row of the Scenes list. Your edits never change the text in the Transcript box.'),
    figure('scene-editing.png'),
    h('Choose a style'),
    bullets(
      ['Click or tap the coloured chip on any row, then pick one of the four styles from the browser\'s picker.'],
      ['A style you choose always wins over the automatic one.'],
      ['Choosing the style that is already shown changes nothing.'],
      ['With the keyboard, press ', key('Tab'), ' until the chip has focus, then press ', key(' '), ', ', key('Enter'), ', or ', key('Alt', 'ArrowDown'), ' to open the picker.'],
    ),
    h('Edit the text'),
    steps(
      ['Click the row to select it.'],
      ['Press ', ui('Edit text'), ' (the pencil button) on the selected row.'],
      ['Change the text, then press ', ui('Save'), ' or ', key('Enter'), ' to keep it. Press ', ui('Cancel'), ' or ', key('Escape'), ' to close the editor without changes.'],
    ),
    bullets(
      ['Line breaks become spaces.'],
      ['The scene stays one scene, even if the new text has several sentences.'],
      ['The scene\'s duration is worked out again from the new text.'],
      ['Empty text is refused with the message ', ui("Scene text can't be empty.")],
    ),
    h('Undo edits'),
    p(
      'On a selected row that you have edited, press ',
      ui('Reset to automatic'),
      ' (the reset button). It removes every edit of that scene. Other scenes keep their edits.',
    ),
    h('What keeps an edit'),
    bullets(
      ['Edited rows show an ', ui('Edited'), ' marker. Untouched rows show none.'],
      ['An edit belongs to its sentence, and for a repeated sentence, to which copy it is. So the edit stays when you change other sentences.'],
      ['Changing or deleting that sentence, pressing ', ui('Clear'), ', or pressing ', ui('Load sample'), ' drops the edit.'],
    ),
    note('tip', ['While a video renders, the chips and the edit buttons are disabled, but you can still select rows.']),
  ],
};

const videoShapes: GuideSection = {
  id: 'video-shapes',
  title: 'Video shapes',
  blocks: [
    lead('Pick the video shape above the Preview. The preview and the exported video always have the same shape.'),
    table(
      'aspect-ratios',
      'The four video shapes',
      ['Shape', 'Size (pixels)', 'Good for'],
      ASPECT_RATIOS.map((r) => [[ui(r.label)], [`${r.width} × ${r.height}`], [r.hint]]),
    ),
    figure('video-shapes.png'),
    bullets(
      ['16:9 is chosen the first time you open SceneBeat. After that, SceneBeat remembers your choice.'],
      ['Changing the shape keeps your edits and the playback position.'],
      ['In 9:16 the text stays clear of the top 12% and the bottom 20% of the frame, where TikTok and Reels put their buttons.'],
      ['Text that doesn\'t fit shrinks in steps. If it still doesn\'t fit, it ends with ', code('…'), '.'],
      ['On medium and small screens the shapes are small buttons. Point at one, or press and hold it, to see what the shape is for in its tooltip.'],
    ),
  ],
};

const previewPlayback: GuideSection = {
  id: 'preview-playback',
  title: 'Preview and playback',
  blocks: [
    lead('The Preview plays your scenes as they will look in the video.'),
    figure('preview-desktop.png'),
    bullets(
      [ui('Play'), ' and ', ui('Pause'), ' start and stop playback. ', ui('Previous'), ' and ', ui('Next'), ' move one scene.'],
      ['The position label, such as ', code('3 / 12'), ', shows the current scene and the number of scenes.'],
      ['Click a row in the Scenes list to jump to that scene.'],
      ['Each scene lasts its reading time: 1 second, plus 0.25 second per English word and 0.2 second per Chinese character, from 2 to 8 seconds.'],
      ['The parts of a scene enter one after another, then stay still while you read. Every scene except the last leaves in a quick 240 ms exit.'],
      ['The Preview uses the same renderer as the video export, so it shows exactly the frames the video will have.'],
    ),
    p('On small screens, open the ', ui('Preview'), ' tab in the tab bar to see the Preview.'),
    figure('preview-phone.png'),
    note(
      'tip',
      ['When your system asks for reduced motion, the Preview only fades between scenes. The exported video always has full motion.'],
      'Reduced motion',
    ),
    p('If your browser can\'t draw on a canvas, the Preview shows the scene text without motion.'),
  ],
};

const presenting: GuideSection = {
  id: 'presenting',
  title: 'Presenting full screen',
  blocks: [
    lead(ui('Present'), ' shows your scenes full screen on black, one at a time.'),
    steps(
      ['Select the scene you want to start from.'],
      ['Press ', ui('Present'), ', next to the position label in the Preview.'],
      ['Move between scenes with the keys below or a presentation clicker.'],
      ['Leave with ', key('Escape'), ' or ', ui('Exit presentation'), '.'],
    ),
    figure('presenting.png'),
    table(
      'presenter-keys',
      'Keys while presenting',
      ['Action', 'Keys'],
      [
        [['Next scene'], keyList(NEXT_KEYS)],
        [['Previous scene'], keyList(PREVIOUS_KEYS)],
        [['First scene'], [key('Home')]],
        [['Last scene'], [key('End')]],
        [['Leave the presentation'], [key('Escape')]],
      ],
    ),
    bullets(
      [ui('Present'), ' is disabled when there are no scenes and while a video renders. If you typed text a moment ago, SceneBeat turns it into scenes first.'],
      ['Each scene plays its entrance and then stays on screen until you move on. This manual advance is the default.'],
      ['Holding a key down moves one scene, not many.'],
      ['Keys pressed with Ctrl, Cmd, or Alt are left to the browser.'],
      ['A clicker\'s start-show key (F5) doesn\'t reload the page.'],
      ['Clicking the stage only shows the controls. It doesn\'t change the scene.'],
      [ui('Auto-advance'), ' plays the scenes with their preview timing and stops on the last scene. It turns off when you switch to another tab or app.'],
      ['The controls and the pointer hide after 2 seconds without mouse movement. Move the mouse or press ', key('Tab'), ' to bring them back. Clicker presses don\'t bring them back.'],
      ['After you leave, the Preview shows the scene you ended on, paused, and focus returns to ', ui('Present'), '.'],
      ['On small screens ', ui('Present'), ' shows only its icon.'],
    ),
    note('limit', [
      'Where the browser has no full screen for web pages (for example on iPhone), the presentation covers the whole window instead. ',
      key('Escape'),
      ' and ',
      ui('Exit presentation'),
      ' work the same. SceneBeat asks the browser to keep the screen on while you present. Where the browser doesn\'t allow that, the screen dims as usual.',
    ]),
  ],
};

const exporting: GuideSection = {
  id: 'exporting',
  title: 'Exporting',
  blocks: [
    lead('The Download panel makes three kinds of files, all in your browser.'),
    figure('download-panel.png'),
    table(
      'export-files',
      'Export files for a download at 20:30:00 on 31 October 2026',
      ['Export', 'File name', 'What you get'],
      [
        [
          [ui('Video')],
          [code('scenebeat-video-16x9-20261031-203000.mp4'), ' (or ', code('.webm'), '; ', ...codeList(['16x9', '9x16', '1x1', '4x5']), ' names the shape)'],
          ['A silent video of your scenes'],
        ],
        [
          [ui('Subtitles')],
          [code('scenebeat-subtitles-20261031-203000.srt'), ' (or ', code('.vtt'), ')'],
          ['One caption per scene, for your video editor'],
        ],
        [
          [ui('Storyboard (JSON)')],
          [code('scenebeat-storyboard-20261031-203000.json')],
          ['Every scene as data'],
        ],
      ],
    ),
    p(
      'The ',
      code('YYYYMMDD-HHmmss'),
      ' part of each name is the date and time of the download on your device: year, month, and day, then hours, minutes, and seconds. So files never overwrite each other.',
    ),
    h('Choose a file type'),
    bullets(
      ['Choose a file type with the ', ui('Video'), ', ', ui('Subtitles'), ', and ', ui('Storyboard (JSON)'), ' buttons. Point at a button to see what it makes.'],
      ['The line next to the download button says what you get, for example ', code('16:9 · 42.5 seconds · no sound'), '.'],
      ['For subtitles, choose ', ui('SRT'), ' (the default) or ', ui('VTT'), '.'],
      ['While a video renders, the progress bar, the percentage, the scene number, and ', ui('Cancel'), ' replace the download button.'],
    ),
    h('Video'),
    bullets(
      ['Choose ', ui('Video'), ', then press ', ui('Download video'), '.'],
      ['You get an MP4 (H.264) file where the browser can record one, otherwise a WebM file. The video has no sound.'],
      ['Rendering takes real time: a 60-second storyboard takes about 60 seconds.'],
      ['The progress bar shows the percentage and the current scene. ', ui('Cancel'), ' stops the render.'],
      ['Keep the tab visible while the video renders. A hidden tab stops the export.'],
      ['On small screens the ', ui('Download'), ' tab shows the percentage, and a dot marks a new result.'],
    ),
    note('limit', [
      'If the browser can\'t record video, the ',
      ui('Video'),
      ' option is disabled with an explanation. Subtitles and the storyboard still work.',
    ]),
    h('Subtitles'),
    bullets(
      ['Choose ', ui('Subtitles'), ', then pick ', ui('SRT'), ', the default, or ', ui('VTT'), '. Then press ', ui('Download subtitles'), '.'],
      ['The file has one caption per scene, timed from the scene durations.'],
      ['The file is UTF-8, so Chinese text shows correctly.'],
    ),
    table(
      'subtitle-imports',
      'Importing the subtitle file',
      ['Editor', 'How to import'],
      [
        [['CapCut / 剪映'], ['Text → Local captions → Import, then choose the ', code('.srt'), ' file.']],
        [['Premiere Pro'], ['File → Import, then drag the file onto the timeline.']],
        [['DaVinci Resolve'], ['File → Import → Subtitle, then drag it from the Media Pool onto the timeline.']],
        [['YouTube'], ['YouTube Studio → Subtitles → Add → Upload file → With timing.']],
      ],
    ),
    note('tip', ['Put the subtitles at the start of the timeline, together with the SceneBeat video, so the times match.']),
    h('Storyboard (JSON)'),
    p(
      'Choose ',
      ui('Storyboard (JSON)'),
      ', then press ',
      ui('Download storyboard'),
      '. The file lists every scene with its text, style, and duration, and whether you chose the style yourself. SceneBeat checks the file before the download. It is meant for developers and other tools.',
    ),
  ],
};

const installOffline: GuideSection = {
  id: 'install-offline',
  title: 'Install and offline',
  blocks: [
    h('Install the app'),
    bullets(
      ['In Chrome or Edge on desktop and Android, press the ', ui('Install app'), ' button at the top, or use the browser\'s install icon.'],
      ['If you dismiss the button, it stays hidden.'],
      ['On iPhone and iPad, open SceneBeat in Safari, tap ', strong('Share'), ', then ', strong('Add to Home Screen'), '. SceneBeat shows this hint at the top.'],
    ),
    h('Offline'),
    p(
      'After the first visit, the whole app works without a connection, this guide and its pictures included, and video export too. A one-time ',
      ui('Ready to work offline'),
      ' notice tells you when this is done.',
    ),
    h('Updates'),
    p(
      'When a new version is ready, SceneBeat shows ',
      ui('New version available'),
      ' with ',
      ui('Reload'),
      ' and ',
      ui('Later'),
      '. SceneBeat never reloads on its own. ',
      ui('Reload'),
      ' is disabled while a video renders, while a scene text editor is open, and while you present.',
    ),
    h('Shortcuts and sharing'),
    bullets(
      ['In the installed app, open ', ui('New transcript'), ' or ', ui('Load sample'), ' from the dock, taskbar, or home-screen icon.'],
      ['On Android and ChromeOS, share text from another app into SceneBeat, and it becomes the transcript.'],
      ['When a different transcript is open, SceneBeat asks ', ui('Replace your current transcript?'), ' Press ', ui('Replace'), ' to go ahead, or ', ui('Keep current'), ' to keep your text.'],
      ['Shortcuts and shares wait until a running video render finishes.'],
    ),
    note('limit', ['Installing, shortcuts, and sharing depend on your browser and your operating system.']),
  ],
};

const savedWorkPrivacy: GuideSection = {
  id: 'saved-work-privacy',
  title: 'Saved work and privacy',
  blocks: [
    bullets(
      ['SceneBeat runs entirely in your browser. Nothing is uploaded, and there is no account.'],
      ['Your transcript, scene edits, video shape, and export choices are saved in this browser\'s local storage, on this device only, and restored the next time you open SceneBeat. They are not synced to other devices.'],
      [ui('Clear'), ' empties the transcript and the edits and removes the saved copy.'],
      ['Very large transcripts (over about one million characters) are not saved, and a notice tells you so.'],
      ['If the browser blocks storage, a notice says ', ui("Your work can't be saved in this browser"), '.'],
      ['With two SceneBeat windows open, the last change wins.'],
    ),
    note('privacy', ['Nothing you type leaves your device, unless you download a file and share it yourself.']),
  ],
};

const aiAssistant: GuideSection = {
  id: 'ai-assistant',
  title: 'Using with an AI assistant',
  blocks: [
    lead(
      'Some browsers let an AI assistant work with web pages through a feature called WebMCP. Where your browser supports it, SceneBeat offers the assistant a set of tools, so you can ask the assistant to do things in SceneBeat for you.',
    ),
    table(
      'assistant-tools',
      'What the assistant can do',
      ['You can ask it to', 'Tools'],
      [
        [['Read your scenes, settings, and status'], codeList(['get_storyboard', 'get_settings', 'get_status'])],
        [['Replace the transcript, load the sample, or clear it'], codeList(['set_transcript', 'load_sample', 'clear_transcript'])],
        [['Change a scene\'s style or text, or reset it'], codeList(['set_scene_template', 'set_scene_text', 'reset_scene'])],
        [['Choose the video shape'], codeList(['set_aspect_ratio'])],
        [['Move through the preview'], codeList(['select_scene', 'play', 'pause'])],
        [['Start or end a presentation'], codeList(['start_presentation', 'stop_presentation'])],
        [['Download subtitles or the storyboard'], codeList(['export_subtitles', 'export_storyboard_json'])],
        [['Start or cancel a video export'], codeList(['start_video_export', 'cancel_video_export'])],
      ],
    ),
    bullets(
      ['The results are the same as doing it yourself, and changes are saved the same way.'],
      [
        'Before the assistant replaces or clears a different transcript you already have, SceneBeat asks you: ',
        ui('A browser agent wants to replace your current transcript and scene edits.'),
        ' Press ',
        ui('Keep current'),
        ' to refuse, or ',
        ui('Replace'),
        ' to let it go ahead.',
      ],
      ['The assistant can\'t change anything while a video renders, while a presentation is open (it can still end it), or while the replace question is open. It can always read the status and cancel a video export.'],
      ['While a scene text editor is open, the assistant can\'t change the transcript, the scenes, the shape, or the selected scene, and it can\'t start playback or a presentation.'],
      ['During a presentation you move between scenes yourself.'],
      ['Your browser may also ask you before the assistant replaces text or downloads a file.'],
    ),
    note('limit', [
      'Where your browser doesn\'t support WebMCP, SceneBeat works exactly the same, and there is nothing to turn on or off.',
    ]),
    note('privacy', [
      'SceneBeat itself sends nothing to a server. Text that you or the assistant pass to the assistant is handled by the assistant\'s provider, under that provider\'s terms. Scene text the assistant reads is your own content.',
    ]),
  ],
};

const keyboardShortcuts: GuideSection = {
  id: 'keyboard-shortcuts',
  title: 'Keyboard shortcuts',
  blocks: [
    table(
      'keyboard-shortcuts',
      'Every keyboard action in SceneBeat',
      ['Where', 'Action', 'Keys'],
      [
        [['Presenting'], ['Next scene'], keyList(NEXT_KEYS)],
        [['Presenting'], ['Previous scene'], keyList(PREVIOUS_KEYS)],
        [['Presenting'], ['First scene'], [key('Home')]],
        [['Presenting'], ['Last scene'], [key('End')]],
        [['Presenting'], ['Leave the presentation'], [key('Escape')]],
        [['Presenting'], ['Show the controls'], [key('Tab')]],
        [['Scene text editor'], ['Save'], [key('Enter')]],
        [['Scene text editor'], ['Cancel'], [key('Escape')]],
        [['Template chip'], ['Open the picker'], [key(' '), ', ', key('Enter'), ', ', key('Alt', 'ArrowDown')]],
        [['Template chip'], ['Choose a style'], ['Arrow keys, then ', key('Enter')]],
        [['Template chip'], ['Close without a change'], [key('Escape')]],
        [['Tab bar on small screens'], ['Previous or next tab'], [key('ArrowLeft'), ', ', key('ArrowRight')]],
        [['Tab bar on small screens'], ['First or last tab'], [key('Home'), ', ', key('End')]],
        [['Side panel switch'], ['Other option'], [key('ArrowLeft'), ', ', key('ArrowRight')]],
        [['Side panel switch'], ['First or last option'], [key('Home'), ', ', key('End')]],
        [['Dialogs'], ['Close this guide'], [key('Escape')]],
        [['Dialogs'], ['Keep the current transcript in the replace question'], [key('Escape')]],
      ],
      true,
    ),
    p(
      'In this guide, the arrow keys, ',
      key('PageUp'),
      ', ',
      key('PageDown'),
      ', ',
      key(' '),
      ', ',
      key('Home'),
      ', and ',
      key('End'),
      ' scroll the article.',
    ),
  ],
};

const faq: GuideSection = {
  id: 'faq',
  title: 'FAQ and troubleshooting',
  blocks: [
    h('Why is the Video option disabled?'),
    p(
      'Your browser can\'t record video. Subtitles and the storyboard still work. Recent versions of Chrome, Edge, Firefox, and Safari can record video.',
    ),
    h('My WebM video shows no length'),
    p(
      'WebM files from Chrome have no duration in their header, so some players show an unknown length or can\'t seek until the file has loaded. Most editors open them fine.',
    ),
    p('Before you post to Instagram or TikTok, convert the file to MP4, for example with HandBrake or your editor\'s export.'),
    h('Why didn\'t the presentation go full screen on my iPhone?'),
    p(
      'Safari on iPhone has no full screen for web pages, so the presentation covers the window instead. ',
      key('Escape'),
      ' and ',
      ui('Exit presentation'),
      ' still close it.',
    ),
    h('Why did my video export stop?'),
    p(
      'The tab was hidden: you switched to another tab, minimized the window, or the screen locked. Browsers pause drawing in hidden tabs. Start the export again and keep the tab in front.',
    ),
    h('Why wasn\'t my transcript saved?'),
    p(
      'The transcript may be over about one million characters, the browser may block storage (some private modes do), or you opened SceneBeat in another browser or on another device. Work is saved only in this browser, on this device.',
    ),
    h('A scene got the wrong style'),
    p('The first matching rule wins (see Scene styles). Pick another style with the scene\'s chip in the Scenes list.'),
    h('How do I start over?'),
    p(
      'Press ',
      ui('Clear'),
      '. It removes the transcript, the edits, and the saved copy. ',
      ui('Load sample'),
      ' also replaces the transcript.',
    ),
    h('The guide\'s pictures are missing'),
    p(
      'If a picture can\'t load, for example when you are offline before the app finished its first visit, the guide shows the picture\'s description instead.',
    ),
  ],
};

/** The twelve Guide_Sections of criterion 7.1, in order. */
export const GUIDE_SECTIONS: readonly GuideSection[] = [
  gettingStarted,
  sceneStyles,
  editingScenes,
  videoShapes,
  previewPlayback,
  presenting,
  exporting,
  installOffline,
  savedWorkPrivacy,
  aiAssistant,
  keyboardShortcuts,
  faq,
];
