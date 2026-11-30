// Component tests for the Template_Chip.
// **Validates: Requirements 3.1, 3.3, 3.8, 3.12, 9.2, 13.1**
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TemplateChip } from '../src/components/TemplateChip.tsx';
import { TEMPLATE_LABELS } from '../src/components/templateLabels.ts';
import { TEMPLATES } from '../src/core/types.ts';

describe('TemplateChip', () => {
  it('is a select with role combobox and name "Template for scene 3"', () => {
    render(<TemplateChip template="quote" sceneNumber={3} onChange={() => {}} />);
    const chip = screen.getByRole('combobox', { name: 'Template for scene 3' });
    expect(chip.tagName).toBe('SELECT');
  });

  it('offers the four templates by name in TEMPLATES order, with no "(auto)" text', () => {
    render(<TemplateChip template="timeline" sceneNumber={3} onChange={() => {}} />);
    const chip = screen.getByRole('combobox', { name: 'Template for scene 3' }) as HTMLSelectElement;
    const options = Array.from(chip.options);
    expect(options).toHaveLength(4);
    expect(options.map((o) => o.value)).toEqual([...TEMPLATES]);
    expect(options.map((o) => o.textContent)).toEqual(TEMPLATES.map((t) => TEMPLATE_LABELS[t]));
    expect(chip.textContent).not.toMatch(/auto/i);
  });

  it.each(TEMPLATES)('has value and data-template equal to the template (%s)', (template) => {
    render(<TemplateChip template={template} sceneNumber={3} onChange={() => {}} />);
    const chip = screen.getByRole('combobox', { name: 'Template for scene 3' }) as HTMLSelectElement;
    expect(chip.value).toBe(template);
    expect(chip.getAttribute('data-template')).toBe(template);
    expect(chip.selectedOptions[0].textContent).toBe(TEMPLATE_LABELS[template]);
  });

  it('calls onChange with the chosen value', () => {
    const onChange = vi.fn();
    render(<TemplateChip template="quote" sceneNumber={3} onChange={onChange} />);
    const chip = screen.getByRole('combobox', { name: 'Template for scene 3' });
    fireEvent.change(chip, { target: { value: 'big-number' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('big-number');
  });

  it('is disabled when disabled is set and enabled otherwise', () => {
    const { rerender } = render(
      <TemplateChip template="quote" sceneNumber={3} disabled onChange={() => {}} />,
    );
    const chip = () =>
      screen.getByRole('combobox', { name: 'Template for scene 3' }) as HTMLSelectElement;
    expect(chip().disabled).toBe(true);
    rerender(<TemplateChip template="quote" sceneNumber={3} onChange={() => {}} />);
    expect(chip().disabled).toBe(false);
  });

  it('renders a static span with the label and no combobox when onChange is absent', () => {
    const { container } = render(<TemplateChip template="keyword-highlight" sceneNumber={3} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    const span = container.querySelector('span');
    expect(span).not.toBeNull();
    expect(span!.textContent).toBe('Keywords');
    expect(span!.getAttribute('data-template')).toBe('keyword-highlight');
  });
});
