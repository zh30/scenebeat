import { useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { SceneLayout } from '../core/sceneLayout';
import type { Scene } from '../core/types';
import { useElementSize } from '../layout/useElementSize';
import { createStageController, type StageController, type StagePlayback } from '../video/stageController';
import type { PaintSource } from '../video/scenePainter';
import type { StageDeps } from '../video/stageDeps';
import { SceneView } from './SceneView';
import { TEMPLATE_LABELS } from './templateLabels';

export interface StageCanvasProps {
  scene: Scene;
  layout: SceneLayout;
  /** Null when the layout or plan could not be built: the Fallback_View is shown. */
  source: PaintSource | null;
  sceneId: string;
  playback: StagePlayback;
  reducedMotion: boolean;
  /** Stage_Frame size in CSS px. */
  size: { width: number; height: number };
  deps: StageDeps;
  /**
   * While true the controller paints nothing and requests no frames; a change
   * back to false paints the current Scene's Settled_Frame once
   * (scenebeat-presenter-mode criteria 3.6, 8.3).
   */
  suspended?: boolean;
  /** Holds the controller's elapsed time while a controller exists, else null (criterion 5.2). */
  handleRef?: MutableRefObject<StageHandle | null>;
}

/** Read access to the stage controller's clock (scenebeat-presenter-mode criterion 5.2). */
export interface StageHandle {
  elapsed(): number;
}

/**
 * The Player's Preview_Canvas (scenebeat-scene-visuals Requirements 17, 18,
 * 20). It creates a stage controller and forwards props to it; painting runs
 * outside React. Without a 2D context it shows the Fallback_View instead.
 */
export function StageCanvas({
  scene,
  layout,
  source,
  sceneId,
  playback,
  reducedMotion,
  size,
  deps,
  suspended = false,
  handleRef,
}: StageCanvasProps) {
  const [failed, setFailed] = useState(false);
  const canvasMode = !failed && source !== null && deps.supports2d();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<StageController | null>(null);

  useLayoutEffect(() => {
    if (!canvasMode) return undefined;
    const c = createStageController(deps);
    controllerRef.current = c;
    if (!c.setCanvas(canvasRef.current)) setFailed(true);
    return () => {
      c.dispose();
      controllerRef.current = null;
    };
  }, [canvasMode, deps]);

  // The canvas fills the screen's content box (inside its border), so its own
  // measured size sets the backing store; the Stage_Frame size is the fallback.
  const measured = useElementSize(canvasRef as unknown as RefObject<HTMLElement>);
  const cssWidth = measured.width >= 1 && measured.height >= 1 ? measured.width : size.width;
  const cssHeight = measured.width >= 1 && measured.height >= 1 ? measured.height : size.height;

  useLayoutEffect(() => {
    controllerRef.current?.setSize(cssWidth, cssHeight);
  }, [canvasMode, deps, cssWidth, cssHeight]);

  useLayoutEffect(() => {
    controllerRef.current?.setMotionMode(reducedMotion ? 'reduced' : 'full');
  }, [canvasMode, deps, reducedMotion]);

  useLayoutEffect(() => {
    controllerRef.current?.setInput(source, sceneId, playback);
  }, [canvasMode, deps, source, sceneId, playback.playing, playback.remainingMs]);

  // Declared after the input effect, so a suspended controller already holds
  // the latest clock when it resumes (scenebeat-presenter-mode 3.6, 8.3).
  const wasSuspended = useRef(false);
  useLayoutEffect(() => {
    const c = controllerRef.current;
    if (suspended) c?.suspend();
    else if (wasSuspended.current) c?.resumeSettled();
    wasSuspended.current = suspended;
  }, [canvasMode, deps, suspended]);

  useLayoutEffect(() => {
    if (!handleRef) return undefined;
    const c = controllerRef.current;
    handleRef.current = c ? { elapsed: () => c.elapsed() } : null;
    return () => {
      handleRef.current = null;
    };
  }, [canvasMode, deps, handleRef]);

  if (!canvasMode) {
    const scale = size.width / layout.width;
    return (
      <div
        className="sb-stage"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${layout.width}px`,
          height: `${layout.height}px`,
          transform: `scale(${scale})`,
          transformOrigin: '0 0',
        }}
      >
        <SceneView key={sceneId} scene={scene} layout={layout} />
      </div>
    );
  }
  return (
    <>
      <canvas ref={canvasRef} className="sb-stage-canvas" aria-hidden="true" />
      <p className="sb-visually-hidden" data-testid="scene-text-alt">
        {TEMPLATE_LABELS[scene.template]}: {scene.text}
      </p>
    </>
  );
}

export default StageCanvas;
