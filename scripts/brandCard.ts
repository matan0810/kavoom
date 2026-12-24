// The link card: the picture a chat shows for the game's address. Its words are in
// brand.json. `npm run brand` draws it (brand.ts); the build names it in the page's tags
// (vite.config.ts); a test fails when the drawing is older than brand.json or this file.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PLAYER_COLORS, makeRng } from '../shared/config.ts';
import { Round } from '../shared/sim/round.ts';

export interface Brand {
  name: string;
  tagline: string;
  description: string;
}

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

export const brand: Brand = JSON.parse(read('../brand.json'));
export const CARD = { width: 1200, height: 630 };

// Part of the card's file name, so a chat that remembers the old picture asks for the new one.
export const cardHash = createHash('sha256')
  .update(read('../brand.json') + read('./brandCard.ts'))
  .digest('hex')
  .slice(0, 8);
export const cardFile = `link-card-${cardHash}.jpg`;

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// The tags a chat reads. home: the site's address.
export function brandTags(home: string): string {
  const image = new URL(cardFile, home).href;
  const property = {
    'og:type': 'website',
    'og:site_name': brand.name,
    'og:title': brand.name,
    'og:description': brand.description,
    'og:url': new URL('/', home).href,
    'og:locale': 'he_IL',
    'og:image': image,
    'og:image:type': 'image/jpeg',
    'og:image:width': String(CARD.width),
    'og:image:height': String(CARD.height),
    'og:image:alt': `${brand.name}. ${brand.tagline}`,
  };
  const tag = (kind: string, name: string, content: string) =>
    `<meta ${kind}="${name}" content="${escape(content)}" />`;
  return [
    `<title>${escape(brand.name)}</title>`,
    tag('name', 'description', brand.description),
    ...Object.entries(property).map(([name, content]) => tag('property', name, content)),
    tag('name', 'twitter:card', 'summary_large_image'),
  ].join('\n    ');
}

// A moment from a real match between bots, drawn with thicker lines.
function match(): string {
  const SEED = 1;
  const STEPS = 1150;
  const THICKER = 2.6;
  const trails: string[] = [];
  const round = new Round({
    w: CARD.width,
    h: CARD.height,
    players: PLAYER_COLORS.map(() => ({ bot: 'hard' })),
    rng: makeRng(SEED),
    powerups: false,
    hooks: {
      segment: ({ id }, x1, y1, x2, y2, width) =>
        trails.push(
          `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${PLAYER_COLORS[id]}" stroke-width="${width * THICKER}"/>`,
        ),
    },
  });
  while (!round.over && round.stepN < STEPS) round.step();
  const heads = round.players.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="9" fill="#fff"/>`);
  return `<g stroke-linecap="round">${trails.join('')}</g>${heads.join('')}`;
}

export function cardPage(tagline = brand.tagline): string {
  const font = (path: string) =>
    `url(data:font/woff2;base64,${readFileSync(new URL(`../node_modules/@fontsource/${path}`, import.meta.url)).toString('base64')})`;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Name; src: ${font('secular-one/files/secular-one-latin-400-normal.woff2')} }
@font-face { font-family: Line; src: ${font('secular-one/files/secular-one-hebrew-400-normal.woff2')} }
body { margin: 0; width: ${CARD.width}px; height: ${CARD.height}px; overflow: hidden; background: #0a0d1c; color: #e8ebff }
svg, div { position: absolute; inset: 0 }
div { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px;
  background: radial-gradient(ellipse 640px 240px, #0a0d1c 60%, rgba(10, 13, 28, 0) 88%) }
h1 { margin: 0; font: 400 196px/1 Name; letter-spacing: 0.04em }
p { margin: 0; font: 400 66px/1.1 Name, Line; direction: rtl; color: #ffd23f }
</style><svg viewBox="0 0 ${CARD.width} ${CARD.height}" fill="none">${match()}</svg>
<div><h1>${escape(brand.name)}</h1><p>${escape(tagline)}</p></div>`;
}
