/**
 * Scene_Painter (scenebeat-scene-visuals Requirements 7, 9, 14.6, 17, 19):
 * draws one frame of a Scene from its Canvas_Layout and the Scene_Motion state
 * onto an injected 2D context. The Player and the Video_Renderer both use it,
 * so preview and video are drawn by the same code. Everything is drawn in
 * logical frame px after one `setTransform(scale, …)` for the backing store.
 */
import { GRAIN_TILE, grainTile } from '../core/grain';
import {
  shownCells,
  type BarElement,
  type EmphasisElement,
  type LayoutElement,
  type Rect,
  type SceneLayout,
  type TextElement,
  type ValueElement,
} from '../core/sceneLayout';
import { evaluateFrame, type ElementState, type FrameState, type MotionMode, type MotionPlan } from '../core/sceneMotion';
import { PALETTE } from '../core/sceneTheme';
import type { SceneTemplate } from '../core/types';
import type { FrameContext } from './canvasTypes';

/** Fixed seed of the static Grain (Requirement 7.3). */
export const GRAIN_SEED = 0x5ce4e;
/** Vignette: transparent inside 30% of the diagonal, 35% black at 50% (Requirement 7.4). */
export const VIGNETTE_INNER = 0.3;
export const VIGNETTE_OUTER = 0.5;
export const VIGNETTE_ALPHA = 0.35;

export interface PaintSource {
  layout: SceneLayout;
  plan: MotionPlan;
  template: SceneTemplate;
}

export interface PainterDeps {
  /** Turns RGBA tile data into something `createPattern` accepts. */
  createTile(size: number, rgba: Uint8ClampedArray): CanvasImageSource | null;
}

export interface ScenePainter {
  paint(ctx: FrameContext, src: PaintSource, tMs: number, mode: MotionMode, scale: number): void;
}

function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function roundRectPath(ctx: FrameContext, x: number, y: number, w: number, h: number, radius: number): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

const isIdentity = (s: ElementState): boolean => s.dy === 0 && s.scale === 1;
const centre = (r: Rect): [number, number] => [r.x + r.width / 2, r.y + r.height / 2];

export function createScenePainter(deps: PainterDeps): ScenePainter {
  let tile: CanvasImageSource | null | undefined;
  const scratch: FrameState = { layer: 1, glow: { intensity: 1, dx: 0 }, elements: [] };
  let lastFont: string | null = null;

  const setFont = (ctx: FrameContext, css: string): void => {
    if (lastFont !== css) {
      ctx.font = css;
      lastFont = css;
    }
  };

  function background(ctx: FrameContext, src: PaintSource, state: FrameState): void {
    const { width: W, height: H } = src.layout;
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, PALETTE.base.top);
    base.addColorStop(1, PALETTE.base.bottom);
    ctx.globalAlpha = 1;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    const glowAlpha = state.glow.intensity * state.layer;
    if (glowAlpha > 0) {
      const accent = PALETTE[src.template].accent;
      ctx.save();
      ctx.translate(0.5 * W + state.glow.dx, 1.05 * H);
      ctx.scale(1.1 * W, 0.8 * H);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, PALETTE[src.template].glow);
      glow.addColorStop(0.65, rgba(accent, 0));
      ctx.globalAlpha = glowAlpha;
      ctx.fillStyle = glow;
      ctx.fillRect(-1, -1.5, 2, 1.5);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    if (tile === undefined) tile = deps.createTile(GRAIN_TILE, grainTile(GRAIN_TILE, GRAIN_SEED));
    const pattern = tile ? ctx.createPattern(tile, 'repeat') : null;
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
    }

    const diag = Math.hypot(W, H);
    const vignette = ctx.createRadialGradient(W / 2, H / 2, VIGNETTE_INNER * diag, W / 2, H / 2, VIGNETTE_OUTER * diag);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, `rgba(0, 0, 0, ${VIGNETTE_ALPHA})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
  }

  function text(ctx: FrameContext, el: TextElement, alpha: number, accent: string): void {
    setFont(ctx, el.fontCss);
    ctx.globalAlpha = alpha * el.alpha;
    for (const line of el.lines) {
      for (const seg of line.segments) {
        ctx.fillStyle = seg.accent ? accent : el.color;
        ctx.fillText(seg.text, seg.x, line.baseline);
      }
    }
  }

  function value(ctx: FrameContext, el: ValueElement, s: ElementState, alpha: number): void {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = el.color;
    if (el.prefix.text !== '') {
      setFont(ctx, el.affixFontCss);
      ctx.fillText(el.prefix.text, el.prefix.x, el.baseline);
    }
    setFont(ctx, el.numberFontCss);
    ctx.textAlign = 'center';
    const cells = s.text === null ? el.cells : shownCells(el, s.text);
    for (const c of cells) ctx.fillText(c.char, c.x + c.w / 2, el.baseline);
    ctx.textAlign = 'left';
    if (el.suffix.text !== '') {
      setFont(ctx, el.affixFontCss);
      ctx.fillText(el.suffix.text, el.suffix.x, el.baseline);
    }
  }

  function bar(ctx: FrameContext, el: BarElement, s: ElementState, alpha: number): void {
    const r = el.rect;
    ctx.globalAlpha = alpha;
    if (el.trackColor !== null) {
      ctx.fillStyle = el.trackColor;
      roundRectPath(ctx, r.x, r.y, r.width, r.height, el.radius);
      ctx.fill();
    }
    const w = r.width * el.fill * s.progress;
    if (w > 0) {
      ctx.fillStyle = el.color;
      roundRectPath(ctx, r.x, r.y, w, r.height, el.radius);
      ctx.fill();
    }
  }

  function emphasis(ctx: FrameContext, el: EmphasisElement, s: ElementState, alpha: number): void {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = el.color;
    for (const r of el.rects) {
      const w = r.width * s.progress;
      if (w <= 0) continue;
      if (el.kind === 'sweep') {
        roundRectPath(ctx, r.x, r.y, w, r.height, el.radius);
        ctx.fill();
      } else {
        ctx.fillRect(r.x, r.y, w, r.height);
      }
    }
    if (el.kind === 'underline' && el.redraw.length > 0 && s.progress > 0) {
      setFont(ctx, el.fontCss);
      ctx.globalAlpha = alpha * s.progress;
      for (const d of el.redraw) ctx.fillText(d.text, d.x, d.baseline);
    }
  }

  function draw(ctx: FrameContext, el: LayoutElement, s: ElementState, alpha: number, accent: string): void {
    switch (el.type) {
      case 'text':
        text(ctx, el, alpha, accent);
        return;
      case 'value':
        value(ctx, el, s, alpha);
        return;
      case 'bar':
        bar(ctx, el, s, alpha);
        return;
      case 'arrow': {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = el.color;
        ctx.beginPath();
        ctx.moveTo(el.points[0][0], el.points[0][1]);
        ctx.lineTo(el.points[1][0], el.points[1][1]);
        ctx.lineTo(el.points[2][0], el.points[2][1]);
        ctx.closePath();
        ctx.fill();
        return;
      }
      case 'rule':
        ctx.globalAlpha = alpha;
        ctx.fillStyle = el.color;
        ctx.fillRect(el.rect.x, el.rect.y, el.rect.width, el.rect.height * s.progress);
        return;
      case 'track': {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = el.color;
        const reach = el.rect.width * s.progress;
        ctx.fillRect(el.rect.x, el.rect.y, reach, el.rect.height);
        const cy = el.rect.y + el.rect.height / 2;
        for (const x of el.ticks) {
          if (x > el.rect.x + reach + 0.5) continue;
          ctx.fillRect(x - el.tickWidth / 2, cy - el.tickHeight / 2, el.tickWidth, el.tickHeight);
        }
        return;
      }
      case 'nodes':
        ctx.globalAlpha = alpha;
        el.cx.forEach((x, i) => {
          ctx.beginPath();
          ctx.arc(x, el.cy, el.r, 0, Math.PI * 2);
          if (el.kinds[i] === 'filled') {
            ctx.fillStyle = el.color;
            ctx.fill();
          } else {
            ctx.strokeStyle = el.outlineColor;
            ctx.lineWidth = el.strokeWidth;
            ctx.stroke();
          }
        });
        return;
      case 'marker':
        ctx.fillStyle = el.color;
        ctx.globalAlpha = alpha * s.halo;
        ctx.beginPath();
        ctx.arc(el.cx, el.cy, el.haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(el.cx, el.cy, el.r, 0, Math.PI * 2);
        ctx.fill();
        return;
      case 'emphasis':
        emphasis(ctx, el, s, alpha);
        return;
    }
  }

  function element(ctx: FrameContext, el: LayoutElement, s: ElementState, layer: number, accent: string): void {
    const alpha = s.opacity * layer;
    if (alpha <= 0) return;
    if (isIdentity(s)) {
      draw(ctx, el, s, alpha, accent);
      return;
    }
    const [cx, cy] = centre(el.box);
    // Set the element's main font outside save/restore so it survives the restore.
    if (el.type === 'text') setFont(ctx, el.fontCss);
    else if (el.type === 'value') setFont(ctx, el.numberFontCss);
    const fontBefore = lastFont;
    ctx.save();
    ctx.translate(cx, cy + s.dy);
    ctx.scale(s.scale, s.scale);
    ctx.translate(-cx, -cy);
    draw(ctx, el, s, alpha, accent);
    ctx.restore();
    lastFont = fontBefore;
  }

  return {
    paint(ctx, src, tMs, mode, scale) {
      const state = evaluateFrame(src.plan, src.layout, tMs, mode, scratch);
      lastFont = null;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      background(ctx, src, state);
      const accent = PALETTE[src.template].accent;
      const els = src.layout.elements;
      // Marker_Sweeps sit behind the statement text; everything else in layout order.
      for (let i = 0; i < els.length; i += 1) {
        const el = els[i];
        if (el.type === 'emphasis' && el.kind === 'sweep') element(ctx, el, state.elements[i], state.layer, accent);
      }
      for (let i = 0; i < els.length; i += 1) {
        const el = els[i];
        if (el.type === 'emphasis' && el.kind === 'sweep') continue;
        element(ctx, el, state.elements[i], state.layer, accent);
      }
      ctx.globalAlpha = 1;
    },
  };
}
