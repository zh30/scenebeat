import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App';
import { createBrowserLayoutDeps } from './layout/browserDeps';
import { createBrowserPresenterDeps } from './presenter/browserDeps';
import { createBrowserPwaDeps } from './pwa/browserDeps';
import { createBrowserStageDeps } from './video/stageDeps';
import { createBrowserWebMcpDeps } from './webmcp/browserDeps';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

// Created once at module load so StrictMode re-renders reuse the same deps object.
const pwaDeps = createBrowserPwaDeps();
const layoutDeps = createBrowserLayoutDeps();
const stageDeps = createBrowserStageDeps();
const presenterDeps = createBrowserPresenterDeps();
const webmcpDeps = createBrowserWebMcpDeps();

createRoot(rootElement).render(
  <StrictMode>
    <App
      pwa={pwaDeps}
      layout={layoutDeps}
      stage={stageDeps}
      presenter={presenterDeps}
      webmcp={webmcpDeps}
    />
  </StrictMode>,
);
