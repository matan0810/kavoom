// The old address on Render, which now only sends people on (render/redirect.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { newSiteIsUp, startRedirect } from '../render/redirect.js';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const NEW = new URL(pkg.homepage).origin;

test('every path leads to the same path on the new site, and never to another one', async () => {
  const server = startRedirect({ port: 0 });
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  const get = (path) =>
    new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path }, (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        })
        .on('error', reject);
    });
  try {
    for (const path of ['/', '/?a=1', '/version', '//evil.example', '/@evil.example']) {
      const res = await get(path);
      assert.equal(res.status, 302);
      assert.equal(new URL(res.headers.location).origin, NEW, path);
    }
    assert.equal((await get('http://evil.example/')).headers.location, `${NEW}/`);
    assert.equal((await get('/healthz')).status, 200);
    const sw = await get('/sw.js');
    assert.equal(sw.status, 200, 'browsers refuse a redirected service worker');
    assert.match(sw.headers['content-type'], /text\/javascript/);
    assert.match(sw.body, /unregister\(\)/);
  } finally {
    server.close();
  }
});

test('nobody is redirected before the new site answers', async () => {
  const answers = [
    () => Promise.reject(new Error('no such host')),
    async () => new Response('not found', { status: 404 }),
    async () => new Response('<html>', { status: 200 }),
    async () => Response.json({ version: '9.9.9' }),
  ];
  let asked = 0;
  const ask = () => answers[asked++]();
  assert.equal(await newSiteIsUp({ ask, tries: 3, waitMs: 0 }), false);
  assert.equal(await newSiteIsUp({ ask, tries: 1, waitMs: 0 }), true);
});
