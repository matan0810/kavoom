// The Worker as it is deployed, in Cloudflare's own runtime on this machine: files, headers,
// and rooms over real WebSockets. The room's limits are tested in roomhost.test.js.

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import WebSocket from 'ws';
import { startWorker } from './worker.mjs';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
let app;
before(async () => (app = await startWorker()));
after(() => app.close());

// node:http sends the path exactly as written; fetch would tidy it first.
function get(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: 'localhost', port: app.port, path, method }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

function connect(room, origin = app.origin) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${app.origin.replace('http', 'ws')}/ws?room=${room}`, { origin });
    const got = [];
    const waiting = [];
    ws.on('message', (data) => {
      const m = JSON.parse(data);
      got.push(m);
      for (const w of waiting) if (w.t === m.t) w.resolve(m);
    });
    const next = (t) =>
      got.find((m) => m.t === t) ?? new Promise((done) => waiting.push({ t, resolve: done }));
    ws.on('open', () => resolve({ ws, next, say: (m) => ws.send(JSON.stringify(m)) }));
    ws.on('unexpected-response', (_req, res) => resolve({ status: res.statusCode }));
    ws.on('error', () => resolve({ status: 0 }));
  });
}

test('serves the game with security headers and nothing inline', async () => {
  const res = await get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  const csp = res.headers['content-security-policy'];
  const host = new URL(pkg.homepage).host;
  for (const rule of [
    /frame-ancestors 'none'/,
    /script-src 'self';/,
    /worker-src 'self'/,
    /font-src 'self';/,
    /require-trusted-types-for 'script'/,
    /trusted-types kavoom$/,
  ])
    assert.match(csp, rule);
  assert.ok(csp.includes(`connect-src 'self' wss://${host};`));
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['cross-origin-resource-policy'], 'same-origin');
  assert.match(res.headers['strict-transport-security'], /max-age=\d+/);
  assert.doesNotMatch(res.body, /<script(?![^>]* src=)|<style|\sstyle=|\son[a-z]+=/);

  const script = /<script type="module"[^>]* src="(\/assets\/[^"]+\.js)"/.exec(res.body);
  const style = /<link rel="stylesheet"[^>]* href="(\/assets\/[^"]+\.css)"/.exec(res.body);
  assert.ok(script && style, 'index.html links its built script and stylesheet');
  const js = await get(script[1]);
  assert.match(js.headers['content-type'], /text\/javascript/);
  assert.equal(js.headers['cache-control'], 'public, max-age=31536000, immutable');
  const css = await get(style[1]);
  const fonts = [...css.body.matchAll(/url\((\/assets\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
  assert.ok(fonts.length >= 4, 'the fonts come from the site itself');
  assert.equal((await get(fonts[0])).headers['content-type'], 'font/woff2');
});

test('the page and the service worker are checked for a newer version on every visit', async () => {
  for (const path of ['/', '/sw.js']) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.match(res.headers['cache-control'], /max-age=0, must-revalidate/, path);
  }
});

test('only the built site is served; the rest is a 404 with the same headers', async () => {
  for (const path of [
    '/package.json',
    '/_headers',
    '/worker/src/index.ts',
    '/worker/wrangler.jsonc',
    '/src/main.jsx',
    '/.git/config',
    '/assets/..%2Fpackage.json',
    '/assets/../worker/src/room.js',
    '/assets/%2E%2E/%2E%2E/package.json',
    '/assets/%E0',
  ]) {
    const res = await get(path);
    assert.ok(res.status === 404 || res.status === 400, `${path}: ${res.status}`);
    assert.doesNotMatch(res.body, /"dependencies"|import /, path);
  }
  const missing = await get('/nothing');
  assert.match(missing.headers['content-security-policy'], /default-src 'self'/);
  assert.equal((await get('/version', 'POST')).status, 405);
});

test("the running version is package.json's, never cached", async () => {
  const res = await get('/version');
  assert.deepEqual(JSON.parse(res.body), { version: pkg.version });
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('WebSockets from another site, or for no real room, are refused', async () => {
  assert.equal((await connect('new', 'https://evil.example')).status, 403);
  assert.equal((await connect('new', 'null')).status, 403);
  assert.equal((await connect('../x')).status, 400);
  assert.equal((await get('/ws?room=new')).status, 426);
});

test('two people meet in a room and play', async () => {
  const a = await connect('new');
  a.say({ t: 'create', name: 'A' });
  const { code } = await a.next('joined');
  assert.match(code, /^[A-Z]{4}$/);
  const b = await connect(code);
  b.say({ t: 'join', name: 'B' });
  await b.next('joined');
  a.say({ t: 'start' });
  assert.equal((await b.next('round')).names.join(), 'A,B');
  await b.next('s');
  const none = await connect('ZZZZ');
  none.say({ t: 'join' });
  assert.equal((await none.next('error')).code, 'noroom');
  a.ws.close();
  b.ws.close();
});

test('quick game brings strangers together, and opens another room once they play', async () => {
  const a = await connect('quick');
  a.say({ t: 'quick', name: 'A' });
  const b = await connect('quick');
  b.say({ t: 'quick', name: 'B' });
  const { code } = await a.next('joined');
  assert.equal((await b.next('joined')).code, code);
  a.say({ t: 'start' });
  await b.next('round');
  const c = await connect('quick');
  c.say({ t: 'quick', name: 'C' });
  assert.notEqual((await c.next('joined')).code, code);
  for (const x of [a, b, c]) x.ws.close();
});

// Last, because it uses up this address's tries.
test('guessing room codes is cut off after 30 tries a minute', async () => {
  const answers = await Promise.all(
    Array.from({ length: 35 }, async () => {
      const c = await connect('YYYY');
      c.say({ t: 'join' });
      return (await c.next('error')).code;
    }),
  );
  assert.ok(answers.includes('busy'));
  const late = await connect('new');
  assert.equal((await late.next('error')).code, 'busy', 'and even a new room has to wait');
});
