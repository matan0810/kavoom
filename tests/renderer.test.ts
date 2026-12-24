// The renderer's turn-the-arena mode, checked through the transform it applies.

import test from 'node:test';
import assert from 'node:assert/strict';
import { must, setGlobals } from './helpers.ts';

type Matrix = [number, number, number, number, number, number];
const calls: Matrix[] = [];
const ctx = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args: Matrix) => {
        if (name === 'setTransform') calls.push(args);
      },
    set: () => true,
  },
);
setGlobals({
  window: { devicePixelRatio: 1 },
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) },
});
const { Renderer, pixelRatio, itemScale, nameSize } = await import('../src/engine/renderer.ts');

// As much of a canvas as the renderer touches.
function canvas(w: number, h: number, context: object = ctx): HTMLCanvasElement {
  const fake = { width: 0, height: 0, clientWidth: w, clientHeight: h, getContext: () => context };
  return fake as unknown as HTMLCanvasElement;
}
const apply = ([a, b, c, d, e, f]: Matrix, x: number, y: number) => [
  a * x + c * y + e,
  b * x + d * y + f,
];

test('a lying-down arena is a plain scale', () => {
  const r = new Renderer(1120, 720);
  r.attach(canvas(560, 360));
  r.draw(null); // the first draw also sizes the trail layer to the screen
  calls.length = 0;
  r.draw(null);
  assert.deepEqual(calls[0], [0.5, 0, 0, 0.5, 0, 0]);
});

test('a standing arena is a pure rotation: corners land on corners, nothing is mirrored', () => {
  const r = new Renderer(1120, 720);
  r.rotated = true;
  r.attach(canvas(360, 560));
  r.draw(null);
  calls.length = 0;
  r.draw(null);
  const m = calls[0];
  const [a, b, c, d] = m;
  assert.ok(a * d - b * c > 0, 'positive determinant: a rotation, not a mirror image');
  const corners = [
    [0, 0],
    [1120, 0],
    [0, 720],
    [1120, 720],
  ].map(([x, y]) => apply(m, x, y));
  for (const [x, y] of corners) {
    assert.ok(
      x > -0.001 && x < 360.001 && y > -0.001 && y < 560.001,
      `corner (${x}, ${y}) is on the canvas`,
    );
  }
  // Arena x runs down the screen: the arena's far end is at the bottom.
  assert.ok(apply(m, 1120, 0)[1] > apply(m, 0, 0)[1]);
});

test('the trail layer has as many pixels per arena unit as the screen', () => {
  const r = new Renderer(1120, 720);
  r.attach(canvas(560, 360));
  r.draw(null);
  assert.equal(r.trail.width, 560);
  assert.equal(r.trail.height, 360);
  r.rotated = true;
  r.attach(canvas(360, 560));
  r.draw(null);
  assert.equal(r.trail.width, 560, 'standing up, the screen width covers the arena height');
  const before = r.trail;
  r.draw(null);
  assert.equal(r.trail, before, 'not rebuilt while the size stays');
});

test('phones paint at most about half a million arena pixels; computers keep full sharpness', () => {
  const phone = pixelRatio(390, 600, 3, true);
  assert.ok(phone < 2 && phone > 1.5, `a 390 x 600 arena on a phone: ${phone.toFixed(2)}`);
  assert.ok(390 * 600 * phone * phone <= 600001);
  assert.equal(pixelRatio(390, 600, 3, false), 2, 'without touch the usual cap of 2');
  assert.equal(pixelRatio(2000, 1200, 2, true), 1, 'never below one canvas pixel per CSS pixel');
  assert.equal(pixelRatio(300, 200, 1, true), 1, 'never sharper than the screen');
});

test('power-ups and names stay readable on a phone and do not grow on a computer', () => {
  const desktop = 1000 / 1120;
  const phone = 305 / 720; // an upright phone, 390 px wide
  assert.equal(itemScale(desktop), 1);
  assert.ok(15 * itemScale(phone) * phone > 9.5, 'about 20 px across');
  assert.equal(itemScale(0.1), 1.6, 'never so large that the picture lies about its reach');
  assert.equal(nameSize(desktop), 16);
  assert.ok(nameSize(phone) * phone >= 13);
  assert.equal(nameSize(0.1), 36);
});

test('a name stays inside the arena and off the direction arrow', () => {
  const drawn: [x: number, y: number][] = [];
  const width = 100;
  const c = new Proxy(
    {},
    {
      get: (_, k) =>
        k === 'measureText'
          ? () => ({ width })
          : k === 'fillText'
            ? (_t: string, x: number, y: number) => drawn.push([x, y])
            : () => {},
      set: () => true,
    },
  );
  const r = new Renderer(1120, 720);
  r.attach(canvas(1120, 720, c));
  const fx = { fast: 0, slow: 0, thin: 0, thick: 0, ghost: 0, reverse: 0 };
  // Where the name goes, seen from the head.
  const at = (x: number, y: number, angle: number) => {
    const ann = { id: 0, x, y, angle, alive: true, r: 3, fx };
    r.draw({ players: [ann], items: [], wrap: 0 }, { intro: true, names: ['Ann'] });
    return must(drawn.pop());
  };
  let [dx, dy] = at(20, 300, Math.PI / 2); // by the start edge, heading down
  assert.ok(20 + dx - width / 2 >= 0, 'pushed in from the edge');
  assert.ok(dy < 0, 'above a head that points down');
  [dx, dy] = at(560, 300, -Math.PI / 2);
  assert.equal(dx, 0);
  assert.ok(dy > 0, 'below a head that points up');
  r.rotated = true; // on screen: across = 720 - y, down = x
  [dx, dy] = at(300, 710, 0);
  assert.ok(10 + dx - width / 2 >= 0);
  assert.ok(dy < 0);
});
