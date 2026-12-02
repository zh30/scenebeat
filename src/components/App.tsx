import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useLayoutEffect,
  type CSSProperties,
  type ErrorInfo,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import type { AspectRatioId } from '../core/aspectRatio';
import { buildStoryboard } from '../core/buildStoryboard';
import { initialWork, SAVED_WORK_KEY, type SavedWork } from '../core/savedWork';
import { defaultPwaDeps, type PwaDeps } from '../pwa/deps';
import { createWorkStore, type StorageLike, type StoreNotice, type WorkStore } from '../pwa/storage';
import { useLaunchIntent, type LaunchIntentResult } from '../pwa/useLaunchIntent';
import { usePwa } from '../pwa/usePwa';
import { oncePerLaunchUnavailable, useSavedWork } from '../pwa/useSavedWork';
import { selectLayout, type LayoutMode } from '../core/layoutMode';
import {
  downloadTabBadge,
  focusReturnPanel,
  initialPanelState,
  isSidePanel,
  panelReducer,
  panelView,
  PANELS,
  type PanelId,
} from '../core/panelState';
import { defaultLayoutDeps, type LayoutDeps } from '../layout/deps';
import { defaultStageDeps, type StageDeps } from '../video/stageDeps';
import { defaultPresenterDeps, type PresenterDeps } from '../presenter/deps';
import { usePresenter } from '../presenter/usePresenter';
import { useRootScrollLock } from '../layout/useRootScrollLock';
import { useViewport } from '../layout/useViewport';
import { useElementSize } from '../layout/useElementSize';
import { revealScrollTop } from '../core/reveal';
import { AppBar, APP_BAR_TITLE } from './AppBar';
import { AppPanel } from './AppPanel';
import { AGENT_REPLACE_MESSAGE, ConfirmReplaceDialog } from './ConfirmReplaceDialog';
import type { ExportHandle } from './exportActions';
import { defaultWebMcpDeps, type WebMcpDeps } from '../webmcp/deps';
import type { AgentRequest } from '../webmcp/agentRequest';
import { createToolHost, type LiveApp, type ToolHost } from '../webmcp/toolHost';
import { useWebMcp } from '../webmcp/useWebMcp';
import { createWaiters } from '../webmcp/waiters';
import { helpGateStep, helpGateView, INITIAL_HELP_GATE } from '../core/helpGate';
import { HelpButton } from './HelpButton';
import { HelpDialog } from './HelpDialog';
import { InstallButton } from './InstallButton';
import { NoticeArea } from './NoticeArea';
import { UpdateToast } from './UpdateToast';
import { buildEditedStoryboard } from '../core/editedStoryboard';
import { EMPTY_TEXT_MESSAGE, hasOverride, occurrenceRanks, reconcileOverrides } from '../core/overrides';
import { editTemplate, editText, resetEdit, type SceneEditContext } from '../core/sceneEdit';
import { INITIAL_RENDER_STATUS, renderStatusReducer } from '../core/renderStatus';
import type { SceneOverrides, SceneTemplate } from '../core/types';
import { SAMPLE_TRANSCRIPT } from '../data/sampleTranscript';
import { usePlayback } from '../playback/usePlayback';
import { createBrowserMeasure } from '../video/measure';
import { browserVideoEnv, detectVideoSupport } from '../video/support';
import { AspectRatioPicker } from './AspectRatioPicker';
import { ExportPanel, type ExportFormat, type SubtitleFormat } from './ExportPanel';
import { Player } from './Player';
import { PresentationSurface } from './PresentationSurface';
import { SceneTotal } from './SceneTotal';
import { SideSwitch } from './SideSwitch';
import { StoryboardList, type SceneEditorBindings } from './StoryboardList';
import { TabBar } from './TabBar';
import { TranscriptInput } from './TranscriptInput';
import '../styles/app.css';

/** Delay between the last edit and storyboard regeneration (Req 1.5). */
export const REGENERATE_DEBOUNCE_MS = 300;

/**
 * Returns `value` once it has stopped changing for `delayMs`, and a `flush`
 * that clears the pending timeout and applies the latest `value` at once
 * (presenter-mode 4.1).
 */
function useDebouncedValue<T>(value: T, delayMs: number): [T, () => void] {
  const [debounced, setDebounced] = useState(value);
  const latestRef = useRef(value);
  latestRef.current = value;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const id = setTimeout(() => {
      timeoutRef.current = null;
      setDebounced(value);
    }, delayMs);
    timeoutRef.current = id;
    return () => {
      clearTimeout(id);
      if (timeoutRef.current === id) timeoutRef.current = null;
    };
  }, [value, delayMs]);
  const flush = useCallback((): void => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setDebounced(latestRef.current);
  }, []);
  return [debounced, flush];
}

const EMPTY_OVERRIDES: SceneOverrides = {};

/** The open Replace_Confirmation; `agent` is null for a Launch_Intent. */
interface PendingConfirmation {
  result: LaunchIntentResult;
  agent: AgentRequest | null;
}

/** Step heading (`tabIndex={-1}`) of each Panel, the focus target after the Replace_Confirmation. */
const STEP_HEADING_IDS: Record<PanelId, string> = {
  transcript: 'sb-step-1',
  preview: 'sb-step-2',
  download: 'sb-step-3',
  scenes: 'sb-scenes',
};

/** Scrolls the nearest Scroll_Region of `el` so `el` is visible (Req 10.1, 10.3, 10.4). */
function revealInScrollRegion(el: HTMLElement): void {
  const region = el.closest<HTMLElement>('[data-scroll-region]');
  if (region === null) return;
  const r = region.getBoundingClientRect();
  const t = el.getBoundingClientRect();
  region.scrollTop = revealScrollTop(
    { top: r.top, height: r.height, scrollTop: region.scrollTop, scrollHeight: region.scrollHeight },
    { top: t.top, height: t.height },
  );
}

/** The Panel (closest `[data-panel]`) that contains `el`, or null. */
function panelOf(el: EventTarget | null): PanelId | null {
  if (!(el instanceof Element)) return null;
  const id = el.closest('[data-panel]')?.getAttribute('data-panel');
  return (PANELS as readonly string[]).includes(id ?? '') ? (id as PanelId) : null;
}

/** Text fields that can raise the On_Screen_Keyboard (design: App wiring, step 3). */
function isTextField(el: EventTarget | null): boolean {
  return el instanceof Element && el.matches('textarea, input[type=text]');
}

export const SAVED_NOTE = 'Saved on this device only';
const INTRO_TAGLINE =
  'Paste text, watch it play as motion scenes, download the result. No sign-up, nothing leaves your browser.';
export const TOO_LARGE_NOTICE = 'This transcript is too large to save on this device';
export const UNAVAILABLE_NOTICE = "Your work can't be saved in this browser";

interface StoreNotices {
  tooLarge: boolean;
  unavailable: boolean;
}

/**
 * Creates the Work_Store for one `PwaDeps` object. A successful write of the
 * Saved_Work_Key clears the "too large" notice (design: "too-large stays until
 * the next successful write clears it"); notices raised before `App` mounts
 * (from `load()` during the first render) are queued and applied on mount.
 */
function createAppWorkStore(deps: PwaDeps, onNotices: (f: (n: StoreNotices) => StoreNotices) => void): WorkStore {
  const inner = deps.storage;
  const storage: StorageLike | null =
    inner === null
      ? null
      : {
          getItem: (k) => inner.getItem(k),
          removeItem: (k) => inner.removeItem(k),
          setItem: (k, v) => {
            inner.setItem(k, v);
            if (k === SAVED_WORK_KEY) onNotices((n) => (n.tooLarge ? { ...n, tooLarge: false } : n));
          },
        };
  const show = (notice: StoreNotice): void =>
    onNotices((n) => (notice === 'too-large' ? { ...n, tooLarge: true } : { ...n, unavailable: true }));
  return createWorkStore({ storage, timers: deps.timers, onNotice: oncePerLaunchUnavailable(show) });
}

function SceneBeat({
  pwa: pwaProp,
  layout: layoutProp,
  stage: stageProp,
  presenter: presenterProp,
  webmcp: webmcpProp,
}: {
  pwa?: PwaDeps;
  layout?: LayoutDeps;
  stage?: StageDeps;
  presenter?: PresenterDeps;
  webmcp?: WebMcpDeps;
}) {
  // One deps object per mount: startServiceWorker registers once per deps object.
  const [defaultDeps] = useState<PwaDeps | null>(() => (pwaProp === undefined ? defaultPwaDeps() : null));
  const pwa = pwaProp ?? (defaultDeps as PwaDeps);
  const [defaultLayout] = useState<LayoutDeps | null>(() => (layoutProp === undefined ? defaultLayoutDeps() : null));
  const layout = layoutProp ?? (defaultLayout as LayoutDeps);
  const [defaultStage] = useState<StageDeps | null>(() => (stageProp === undefined ? defaultStageDeps() : null));
  const stage = stageProp ?? (defaultStage as StageDeps);
  const [defaultPresenter] = useState<PresenterDeps | null>(() =>
    presenterProp === undefined ? defaultPresenterDeps() : null,
  );
  const presenterDeps = presenterProp ?? (defaultPresenter as PresenterDeps);
  // One WebMcpDeps per mount: useWebMcp registers the Agent_Tools once per deps object.
  const [webmcpDeps] = useState(() => webmcpProp ?? defaultWebMcpDeps());

  // Storage notices. Updates requested before mount are queued, then applied.
  const [storeNotices, setStoreNotices] = useState<StoreNotices>({ tooLarge: false, unavailable: false });
  const mountedRef = useRef(false);
  const queuedNoticesRef = useRef<Array<(n: StoreNotices) => StoreNotices>>([]);
  const updateNotices = useCallback((f: (n: StoreNotices) => StoreNotices) => {
    if (mountedRef.current) setStoreNotices(f);
    else queuedNoticesRef.current.push(f);
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    const queued = queuedNoticesRef.current;
    queuedNoticesRef.current = [];
    for (const f of queued) setStoreNotices(f);
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [store] = useState(() => createAppWorkStore(pwa, updateNotices));
  const [videoSupport] = useState(() => detectVideoSupport(browserVideoEnv(window)));
  // Start-up state: restored Saved_Work, else the sample transcript and defaults (Req 13.3 to 13.6).
  const [start] = useState(() => initialWork(store.load(), videoSupport.supported, SAMPLE_TRANSCRIPT));

  // Panel_State: Layout_Mode, Active_Panel, and the Download tab marker (in memory only).
  const [panelState, dispatchPanel] = useReducer(panelReducer, null, () =>
    initialPanelState(selectLayout(layout.viewport.layoutSize()), start.work.transcript),
  );
  const { mode, active, side } = panelState;

  const [text, setText] = useState(start.work.transcript);
  const [debouncedText, flushRegeneration] = useDebouncedValue(text, REGENERATE_DEBOUNCE_MS);
  const auto = useMemo(() => buildStoryboard(debouncedText), [debouncedText]);
  const ranks = useMemo(() => occurrenceRanks(auto.scenes.map((s) => s.text)), [auto]);

  // Scene_Overrides, reconciled during render whenever the Automatic_Scenes change (Req 6.3, 6.4).
  // Restored overrides go through the same reconcile on the first render (Req 13.4).
  const [overridesState, setOverrides] = useState<SceneOverrides>(() =>
    Object.keys(start.work.overrides).length === 0 ? EMPTY_OVERRIDES : start.work.overrides,
  );
  const [overridesAuto, setOverridesAuto] = useState<typeof auto | null>(() =>
    Object.keys(start.work.overrides).length === 0 ? auto : null,
  );
  let overrides = overridesState;
  if (overridesAuto !== auto) {
    overrides = reconcileOverrides(auto.scenes, overridesState);
    setOverridesAuto(auto);
    setOverrides(overrides);
  }

  const storyboard = useMemo(() => buildEditedStoryboard(auto, overrides), [auto, overrides]);
  const durations = useMemo(() => storyboard.scenes.map((s) => s.durationMs), [storyboard]);
  const resetKey = useMemo(
    () => JSON.stringify(auto.scenes.map((s) => [s.text, s.durationMs])),
    [auto],
  );
  const { state, play, pause, next, prev, select: selectScene, retime, dispatch: dispatchPlayback } = usePlayback(
    durations,
    resetKey,
  );
  // Selecting a scene keeps the Active_Panel (Req 5.10).
  const select = (index: number): void => {
    selectScene(index);
    dispatchPanel({ type: 'scene-selected' });
  };

  const [ratio, setRatio] = useState<AspectRatioId>(start.work.aspectRatio);
  const measure = useMemo(() => createBrowserMeasure(document), []);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(start.work.exportFormat);
  const [subtitleFormat, setSubtitleFormat] = useState<SubtitleFormat>(start.work.subtitleFormat);
  const [renderStatus, dispatchRender] = useReducer(renderStatusReducer, INITIAL_RENDER_STATUS);
  const locked = renderStatus.phase === 'rendering';
  const [editing, setEditing] = useState(false);

  // Saved_Work: debounced writes, flushed when the page is hidden (Req 13.1, 13.2).
  const work: SavedWork = { transcript: text, overrides, aspectRatio: ratio, exportFormat, subtitleFormat };
  useSavedWork(store, work, { onHidden: pwa.onHidden });

  const handleClear = (): void => {
    store.clear(); // Req 13.9: the next write stores the cleared state.
    setText('');
    setOverrides(EMPTY_OVERRIDES);
  };
  const handleLoadSample = (): void => setText(SAMPLE_TRANSCRIPT);

  // Launch intents (shortcuts, share target, launch queue) (Req 14 to 16).
  const frameRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  // True from a `new-transcript` launch until its focus effect has run (Req 9.5).
  const inputFocusPendingRef = useRef(false);
  useEffect(() => {
    if (focusRequest === 0) return;
    inputFocusPendingRef.current = false;
    frameRef.current?.querySelector<HTMLTextAreaElement>('[data-panel="transcript"] textarea')?.focus();
  }, [focusRequest]);

  // Launch_Intents switch the Active_Panel before focus moves (Req 5.8, 5.9).
  const applyLaunch = (r: LaunchIntentResult): void => {
    if (r.focusInput) {
      dispatchPanel({ type: 'launch-applied', intent: 'new-transcript' });
      handleClear();
      inputFocusPendingRef.current = true;
      setFocusRequest((n) => n + 1);
    } else if (r.transcript === SAMPLE_TRANSCRIPT) {
      dispatchPanel({ type: 'launch-applied', intent: 'load-sample' });
      handleLoadSample();
    } else {
      dispatchPanel({ type: 'launch-applied', intent: 'share' });
      setText(r.transcript);
    }
  };
  // The open Replace_Confirmation: a Launch_Intent (`agent: null`) or an agent's set_transcript call.
  const [pending, setPendingState] = useState<PendingConfirmation | null>(null);
  // The latest pending value, readable from callbacks between commits.
  const pendingRef = useRef<PendingConfirmation | null>(null);
  const setPending = (next: PendingConfirmation | null): void => {
    pendingRef.current = next;
    setPendingState(next);
  };
  // Opens a confirmation. An open agent request that is replaced (a Launch_Intent arrives) settles
  // `superseded` (Req 7.6).
  const openConfirmation = (next: PendingConfirmation): void => {
    const previous = pendingRef.current?.agent ?? null;
    setPending(next);
    if (previous !== null && previous !== next.agent) previous.settle('superseded');
  };
  // Agent Replace: the same transcript change as the host's applyTranscript, with no panel event
  // and no focus move (Req 7.11); the Storyboard is rebuilt before the request settles.
  const applyAgentTranscript = (r: LaunchIntentResult): void => {
    if (r.focusInput) handleClear();
    else if (r.transcript === SAMPLE_TRANSCRIPT) handleLoadSample();
    else setText(r.transcript);
  };
  const handleReplace = (): void => {
    const p = pendingRef.current;
    if (p === null) {
      setPending(null);
      return;
    }
    if (p.agent === null) {
      setPending(null);
      applyLaunch(p.result);
      return;
    }
    flushSync(() => {
      setPending(null);
      applyAgentTranscript(p.result);
    });
    flushSync(() => flushRegeneration());
    p.agent.settle('replace');
  };
  const handleKeep = (): void => {
    const p = pendingRef.current;
    setPending(null);
    p?.agent?.settle('keep');
  };

  // Replace_Confirmation closed: when focus is lost or sits in a hidden Panel, move it to the
  // step heading of focusReturnPanel (the Side_View in `medium`, else the Active_Panel), unless
  // the Transcript_Input is about to be focused (Req 9.5; compact-layout 10.5).
  const returnPanel = focusReturnPanel(panelState);
  const prevPendingRef = useRef(pending);
  useLayoutEffect(() => {
    const wasOpen = prevPendingRef.current !== null;
    prevPendingRef.current = pending;
    if (!wasOpen || pending !== null || inputFocusPendingRef.current) return;
    const focused = document.activeElement;
    const lost = focused === null || focused === document.body || focused.closest('[data-panel][inert]') !== null;
    if (!lost) return;
    document.getElementById(STEP_HEADING_IDS[returnPanel])?.focus();
  }, [pending, returnPanel]);
  // Presenter_Mode (presenter-mode design: App). Nothing of it is written to storage (10.6).
  const total = storyboard.scenes.length;
  const latestRef = useRef({ index: state.index, total });
  useLayoutEffect(() => {
    latestRef.current = { index: state.index, total };
  });
  const presenter = usePresenter(presenterDeps, {
    index: state.index,
    playing: state.playing,
    total,
    storyboardKey: storyboard,
    pause,
    play,
    select: selectScene,
    tick: (elapsedMs) => dispatchPlayback({ type: 'tick', elapsedMs }),
  });
  const presenting = presenter.state.phase === 'open';
  const presentButtonRef = useRef<HTMLButtonElement>(null);
  // Flush the Regeneration_Delay and pause first, so the presentation opens on the
  // current Storyboard; `open` requests fullscreen within the click (1.4, 1.5, 4.1, 4.2).
  const handlePresent = (): void => {
    flushSync(() => {
      flushRegeneration();
      pause();
    });
    presenter.open(latestRef.current.index, latestRef.current.total);
  };
  // Help_Gate (help-guide design: App). One modal surface at a time: every open Replace_Confirmation
  // (Launch_Intent or Agent_Confirmation) and every Presenter_Mode start (Present_Button or WebMCP
  // `start_presentation`) closes the Help_Dialog in the same render (3.1, 3.5).
  const [helpState, dispatchHelp] = useReducer(helpGateStep, INITIAL_HELP_GATE);
  const confirmOpen = pending !== null;
  const gate = helpGateStep(helpState, { type: 'sync', confirm: confirmOpen, presenting });
  useLayoutEffect(() => {
    if (gate !== helpState) dispatchHelp({ type: 'sync', confirm: confirmOpen, presenting });
  });
  const helpView = helpGateView(gate);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const helpScrollRef = useRef(0);
  // The App_Frame and the Notice_Area are inert behind the Presentation_Surface (presenter 2.8)
  // and behind the Help_Dialog (help 2.1).
  const modalOpen = presenting || helpView.dialogOpen;
  useLayoutEffect(() => {
    frameRef.current?.toggleAttribute('inert', modalOpen);
    noticeRef.current?.toggleAttribute('inert', modalOpen);
  }, [modalOpen]);
  // Focus returns to the Present_Button after each close (8.4).
  const { closeCount } = presenter;
  useLayoutEffect(() => {
    if (closeCount === 0) return;
    presentButtonRef.current?.focus();
  }, [closeCount]);
  // Focus returns to the Help_Button after each user close of the Help_Dialog (help 2.7). A close
  // caused by a confirmation or a presentation does not count, so focus stays with that surface (3.6).
  const { userCloses } = gate;
  const prevUserClosesRef = useRef(userCloses);
  useLayoutEffect(() => {
    const grew = userCloses > prevUserClosesRef.current;
    prevUserClosesRef.current = userCloses;
    if (grew) helpButtonRef.current?.focus();
  }, [userCloses]);

  useLaunchIntent(pwa.launch, {
    ready: true,
    renderInProgress: locked || presenting,
    currentTranscript: text,
    sampleTranscript: SAMPLE_TRANSCRIPT,
    onApply: applyLaunch,
    onConfirm: (result) => openConfirmation({ result, agent: null }),
  });

  // Install, update, and offline-ready (Req 6 to 9).
  const pwaUi = usePwa(pwa, { renderInProgress: locked, editing, presenting, flushWork: store.flush });

  // Every edit pauses playback and keeps the position (Req 7.2, 7.3).
  const stopForEdit = () => {
    pause();
    retime();
  };

  const editContext: SceneEditContext = {
    autos: auto.scenes,
    ranks,
    shown: storyboard.scenes,
    overrides,
  };
  const editor: SceneEditorBindings = {
    disabled: locked,
    isEdited: (i) => {
      const a = auto.scenes[i];
      return a !== undefined && hasOverride(overrides, a, ranks[i]);
    },
    onTemplateChange: (i, template: SceneTemplate) => {
      if (locked) return;
      const edit = editTemplate(editContext, i, template);
      // Choosing the shown template is a no-op (Req 3.6).
      if (edit.kind !== 'ok' || !edit.changed) return;
      setOverrides(edit.overrides);
      stopForEdit();
    },
    onSaveText: (i, raw) => {
      if (locked) return null;
      const edit = editText(editContext, i, raw);
      if (edit.kind === 'empty_text') return EMPTY_TEXT_MESSAGE;
      if (edit.kind !== 'ok') return null;
      setOverrides(edit.overrides);
      stopForEdit();
      return null;
    },
    onReset: (i) => {
      if (locked) return;
      const edit = resetEdit(editContext, i);
      if (edit.kind !== 'ok') return;
      setOverrides(edit.overrides);
      stopForEdit();
    },
    onEditStart: () => stopForEdit(),
  };

  // WebMCP (scenebeat-webmcp design: App). The host reads the app through `liveRef`, written after
  // every commit; waiting tools re-check their conditions on `waiters.notify()`.
  const exportHandleRef = useRef<ExportHandle | null>(null);
  const liveRef = useRef<LiveApp | null>(null);
  const [waiters] = useState(createWaiters);
  const [host] = useState(() => createToolHost(liveRef, waiters));
  const hostRef = useRef<ToolHost | null>(host);
  useLayoutEffect(() => {
    liveRef.current = {
      transcript: text,
      auto,
      ranks,
      overrides,
      storyboard,
      playback: state,
      ratio,
      exportFormat,
      subtitleFormat,
      videoSupport,
      renderStatus,
      presenterState: presenter.state,
      confirmationOpen: pending !== null,
      editing,
      setText,
      clear: handleClear,
      loadSample: handleLoadSample,
      openAgentConfirmation: (req, result) => openConfirmation({ result, agent: req }),
      closeAgentConfirmation: (req) => {
        if (pendingRef.current?.agent === req) setPending(null);
      },
      setOverrides,
      stopForEdit,
      setRatio,
      select,
      play,
      pause,
      present: handlePresent,
      presenterSend: presenter.send,
      flushRegeneration,
      exportHandle: exportHandleRef.current,
    };
    waiters.notify();
  });
  useEffect(() => {
    hostRef.current = host;
    return () => {
      hostRef.current = null;
      waiters.abortAll();
      const agent = pendingRef.current?.agent ?? null;
      if (agent !== null) agent.settle('aborted');
    };
  }, [host, waiters]);
  useWebMcp(webmcpDeps, hostRef);

  // Layout wiring (design: App wiring, steps 3 to 5 and 8).
  const [textFieldFocused, setTextFieldFocused] = useState(false);
  // True between this component's first and last layout effects of a commit. `useViewport` may report
  // a mode change from its own layout effect; flushSync is not allowed there (React is mid-commit), and
  // a plain dispatch is applied synchronously before paint anyway.
  const inCommitRef = useRef(false);
  useLayoutEffect(() => {
    inCommitRef.current = true;
  });
  // True when the Side_Switch had focus as the Layout_Mode left `medium`; the switch unmounts, so
  // focus moves to the focusReturnPanel heading after that commit (design: "Switch focus on a mode change").
  const switchFocusLostRef = useRef(false);
  const onModeChange = (next: LayoutMode): void => {
    const focused = document.activeElement;
    if (next !== 'medium' && focused instanceof Element && focused.closest('.sb-side-switch') !== null) {
      switchFocusLostRef.current = true;
    }
    const event = { type: 'layout-changed', mode: next, focusedPanel: panelOf(focused) } as const;
    if (inCommitRef.current) dispatchPanel(event);
    else flushSync(() => dispatchPanel(event)); // Req 2.10: apply the new mode before the next paint.
  };
  useLayoutEffect(() => {
    if (!switchFocusLostRef.current || mode === 'medium') return;
    switchFocusLostRef.current = false;
    document.getElementById(STEP_HEADING_IDS[returnPanel])?.focus();
  }, [mode, returnPanel]);
  const { keyboardOpen } = useViewport(layout.viewport, frameRef, { mode, onModeChange, textFieldFocused });
  useRootScrollLock(layout.viewport, layout.frames);
  useLayoutEffect(() => {
    inCommitRef.current = false;
  });

  const handleFrameFocus = (e: FocusEvent<HTMLDivElement>): void => {
    if (isTextField(e.target)) setTextFieldFocused(true);
    const panel = panelOf(e.target);
    if (panel !== null && (panel !== active || (isSidePanel(panel) && panel !== side))) {
      dispatchPanel({ type: 'focus-entered', panel });
    }
  };
  const handleFrameBlur = (e: FocusEvent<HTMLDivElement>): void => {
    if (isTextField(e.target)) setTextFieldFocused(false);
  };

  const prevRenderPhaseRef = useRef(renderStatus.phase);
  useEffect(() => {
    if (prevRenderPhaseRef.current === 'rendering' && renderStatus.phase === 'idle') {
      dispatchPanel({ type: 'render-ended' });
    }
    prevRenderPhaseRef.current = renderStatus.phase;
  }, [renderStatus.phase]);
  const badge = downloadTabBadge(panelState, renderStatus.phase === 'rendering' ? renderStatus.progress.percent : null);

  const noticeSize = useElementSize(noticeRef);
  const frameStyle = { '--sb-notice-h': `${noticeSize.height}px` } as CSSProperties;

  return (
    <>
      <div
        className="sb-app"
        ref={frameRef}
        data-layout={mode}
        data-keyboard={keyboardOpen ? 'open' : 'closed'}
        style={frameStyle}
        onFocus={handleFrameFocus}
        onBlur={handleFrameBlur}
      >
        <AppBar>
          {pwaUi.installState === 'install-available' && (
            <InstallButton state={pwaUi.installState} onInstall={pwaUi.install} onDismiss={pwaUi.dismissInstall} />
          )}
          {helpView.buttonShown && (
            <HelpButton ref={helpButtonRef} onOpen={() => dispatchHelp({ type: 'open-help' })} />
          )}
        </AppBar>
        {pwaUi.installState === 'ios-instructions' && (
          <div className="sb-ios-row">
            <InstallButton state={pwaUi.installState} onInstall={pwaUi.install} onDismiss={pwaUi.dismissInstall} />
          </div>
        )}

        <div className="sb-panels">
          {mode === 'medium' && (
            <SideSwitch side={side} onChoose={(panel) => dispatchPanel({ type: 'side-chosen', panel })} />
          )}
          <AppPanel
            panel="transcript"
            view={panelView(panelState, 'transcript')}
            headingId="sb-step-1"
            scroll="panel"
          >
            <div className="sb-intro">
              <p className="sb-intro__title" aria-hidden="true">
                {APP_BAR_TITLE}
              </p>
              <p className="sb-intro__tagline">{INTRO_TAGLINE}</p>
            </div>
            <StepTitle id="sb-step-1" step={1} title="Paste your transcript" />
            <TranscriptInput
              value={text}
              onChange={setText}
              onLoadSample={handleLoadSample}
              onClear={handleClear}
              disabled={locked}
              savedNote={SAVED_NOTE}
            />
            <p className="sb-footer">Made with Kiro for Kiroween 2026 · MIT licensed</p>
          </AppPanel>

          <div className="sb-column">
            <AppPanel
              panel="preview"
              view={panelView(panelState, 'preview')}
              headingId="sb-step-2"
              scroll="panel"
            >
              <div className="sb-preview-head">
                <StepTitle
                  id="sb-step-2"
                  step={2}
                  title="Watch the preview"
                  aside={total > 0 ? `${total} ${total === 1 ? 'scene' : 'scenes'}` : undefined}
                />
                <AspectRatioPicker
                  value={ratio}
                  onChange={setRatio}
                  disabled={locked}
                  variant={mode === 'wide' ? 'cards' : 'buttons'}
                />
              </div>
              <Player
                storyboard={storyboard}
                index={state.index}
                playing={state.playing}
                remainingMs={state.remainingMs}
                stage={stage}
                onPlay={play}
                onPause={pause}
                onPrev={prev}
                onNext={next}
                ratio={ratio}
                measure={measure}
                disabled={locked}
                onPresent={handlePresent}
                presentButtonRef={presentButtonRef}
                suspended={presenting}
              />
            </AppPanel>

            <AppPanel
              panel="download"
              view={panelView(panelState, 'download')}
              headingId="sb-step-3"
              scroll="panel"
            >
              <ExportPanel
                heading={<StepTitle id="sb-step-3" step={3} title="Download" />}
                storyboard={storyboard}
                ratio={ratio}
                videoSupport={videoSupport}
                format={exportFormat}
                onFormatChange={setExportFormat}
                subtitleFormat={subtitleFormat}
                onSubtitleFormatChange={setSubtitleFormat}
                renderStatus={renderStatus}
                dispatchRender={dispatchRender}
                onRenderStart={pause}
                measure={measure}
                handleRef={exportHandleRef}
              />
            </AppPanel>
          </div>

          <AppPanel
            panel="scenes"
            view={panelView(panelState, 'scenes')}
            headingId="sb-scenes"
            scroll="inner"
          >
            <div className="sb-step sb-step--scenes">
              <h2 className="sb-step__title" id="sb-scenes" tabIndex={-1}>
                All scenes
              </h2>
              <SceneTotal count={total} />
              <span className="sb-step__aside">Click to preview</span>
            </div>
            <StoryboardList
              storyboard={storyboard}
              currentIndex={state.index}
              onSelect={select}
              editor={editor}
              showTotal={false}
              onEditingChange={setEditing}
              onEditorReveal={revealInScrollRegion}
            />
          </AppPanel>
        </div>

        {mode === 'compact' && (
          <TabBar
            active={active}
            onActivate={(panel) => dispatchPanel({ type: 'tab-activated', panel })}
            badge={badge}
          />
        )}
      </div>

      <NoticeArea ref={noticeRef}>
        <UpdateToast view={pwaUi.update} onReload={pwaUi.reload} onLater={pwaUi.later} />
        {pwaUi.offlineReady && (
          <div className="sb-notice sb-notice--info sb-notice--offline">
            <span className="sb-notice__title">Ready to work offline</span>
            <button type="button" className="sb-button sb-button--ghost" onClick={pwaUi.dismissOfflineReady}>
              Dismiss
            </button>
          </div>
        )}
        {storeNotices.tooLarge && <p className="sb-notice sb-notice--warning">{TOO_LARGE_NOTICE}</p>}
        {storeNotices.unavailable && <p className="sb-notice sb-notice--warning">{UNAVAILABLE_NOTICE}</p>}
      </NoticeArea>

      <ConfirmReplaceDialog
        open={pending !== null}
        message={pending?.agent ? AGENT_REPLACE_MESSAGE : undefined}
        onReplace={handleReplace}
        onKeep={handleKeep}
      />

      <HelpDialog
        open={helpView.dialogOpen}
        layout={mode}
        onClose={() => dispatchHelp({ type: 'close-help' })}
        scrollMemory={helpScrollRef}
      />

      {presenter.state.phase === 'open' && (
        <PresentationSurface
          storyboard={storyboard}
          index={state.index}
          playing={state.playing}
          remainingMs={state.remainingMs}
          ratio={ratio}
          measure={measure}
          stage={stage}
          presenter={presenterDeps}
          state={presenter.state}
          surfaceRef={presenter.surfaceRef}
          stageHandleRef={presenter.stageHandleRef}
          onCommand={(c) => presenter.send({ type: 'command', command: c })}
          onAutoAdvance={(on) => presenter.send({ type: 'set-mode', mode: on ? 'auto' : 'manual' })}
        />
      )}
    </>
  );
}

function StepTitle({ id, step, title, aside }: { id: string; step: number; title: string; aside?: string }) {
  return (
    <div className="sb-step">
      <span className="sb-step__number" aria-hidden="true">
        {step}
      </span>
      <h2 className="sb-step__title" id={id} tabIndex={-1}>
        <span className="sb-visually-hidden">Step {step}: </span>
        {title}
      </h2>
      {aside && <span className="sb-step__aside">{aside}</span>}
    </div>
  );
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Top-level boundary: shows a short message and a "Reload" button on render errors. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('SceneBeat crashed', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="sb-error-boundary" role="alert">
          <h1>Something went wrong.</h1>
          <p>SceneBeat hit an unexpected error.</p>
          <button type="button" className="sb-button sb-button--primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface AppProps {
  /** Browser integration (service worker, install, storage, launch). Defaults to `defaultPwaDeps()`. */
  pwa?: PwaDeps;
  /** Viewport, root scroll, and animation frames for the layout. Defaults to `defaultLayoutDeps()`. */
  layout?: LayoutDeps;
  /** 2D canvas, frame clock, and reduced-motion preference for the Player stage. Defaults to `defaultStageDeps()`. */
  stage?: StageDeps;
  /** Fullscreen, Wake_Lock, visibility, screen size, keys, and timers for Presenter_Mode. Defaults to `defaultPresenterDeps()`. */
  presenter?: PresenterDeps;
  /** Model_Context for the Agent_Tools. Defaults to `defaultWebMcpDeps()` (no tools registered). */
  webmcp?: WebMcpDeps;
}

export function App({ pwa, layout, stage, presenter, webmcp }: AppProps = {}) {
  return (
    <AppErrorBoundary>
      <SceneBeat pwa={pwa} layout={layout} stage={stage} presenter={presenter} webmcp={webmcp} />
    </AppErrorBoundary>
  );
}

export default App;
