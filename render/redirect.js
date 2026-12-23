// What runs at the game's old address, https://kavoom.onrender.com, since it moved to
// Cloudflare: it sends everyone to the same place at the new address ("homepage" in
// package.json). Once nobody uses the old address, this file, render.yaml and the Render
// service can go (see README.md).
//
// It starts answering only once the new site is up. Until then Render keeps the previous
// deploy running, so players are never sent to a site that is not there.
//
// Phones that saved the old game open their saved copy without asking this server, so a
// plain redirect would never reach them. They do check /sw.js for a newer version, and the
// one here deletes the saved copy, removes itself and moves the page over.

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const { homepage } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const NEW_SITE = new URL(homepage).origin;

const FAREWELL_WORKER = `
const NEW_SITE = ${JSON.stringify(NEW_SITE)};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) await caches.delete(name);
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();
      for (const page of pages) {
        const { pathname, search, hash } = new URL(page.url);
        page.navigate(NEW_SITE + pathname + search + hash).catch(() => {});
      }
    })(),
  );
});
`;

export function startRedirect({ port }) {
  const server = http.createServer((req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const url = req.url || '/';
    if (url === '/healthz') return res.writeHead(200, headers).end('ok');
    if (url === '/sw.js') {
      const type = { 'Content-Type': 'text/javascript; charset=utf-8' };
      return res.writeHead(200, { ...headers, ...type }).end(FAREWELL_WORKER);
    }
    // Only a path is carried over, so the target is always our own site. The browser keeps
    // the room code of an invite link (after the #) by itself.
    const path = url.startsWith('/') ? url : '/';
    res.writeHead(302, { ...headers, Location: NEW_SITE + path }).end();
  });
  server.listen(port);
  return server;
}

// True once the new site answers with a version; asks again for as long as `tries` allows.
export async function newSiteIsUp({ ask = fetch, tries = 60, waitMs = 10000 } = {}) {
  for (let i = 0; i < tries; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, waitMs));
    try {
      const res = await ask(`${NEW_SITE}/version`, { signal: AbortSignal.timeout(10000) });
      if (res.ok && typeof (await res.json()).version === 'string') return true;
    } catch {
      // Not there yet.
    }
  }
  return false;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await newSiteIsUp())) {
    console.error(`${NEW_SITE} does not answer; not redirecting anyone there.`);
    process.exit(1);
  }
  startRedirect({ port: Number(process.env.PORT) || 8080 });
}
