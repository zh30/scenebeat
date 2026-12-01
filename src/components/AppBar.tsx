import type { ReactNode } from 'react';

export const APP_BAR_TITLE = 'Turn a transcript into an animated storyboard.';

export interface AppBarProps {
  /** Right-end slot, rendered in order: the Install_UI button, then the Help_Button. */
  children?: ReactNode;
}

/** Top bar of the App_Frame: brand mark, product name, a visually hidden page heading, and the right-end slot (install, then help). */
export function AppBar({ children }: AppBarProps) {
  return (
    <header className="sb-appbar">
      <div className="sb-brand">
        <span className="sb-brand__mark" aria-hidden="true" />
        <span className="sb-brand__name">SceneBeat</span>
      </div>
      <h1 className="sb-visually-hidden">{APP_BAR_TITLE}</h1>
      {children}
    </header>
  );
}
