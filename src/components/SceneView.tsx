import type { CSSProperties, ReactNode } from 'react';
import type { LayoutElement, LayoutLine, SceneLayout, TextElement, ValueElement } from '../core/sceneLayout';
import { PALETTE } from '../core/sceneTheme';
import type { Scene } from '../core/types';

/** Fallback_View scene-change fade (scene-visuals Requirement 17.5). */
export const FALLBACK_FADE_MS = 200;

export interface SceneViewProps {
  scene: Scene;
  /** Canvas_Layout of the scene; positions are in logical frame px. */
  layout: SceneLayout;
}

/** Class name of each text block, kept from the MVP so existing selectors still match. */
function blockClass(id: string): string {
  if (id.startsWith('value')) return 'sb-big-number__value';
  if (id.startsWith('quote')) return 'sb-quote__text';
  if (id.startsWith('label')) return 'sb-timeline__label';
  if (id.startsWith('statement')) return 'sb-keyword-highlight__text';
  if (id.startsWith('kicker')) return 'sb-timeline__kicker';
  if (id.startsWith('attribution')) return 'sb-quote__attribution';
  return 'sb-scene__caption';
}

function lineStyle(el: TextElement, line: LayoutLine): CSSProperties {
  return {
    position: 'absolute',
    left: `${line.x}px`,
    top: `${line.baseline - el.lineHeightPx * 0.8}px`,
    font: el.fontCss,
    lineHeight: `${el.lineHeightPx}px`,
    whiteSpace: 'pre',
    color: el.color,
    opacity: el.alpha,
  };
}

function renderLine(el: TextElement, line: LayoutLine, accent: string, soft: string, key: string): ReactNode {
  const trailing = line.text.slice(line.text.trimEnd().length);
  return (
    <span key={key} style={lineStyle(el, line)}>
      {line.segments.map((seg, i) =>
        seg.keyword !== null ? (
          <mark key={i} className="sb-keyword" style={{ background: seg.keyword === 0 ? soft : 'transparent', color: seg.keyword === 0 ? undefined : accent }}>
            {seg.text}
          </mark>
        ) : seg.accent ? (
          <span key={i} style={{ color: accent }}>
            {seg.text}
          </span>
        ) : (
          seg.text
        ),
      )}
      {trailing}
    </span>
  );
}

function renderValue(el: ValueElement): ReactNode {
  const style: CSSProperties = {
    position: 'absolute',
    left: `${el.prefix.x}px`,
    top: `${el.box.y}px`,
    height: `${el.box.height}px`,
    lineHeight: `${el.box.height}px`,
    whiteSpace: 'pre',
    color: el.color,
  };
  return (
    <div key={el.id} className="sb-big-number__value" style={style}>
      {el.prefix.text !== '' && <span style={{ font: el.affixFontCss }}>{el.prefix.text}</span>}
      <span style={{ font: el.numberFontCss, fontVariantNumeric: 'tabular-nums' }}>{el.numberPart}</span>
      {el.suffix.text !== '' && <span style={{ font: el.affixFontCss }}>{el.suffix.text}</span>}
    </div>
  );
}

/**
 * Fallback_View (scenebeat-scene-visuals Requirement 17.5): the Settled_Frame
 * text of the Canvas_Layout as DOM, at the layout positions, with the template
 * colours on the Base_Background gradient. Used only when the browser cannot
 * create a 2D canvas context; its only motion is a 200 ms fade on scene change.
 */
export function SceneView({ scene, layout }: SceneViewProps) {
  const palette = PALETTE[scene.template];
  const blocks: Array<{ id: string; lines: TextElement[] } | { id: string; value: ValueElement } | { id: string; deco: TextElement }> = [];
  for (const el of layout.elements as LayoutElement[]) {
    if (el.type === 'value') blocks.push({ id: el.id, value: el });
    else if (el.type === 'text') {
      if (el.role === 'mark' || el.role === 'qmark') {
        blocks.push({ id: el.id, deco: el });
        continue;
      }
      const key = el.id.replace(/-\d+$/, '');
      const last = blocks[blocks.length - 1];
      if (last && 'lines' in last && last.id === key) last.lines.push(el);
      else blocks.push({ id: key, lines: [el] });
    }
  }
  const style: CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: `${layout.width}px`,
    height: `${layout.height}px`,
    background: `linear-gradient(${PALETTE.base.top}, ${PALETTE.base.bottom})`,
    animationName: 'sb-scene-fade',
    animationDuration: `${FALLBACK_FADE_MS}ms`,
    animationTimingFunction: 'linear',
  };
  return (
    <div
      className={`sb-scene sb-scene--${scene.template}`}
      data-testid="scene-view"
      data-template={scene.template}
      data-scale={String(layout.scale)}
      data-truncated={layout.truncated ? 'true' : undefined}
      style={style}
    >
      {blocks.map((b) => {
        if ('value' in b) return renderValue(b.value);
        if ('deco' in b) {
          return (
            <span key={b.id} aria-hidden="true">
              {renderLine(b.deco, b.deco.lines[0], palette.accent, palette.soft, b.id)}
            </span>
          );
        }
        const lines = b.lines.map((el, i) => renderLine(el, el.lines[0], palette.accent, palette.soft, `${b.id}-${i}`));
        const cls = blockClass(b.id);
        return b.id === 'quote' ? (
          <blockquote key={b.id} className={cls} style={{ display: 'contents', margin: 0 }}>
            {lines}
          </blockquote>
        ) : (
          <div key={b.id} className={cls} style={{ display: 'contents' }}>
            {lines}
          </div>
        );
      })}
    </div>
  );
}

export default SceneView;
