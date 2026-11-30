// Feature: scenebeat-scene-visuals. Palette contrast, colours shared with app.css, font stacks,
// Content_Zone, and the type scale of src/core/sceneTheme.ts.
// **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 9.4, 9.5, 10.2, 11.6, 20.4**
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AspectRatioId } from '../src/core/aspectRatio';
import { contrastRatio } from '../src/core/contrast';
import {
  contentZone,
  floorSize,
  FONT_FAMILY,
  fontString,
  LONG_QUOTE_TYPE,
  PALETTE,
  SERIF_FAMILY,
  TYPE_SCALE,
  type TypeRole,
} from '../src/core/sceneTheme';
import { TEMPLATES, type SceneTemplate } from '../src/core/types';

const css = readFileSync(resolve(__dirname, '../src/styles/app.css'), 'utf8');
const cssVar = (name: string): string | undefined =>
  new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(css)?.[1].trim();

const RATIOS: readonly AspectRatioId[] = ['16:9', '9:16', '1:1', '4:5'];

/** Composites `fg` at `alpha` over the opaque `bg`, as `#rrggbb` (rounded channels). */
function over(fg: string, alpha: number, bg: string): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(fg, i) * alpha + ch(bg, i) * (1 - alpha)));
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Stage_Light: the Base_Background top plus the Template_Glow (accent at 18%) at full intensity. */
const stageLight = (t: SceneTemplate) => over(PALETTE[t].accent, 0.18, PALETTE.base.top);

describe('palette contrast (Req 9.2, 9.3, 9.4, 20.4)', () => {
  it('Stage_Lights match the design table', () => {
    expect(stageLight('big-number')).toBe('#3e2f19');
    expect(stageLight('keyword-highlight')).toBe('#1f342d');
    expect(stageLight('quote')).toBe('#3e2426');
    expect(stageLight('timeline')).toBe('#242e3a');
  });

  for (const t of TEMPLATES) {
    it(`${t}: Ink, Muted, Accent, Rise, Fall are at least 4.5:1 on the Stage_Light`, () => {
      const light = stageLight(t);
      const colours = {
        ink: PALETTE.ink,
        muted: PALETTE.muted,
        accent: PALETTE[t].accent,
        rise: PALETTE.rise,
        fall: PALETTE.fall,
      };
      for (const [name, hex] of Object.entries(colours)) {
        expect(contrastRatio(hex, light), `${name} ${hex} on ${light}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${t}: Ink on the Soft sweep over the Stage_Light is at least 4.5:1`, () => {
      const sweep = over(PALETTE[t].accent, 0.28, stageLight(t));
      expect(contrastRatio(PALETTE.ink, sweep), `ink on ${sweep}`).toBeGreaterThanOrEqual(4.5);
    });

    it(`${t}: Accent is at least 3:1 on the Base_Background top`, () => {
      expect(contrastRatio(PALETTE[t].accent, PALETTE.base.top)).toBeGreaterThanOrEqual(3);
    });
  }

  it('Rise, Fall, and Track are at least 3:1 on the Base_Background top', () => {
    for (const hex of [PALETTE.rise, PALETTE.fall, PALETTE.track]) {
      expect(contrastRatio(hex, '#14110f'), hex).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('palette constants (Req 9.1, 9.4, 9.5)', () => {
  it('shared colours have the specified values', () => {
    expect(PALETTE.ink).toBe('#f4f0e8');
    expect(PALETTE.track).toBe('#736b60');
    expect(PALETTE.base).toEqual({ top: '#14110f', bottom: '#090807' });
  });

  it('each accent equals its --sb-c-* value in app.css', () => {
    for (const t of TEMPLATES) {
      expect(cssVar(`--sb-c-${t}`), t).toBe(PALETTE[t].accent);
    }
  });

  it('glow is the accent at 18% and soft at 28%', () => {
    for (const t of TEMPLATES) {
      const n = parseInt(PALETTE[t].accent.slice(1), 16);
      const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
      expect(PALETTE[t].glow).toBe(`rgba(${rgb}, 0.18)`);
      expect(PALETTE[t].soft).toBe(`rgba(${rgb}, 0.28)`);
    }
  });
});

describe('font stacks (Req 8.4)', () => {
  it('the sans stack equals --sb-font', () => {
    expect(cssVar('--sb-font')).toBe(FONT_FAMILY);
  });

  it('the serif stack matches criterion 8.4', () => {
    expect(SERIF_FAMILY).toBe(
      "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', Georgia, 'Times New Roman', serif",
    );
  });

  it('only quote uses the serif stack, and fontString picks the stack', () => {
    for (const role of Object.keys(TYPE_SCALE) as TypeRole[]) {
      expect(TYPE_SCALE[role].family, role).toBe(role === 'quote' ? 'serif' : 'sans');
    }
    expect(LONG_QUOTE_TYPE.family).toBe('serif');
    expect(fontString(96, 600, 'serif')).toBe(`600 96px ${SERIF_FAMILY}`);
    expect(fontString(220, 800)).toBe(`800 220px ${FONT_FAMILY}`);
  });
});

describe('contentZone (Req 10.2)', () => {
  const table: Record<AspectRatioId, [number, number, number, number]> = {
    '16:9': [115.2, 64.8, 1689.6, 950.4],
    '9:16': [64.8, 230.4, 950.4, 1305.6],
    '1:1': [64.8, 64.8, 950.4, 950.4],
    '4:5': [64.8, 81, 950.4, 1188],
  };
  for (const ratio of RATIOS) {
    it(`${ratio} matches the design table`, () => {
      const zone = contentZone(ratio);
      const [x, y, w, h] = table[ratio];
      expect(zone.x).toBeCloseTo(x, 6);
      expect(zone.y).toBeCloseTo(y, 6);
      expect(zone.width).toBeCloseTo(w, 6);
      expect(zone.height).toBeCloseTo(h, 6);
    });
  }
});

describe('type scale (Req 8.1, 8.2, 8.3, 11.6)', () => {
  type Row = {
    sizes: [number, number, number, number];
    weight: number;
    lineHeight: number;
    maxLines: number;
    /** Floor in px, or `null` for 40% of the default. */
    floor: number | null;
  };
  const expected: Record<TypeRole, Row> = {
    hero: { sizes: [220, 180, 190, 190], weight: 800, lineHeight: 1.0, maxLines: 2, floor: null },
    quote: { sizes: [96, 84, 84, 84], weight: 600, lineHeight: 1.35, maxLines: 3, floor: null },
    statement: { sizes: [88, 80, 78, 78], weight: 700, lineHeight: 1.3, maxLines: 5, floor: null },
    context: { sizes: [44, 44, 42, 42], weight: 400, lineHeight: 1.5, maxLines: 3, floor: 30 },
    kicker: { sizes: [34, 34, 32, 32], weight: 600, lineHeight: 1.2, maxLines: 1, floor: 26 },
    attribution: { sizes: [36, 36, 34, 34], weight: 600, lineHeight: 1.3, maxLines: 1, floor: 26 },
  };
  const longQuote: Row = { sizes: [68, 64, 62, 62], weight: 600, lineHeight: 1.35, maxLines: 7, floor: null };

  const cases = [
    ...(Object.keys(expected) as TypeRole[]).map((role) => [role, TYPE_SCALE[role], expected[role]] as const),
    ['long quote', LONG_QUOTE_TYPE, longQuote] as const,
  ];

  it('defines exactly the six Type_Roles', () => {
    expect(Object.keys(TYPE_SCALE).sort()).toEqual(Object.keys(expected).sort());
  });

  for (const [name, spec, row] of cases) {
    it(`${name} has the specified sizes, weight, line height, Max_Lines, and floor`, () => {
      RATIOS.forEach((ratio, i) => {
        expect(spec.sizes[ratio], `${name} ${ratio}`).toBe(row.sizes[i]);
        const size = spec.sizes[ratio];
        expect(floorSize(spec, size), `${name} floor ${ratio}`).toBe(row.floor ?? Math.round(size * 0.4));
      });
      expect(spec.weight).toBe(row.weight);
      expect(spec.lineHeight).toBe(row.lineHeight);
      expect(spec.maxLines).toBe(row.maxLines);
    });
  }
});
