// The link card (scripts/brandCard.ts): drawn from today's words, and named in the page.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { CARD, brand, cardFile } from '../scripts/brandCard.ts';

const read = (file: string) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

test('the card in public/ is the one these words draw (if not: npm run brand)', async () => {
  const cards = (await readdir(new URL('../public/', import.meta.url))).filter((file) =>
    file.startsWith('link-card-'),
  );
  assert.deepEqual(cards, [cardFile]);
});

test('the card is a JPEG of the promised size, small enough for every chat', async () => {
  const jpeg = await readFile(new URL(`../public/${cardFile}`, import.meta.url));
  assert.ok(jpeg.length < 300_000, `${jpeg.length} bytes`);
  const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0])); // height and width follow this mark
  assert.ok(frame > 0);
  assert.equal(jpeg.readUInt16BE(frame + 5), CARD.height);
  assert.equal(jpeg.readUInt16BE(frame + 7), CARD.width);
});

test('the built page names the card by its full address, with the words of brand.json', async () => {
  const page = await read('dist/index.html');
  const { homepage } = JSON.parse(await read('package.json'));
  const tags = new Map(
    [...page.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  assert.equal(tags.get('og:image'), `${homepage}/${cardFile}`);
  assert.equal(tags.get('og:url'), `${homepage}/`);
  assert.equal(tags.get('og:title'), brand.name);
  assert.equal(tags.get('og:description'), brand.description);
  assert.equal(tags.get('description'), brand.description);
  assert.equal(tags.get('twitter:card'), 'summary_large_image');
  assert.match(page, new RegExp(`<title>${brand.name}</title>`));
});
