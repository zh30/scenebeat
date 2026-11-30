import { TEMPLATES } from '../core/types';
import type { SceneTemplate } from '../core/types';
import { TEMPLATE_LABELS } from './templateLabels';

export interface TemplateChipProps {
  template: SceneTemplate;
  /** One-based scene number, used in the accessible name. */
  sceneNumber: number;
  disabled?: boolean;
  /** When absent, the chip is a read-only label. */
  onChange?: (template: SceneTemplate) => void;
}

/**
 * The Template_Chip: a native `<select>` styled as a pill. The platform
 * supplies opening keys, arrow keys, Escape, outside-click dismissal, and the
 * touch picker. Without `onChange` it renders a static label.
 */
export function TemplateChip({ template, sceneNumber, disabled, onChange }: TemplateChipProps) {
  if (!onChange) {
    return (
      <span className="sb-chip sb-chip--static" data-template={template}>
        {TEMPLATE_LABELS[template]}
      </span>
    );
  }
  return (
    <select
      className="sb-chip"
      data-template={template}
      data-row-control="chip"
      aria-label={`Template for scene ${sceneNumber}`}
      value={template}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as SceneTemplate)}
    >
      {TEMPLATES.map((t) => (
        <option key={t} value={t}>
          {TEMPLATE_LABELS[t]}
        </option>
      ))}
    </select>
  );
}
