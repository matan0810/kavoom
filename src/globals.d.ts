// What the page has besides the standard browser: values the build puts in, and browser
// features TypeScript does not know yet.

import type { Game } from './engine/game.ts';

interface ScriptUrlPolicy {
  createScriptURL(address: string): string;
}

declare global {
  const __APP_VERSION__: string; // set by vite.config.ts

  interface Window {
    __kavoom: { game: Game }; // for the browser test
    AudioContext?: typeof AudioContext;
    webkitAudioContext: typeof AudioContext; // Safari before 14.1
    trustedTypes?: {
      createPolicy(name: string, rules: ScriptUrlPolicy): ScriptUrlPolicy;
    };
  }
}
