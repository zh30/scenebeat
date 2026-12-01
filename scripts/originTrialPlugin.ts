/**
 * Origin_Trial_Injector as a Vite plugin. Node-only: vite.config.ts imports it
 * and passes process.env.VITE_WEBMCP_ORIGIN_TRIAL; nothing in src/ imports it.
 *
 * - Blank value: no plugin (null), so the HTML stays as it is.
 * - Valid token: a plugin that prepends
 *   <meta http-equiv="origin-trial" content="..."> to <head>, for both
 *   `pnpm build` and the dev server.
 * - Invalid value: throws while the config loads, with a message that never
 *   contains the token.
 */
import type { Plugin } from 'vite';
import { originTrialTag } from '../src/core/originTrial.ts';

/** Throws when the token is invalid (message without the token); returns null when there is none. */
export function originTrialPlugin(raw: string | undefined): Plugin | null {
  const result = originTrialTag(raw);
  if (result.kind === 'none') return null;
  if (result.kind === 'invalid') throw new Error(result.message);
  const token = result.token;
  return {
    name: 'scenebeat-origin-trial',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'origin-trial', content: token },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}
