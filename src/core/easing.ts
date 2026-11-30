/**
 * CSS-style cubic Bézier easing with control points (x1, y1) and (x2, y2);
 * endpoints are fixed at (0, 0) and (1, 1). x1 and x2 must lie in [0, 1].
 * Solves x(s) = t for the curve parameter s by Newton iteration, falling back
 * to bisection, then returns y(s).
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (t: number) => number {
  // Polynomial coefficients for B(s) = ((a s + b) s + c) s.
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (s: number): number => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s: number): number => ((ay * s + by) * s + cy) * s;
  const slopeX = (s: number): number => (3 * ax * s + 2 * bx) * s + cx;

  const EPS = 1e-7;

  const solveS = (x: number): number => {
    // Newton iteration.
    let s = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(s) - x;
      if (Math.abs(err) < EPS) return s;
      const d = slopeX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    // Bisection fallback (x(s) is monotonic for x1, x2 in [0, 1]).
    let lo = 0;
    let hi = 1;
    s = x;
    for (let i = 0; i < 60; i++) {
      const v = sampleX(s);
      if (Math.abs(v - x) < EPS) return s;
      if (v < x) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return s;
  };

  return (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return sampleY(solveS(t));
  };
}

/** The scene motion easing curves (shared by the Player preview and the exported video). */
export const EASE = {
  /** Entrances: `cubic-bezier(0.23, 1, 0.32, 1)`. */
  expoOut: cubicBezier(0.23, 1, 0.32, 1),
  /** Line, bar, and sweep draws; count-up: `cubic-bezier(0.25, 1, 0.5, 1)`. */
  quartOut: cubicBezier(0.25, 1, 0.5, 1),
  /** Quote mark and timeline marker (overshoot): `cubic-bezier(0.34, 1.56, 0.64, 1)`. */
  popOut: cubicBezier(0.34, 1.56, 0.64, 1),
  /** Exit: `cubic-bezier(0.4, 0, 1, 1)`. */
  exitIn: cubicBezier(0.4, 0, 1, 1),
} as const;

export type EaseName = keyof typeof EASE;
