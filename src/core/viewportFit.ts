/**
 * On_Screen_Keyboard detection and App_Frame offsets (Requirements 8.1, 8.2, 8.4).
 *
 * The keyboard is open when a visual viewport is present, a text field has
 * focus, and the visual viewport (scaled back to layout pixels) is at least
 * KEYBOARD_MIN_INSET shorter than the layout viewport. Multiplying by `scale`
 * keeps pinch-zoom from being mistaken for a keyboard.
 */

export const KEYBOARD_MIN_INSET = 120;

export interface ViewportFitInput {
  /** window.innerHeight */
  layoutHeight: number;
  /** window.visualViewport, or null when unsupported */
  visual: { height: number; offsetTop: number; scale: number } | null;
  /** A textarea or text input has focus */
  textFieldFocused: boolean;
}

export interface ViewportFit {
  keyboardOpen: boolean;
  /** px subtracted from the App_Frame height; 0 when closed */
  keyboardInset: number;
  /** px the App_Frame is translated down; 0 when closed */
  offsetTop: number;
}

const CLOSED: ViewportFit = { keyboardOpen: false, keyboardInset: 0, offsetTop: 0 };

export function fitViewport(i: ViewportFitInput): ViewportFit {
  const { visual } = i;
  if (visual === null || !i.textFieldFocused) return { ...CLOSED };
  const inset = i.layoutHeight - visual.height * visual.scale;
  if (!(inset >= KEYBOARD_MIN_INSET)) return { ...CLOSED };
  return {
    keyboardOpen: true,
    keyboardInset: inset,
    offsetTop: Math.max(0, visual.offsetTop),
  };
}
