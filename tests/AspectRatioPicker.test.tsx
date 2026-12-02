import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AspectRatioPicker } from '../src/components/AspectRatioPicker';
import { ASPECT_RATIOS, DEFAULT_ASPECT_RATIO, type AspectRatioId } from '../src/core/aspectRatio';

const EXPECTED = [
  { id: '16:9', hint: 'Landscape · YouTube' },
  { id: '9:16', hint: 'Portrait · TikTok, Reels, Shorts, 抖音' },
  { id: '1:1', hint: 'Square' },
  { id: '4:5', hint: 'Portrait post · Instagram' },
] as const;

function renderPicker(value: AspectRatioId = DEFAULT_ASPECT_RATIO, disabled?: boolean) {
  const onChange = vi.fn();
  render(<AspectRatioPicker value={value} onChange={onChange} disabled={disabled} />);
  return { onChange, radios: screen.getAllByRole('radio') as HTMLInputElement[] };
}

describe('AspectRatioPicker', () => {
  it('shows a "Video shape" group with four options, labels, and hints in order', () => {
    const { radios } = renderPicker();
    expect(screen.getByRole('group', { name: 'Video shape' })).toBeTruthy();
    expect(radios).toHaveLength(4);
    expect(ASPECT_RATIOS.map((r) => r.id)).toEqual(EXPECTED.map((e) => e.id));
    EXPECTED.forEach(({ id, hint }, i) => {
      expect(radios[i].value).toBe(id);
      // jsdom applies no CSS, so the label and hint spans (grid items in a browser)
      // are joined without a space in the computed name.
      const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const name = new RegExp(`^${escape(id)}\\s*${escape(hint)}$`);
      expect(screen.getByRole('radio', { name })).toBe(radios[i]);
      const label = radios[i].closest('label');
      expect(label?.textContent).toContain(id);
      expect(label?.textContent).toContain(hint);
    });
  });

  it('has 16:9 checked initially and exactly one option checked', () => {
    expect(DEFAULT_ASPECT_RATIO).toBe('16:9');
    const { radios } = renderPicker();
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['16:9']);
  });

  it('reflects the value prop', () => {
    const { radios } = renderPicker('4:5');
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['4:5']);
  });

  it('calls onChange with the selected ratio', () => {
    const { onChange } = renderPicker();
    fireEvent.click(screen.getByRole('radio', { name: /^9:16/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('9:16');
  });

  it('disables every option when disabled', () => {
    // jsdom still runs click activation on inputs disabled only through their
    // fieldset, so this checks the disabled state rather than simulating a click.
    const { radios } = renderPicker('16:9', true);
    expect((screen.getByRole('group', { name: 'Video shape' }) as HTMLFieldSetElement).disabled).toBe(true);
    for (const r of radios) expect(r.matches(':disabled')).toBe(true);
  });

  it('enables every option by default', () => {
    const { radios } = renderPicker();
    for (const r of radios) expect(r.matches(':disabled')).toBe(false);
  });

  // Requirements 16.3, 16.6, 16.7, 16.8: the hint is split into a Ratio_Kind and
  // Ratio_Platforms element, derived from ASPECT_RATIOS, with the name unchanged.
  it('shows the Ratio_Kind and Ratio_Platforms of each hint in separate elements', () => {
    const PARTS = [
      { id: '16:9', kind: 'Landscape', platforms: ' · YouTube' },
      { id: '9:16', kind: 'Portrait', platforms: ' · TikTok, Reels, Shorts, 抖音' },
      { id: '1:1', kind: 'Square', platforms: null },
      { id: '4:5', kind: 'Portrait post', platforms: ' · Instagram' },
    ] as const;
    const { radios } = renderPicker();
    PARTS.forEach(({ id, kind, platforms }, i) => {
      const spec = ASPECT_RATIOS[i];
      expect(spec.id).toBe(id);
      const label = radios[i].closest('label');
      expect(label).not.toBeNull();
      const kindEl = label!.querySelectorAll('.sb-ratio__kind');
      expect(kindEl).toHaveLength(1);
      expect(kindEl[0].textContent).toBe(kind);
      const platformsEl = label!.querySelectorAll('.sb-ratio__platforms');
      if (platforms === null) {
        expect(platformsEl).toHaveLength(0);
      } else {
        expect(platformsEl).toHaveLength(1);
        expect(platformsEl[0].textContent).toBe(platforms);
      }
      expect(label!.querySelector('.sb-ratio__hint')?.textContent).toBe(spec.hint);
      expect(screen.getByRole('radio', { name: `${spec.label} ${spec.hint}` })).toBe(radios[i]);
    });
  });

  // compact-layout Requirement 12: the Compact_Ratio_Picker (buttons variant).
  describe('buttons variant (compact-layout 12.1 to 12.3, 12.7)', () => {
    const shapeSides = (label: Element) => {
      const shape = label.querySelector('.sb-ratio__shape') as HTMLElement;
      return [parseFloat(shape.style.width), parseFloat(shape.style.height)];
    };

    it('keeps the four radio names and values, adds a "label hint" title, and sets data-variant', () => {
      render(<AspectRatioPicker value="16:9" onChange={() => {}} variant="buttons" />);
      const group = screen.getByRole('group', { name: 'Video shape' });
      expect(group.getAttribute('data-variant')).toBe('buttons');
      const radios = screen.getAllByRole('radio') as HTMLInputElement[];
      expect(radios).toHaveLength(4);
      ASPECT_RATIOS.forEach((spec, i) => {
        expect(radios[i].value).toBe(spec.id);
        expect(screen.getByRole('radio', { name: `${spec.label} ${spec.hint}` })).toBe(radios[i]);
        const label = radios[i].closest('label')!;
        expect(label.getAttribute('data-ratio')).toBe(spec.id);
        expect(label.getAttribute('title')).toBe(`${spec.label} ${spec.hint}`);
        const [w, h] = shapeSides(label);
        expect(Math.max(w, h)).toBe(16);
        expect(Math.min(w, h)).toBeGreaterThan(0);
        expect(w / h).toBeCloseTo(spec.width / spec.height, 0);
      });
    });

    it('calls onChange with the chosen ratio', () => {
      const onChange = vi.fn();
      render(<AspectRatioPicker value="16:9" onChange={onChange} variant="buttons" />);
      fireEvent.click(screen.getByRole('radio', { name: /^4:5/ }));
      expect(onChange).toHaveBeenCalledWith('4:5');
    });

    it('defaults to cards with no title and 28 px shapes', () => {
      renderPicker();
      expect(screen.getByRole('group', { name: 'Video shape' }).getAttribute('data-variant')).toBe('cards');
      for (const label of document.querySelectorAll('label.sb-ratio__option')) {
        expect(label.hasAttribute('title')).toBe(false);
        expect(Math.max(...shapeSides(label))).toBe(28);
      }
    });
  });
});
