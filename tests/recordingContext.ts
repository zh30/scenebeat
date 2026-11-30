// A recording FrameContext for scene-visuals painter tests (not a test file).
// Every call and property assignment is serialized with numbers rounded to
// 0.01, so recordings can be compared and snapshotted.
import type { FrameContext } from '../src/video/canvasTypes';

export interface Recording {
  ctx: FrameContext;
  calls: string[];
  /** Clears the calls (keeps the current property values). */
  reset(): void;
}

const r = (n: number): string => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : String(n));

function describeStyle(v: unknown): string {
  if (typeof v === 'string') return v;
  const tag = (v as { __rec?: string } | null)?.__rec;
  return tag ?? String(v);
}

export function createRecordingContext(width = 1920, height = 1080, measure = (t: string) => t.length * 10): Recording {
  const calls: string[] = [];
  let gradients = 0;
  let patterns = 0;
  const state: Record<string, unknown> = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    font: '10px sans-serif',
    textBaseline: 'alphabetic',
    textAlign: 'start',
  };
  const fn =
    (name: string) =>
    (...args: unknown[]): void => {
      calls.push(`${name}(${args.map((a) => (typeof a === 'number' ? r(a) : String(a))).join(',')})`);
    };
  const gradient = (kind: string) => (...args: number[]): CanvasGradient => {
    gradients += 1;
    const tag = `${kind}#${gradients}(${args.map(r).join(',')})`;
    calls.push(`create${kind}(${args.map(r).join(',')})`);
    const g = {
      __rec: tag,
      addColorStop(offset: number, color: string) {
        calls.push(`${tag}.stop(${r(offset)},${color})`);
      },
    };
    return g as unknown as CanvasGradient;
  };
  const target = {
    canvas: { width, height },
    save: fn('save'),
    restore: fn('restore'),
    translate: fn('translate'),
    scale: fn('scale'),
    setTransform: fn('setTransform'),
    fillRect: fn('fillRect'),
    fillText: fn('fillText'),
    beginPath: fn('beginPath'),
    moveTo: fn('moveTo'),
    lineTo: fn('lineTo'),
    arc: fn('arc'),
    arcTo: fn('arcTo'),
    closePath: fn('closePath'),
    fill: fn('fill'),
    stroke: fn('stroke'),
    createLinearGradient: gradient('LinearGradient'),
    createRadialGradient: gradient('RadialGradient'),
    createPattern(_image: unknown, repetition: string | null) {
      patterns += 1;
      calls.push(`createPattern(${repetition})`);
      return { __rec: `pattern#${patterns}` } as unknown as CanvasPattern;
    },
    measureText: (text: string) => ({ width: measure(text) }),
  };
  const ctx = new Proxy(target, {
    get(t, key: string) {
      if (key in state) return state[key];
      return (t as Record<string, unknown>)[key];
    },
    set(_t, key: string, value) {
      state[key] = value;
      calls.push(`${key}=${typeof value === 'number' ? r(value) : describeStyle(value)}`);
      return true;
    },
  }) as unknown as FrameContext;
  return {
    ctx,
    calls,
    reset() {
      calls.length = 0;
      gradients = 0;
      patterns = 0;
    },
  };
}

/** Splits a recording into frames at each `setTransform` call. */
export function framesOf(calls: readonly string[]): string[][] {
  const frames: string[][] = [];
  for (const c of calls) {
    if (c.startsWith('setTransform(')) frames.push([]);
    frames[frames.length - 1]?.push(c);
  }
  return frames;
}

/** A frame without its leading backing-store `setTransform`. */
export const withoutScale = (frame: readonly string[]): string[] => frame.filter((c, i) => !(i === 0 && c.startsWith('setTransform(')));
