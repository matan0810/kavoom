// Draws the link card into public/. Run it after a change to brand.json or brandCard.ts:
//   npm run brand

import { readdir, rm } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CARD, cardFile, cardPage } from './brandCard.ts';

const folder = new URL('../public/', import.meta.url);
for (const file of await readdir(folder))
  if (/^link-card-.*\.jpg$/.test(file)) await rm(new URL(file, folder));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: CARD });
await page.setContent(cardPage());
await page.evaluate(() => document.fonts.ready.then(() => null));
await page.screenshot({
  path: new URL(cardFile, folder).pathname,
  type: 'jpeg',
  quality: 88,
});
await browser.close();
console.log(`Drew public/${cardFile}. Commit it with the change.`);
