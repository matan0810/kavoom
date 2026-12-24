// Vite turns src/ (React components) into plain files in dist/, which the
// Cloudflare Worker serves. `npm run dev` runs Vite's own dev server with instant
// reload and passes the online rooms through to `npm run worker:dev` on port 8080.

import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { headersFile } from './shared/headers.ts';
import { brandTags } from './scripts/brandCard.ts';

// The version and the site's address live in package.json only; the menu shows the version.
const { version, homepage } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

// dist/_headers: the security headers Cloudflare sends with the site's files.
const securityHeaders: Plugin = {
  name: 'security-headers',
  apply: 'build',
  generateBundle() {
    const source = headersFile(new URL(homepage).host);
    this.emitFile({ type: 'asset', fileName: '_headers', source });
  },
};

// The title, the description and the tags a chat reads for its link card.
const brandInPage: Plugin = {
  name: 'brand-in-page',
  transformIndexHtml: (html) => html.replace('<!-- brand -->', brandTags(homepage)),
};

export default defineConfig({
  plugins: [react(), securityHeaders, brandInPage],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: { polyfill: false }, // the polyfill would need an inline script, which the CSP forbids
  },
  server: {
    proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } },
  },
});
