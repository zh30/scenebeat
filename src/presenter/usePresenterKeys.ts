/**
 * Keyboard input of Presenter_Mode.
 *
 * Subscribes to `deps.onKeyDown` while the hook is mounted (the
 * Presentation_Surface mounts it for the open period only, so close removes
 * the listener, criterion 8.5). Each keydown becomes a `KeyInput` for the pure
 * Key_Map (`mapPresenterKey`); the decision then says whether to block the
 * browser default (navigation keys, F5, criteria 6.5 and 6.7), reveal the
 * Presenter_Controls (Tab), and run a Navigation_Command (criterion 6.8). A
 * command also reports `navigation` to the Control_Visibility state, which
 * leaves the controls as they are (criterion 7.6).
 *
 * The options are read through a ref, so new callbacks or a new surface kind
 * take effect on the next key without re-subscribing.
 */

import { useEffect, useRef } from 'react';
import { mapPresenterKey } from '../core/presenterKeys';
import type { KeyInput, NavigationCommand, SurfaceKind } from '../core/presenterKeys';
import type { KeyEventLike, PresenterDeps } from './deps';

export interface PresenterKeysOptions {
  surface: SurfaceKind;
  onCommand(c: NavigationCommand): void;
  onReveal(): void;
  isOnButton(t: EventTarget | null): boolean;
  /** Sends `{ type: 'navigation' }` to the Control_Visibility state after a command. */
  onNavigation?(): void;
}

/** Builds the Key_Map input from a keydown and the current surface. */
export function toKeyInput(e: KeyEventLike, opts: PresenterKeysOptions): KeyInput {
  return {
    key: e.key,
    repeat: e.repeat,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    altKey: e.altKey,
    shiftKey: e.shiftKey,
    onButton: opts.isOnButton(e.target),
    surface: opts.surface,
  };
}

export function usePresenterKeys(deps: PresenterDeps, opts: PresenterKeysOptions): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const { onKeyDown } = deps;
  useEffect(() => {
    return onKeyDown((e) => {
      const current = optsRef.current;
      const decision = mapPresenterKey(toKeyInput(e, current));
      if (decision.preventDefault) e.preventDefault();
      if (decision.reveal) current.onReveal();
      if (decision.command !== null) {
        current.onCommand(decision.command);
        current.onNavigation?.();
      }
    });
  }, [onKeyDown]);
}
