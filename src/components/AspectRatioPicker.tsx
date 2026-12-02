import { useId, type ChangeEvent, type CSSProperties } from 'react';
import { ASPECT_RATIOS, type AspectRatioId, type AspectRatioSpec } from '../core/aspectRatio';

export interface AspectRatioPickerProps {
  value: AspectRatioId;
  onChange: (ratio: AspectRatioId) => void;
  /** Locks every option, for example while a video renders (Requirement 15.3). */
  disabled?: boolean;
  /** 'cards' (Wide_Layout, default) or 'buttons' (Compact_Ratio_Picker, Requirement 12.1). */
  variant?: AspectRatioPickerVariant;
}

export type AspectRatioPickerVariant = 'cards' | 'buttons';

/** Longest side of the shape preview, in CSS px, per variant. */
const SHAPE_MAX_PX: Record<AspectRatioPickerVariant, number> = { cards: 28, buttons: 16 };

function shapeStyle(spec: AspectRatioSpec, maxPx: number): CSSProperties {
  const longest = Math.max(spec.width, spec.height);
  return {
    width: `${Math.round((maxPx * spec.width) / longest)}px`,
    height: `${Math.round((maxPx * spec.height) / longest)}px`,
  };
}

const HINT_SEPARATOR = ' · ';

/**
 * Splits a Ratio_Option hint at the first " · " (Requirement 16.7): the
 * Ratio_Kind is the text before it (or the whole hint), the Ratio_Platforms
 * are the separator and the rest (or empty). `kind + platforms === hint`.
 */
function splitHint(hint: string): { kind: string; platforms: string } {
  const at = hint.indexOf(HINT_SEPARATOR);
  if (at === -1) return { kind: hint, platforms: '' };
  return { kind: hint.slice(0, at), platforms: hint.slice(at) };
}

/**
 * "Video shape" radio group with one option per Aspect_Ratio (Requirement 8.1).
 * The `buttons` variant (Requirement 12) uses the same markup with a "label hint"
 * tooltip on each option and smaller shapes; CSS keys off `data-variant`.
 */
export function AspectRatioPicker({
  value,
  onChange,
  disabled = false,
  variant = 'cards',
}: AspectRatioPickerProps) {
  const name = useId();

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = ASPECT_RATIOS.find((r) => r.id === event.target.value);
    if (next !== undefined) onChange(next.id);
  };

  return (
    <fieldset className="sb-ratio" data-variant={variant} disabled={disabled}>
      <legend className="sb-ratio__legend">Video shape</legend>
      <div className="sb-ratio__options">
        {ASPECT_RATIOS.map((spec) => {
          const checked = spec.id === value;
          const { kind, platforms } = splitHint(spec.hint);
          const fullName = `${spec.label} ${spec.hint}`;
          return (
            <label
              key={spec.id}
              className={checked ? 'sb-ratio__option sb-ratio__option--checked' : 'sb-ratio__option'}
              data-ratio={spec.id}
              title={variant === 'buttons' ? fullName : undefined}
            >
              {/* The explicit name keeps "label hint" exact (Req 16.4, 16.6): name-from-content
                  trims each child span, which would drop the space before " · ". */}
              <input
                type="radio"
                className="sb-ratio__input sb-visually-hidden"
                name={name}
                value={spec.id}
                aria-label={fullName}
                checked={checked}
                onChange={handleChange}
              />
              <span className="sb-ratio__shape" style={shapeStyle(spec, SHAPE_MAX_PX[variant])} aria-hidden="true" />
              <span className="sb-ratio__text">
                <span className="sb-ratio__label">{spec.label}</span>{' '}
                <span className="sb-ratio__hint">
                  <span className="sb-ratio__kind">{kind}</span>
                  {platforms !== '' && <span className="sb-ratio__platforms">{platforms}</span>}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export default AspectRatioPicker;
