import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shim } from '../core/mraidShim.js';

// The pixel ratio a playable reads, in a page of this size on a screen of this ratio: `look(read)` is called with the page up.
function page(width, height, ratio, look) {
  const names = ['window', 'parent', 'addEventListener', 'innerWidth', 'innerHeight'];
  const saved = names.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const win = { localStorage: { length: 0 }, sessionStorage: { length: 0 } };
  Object.defineProperty(win, 'devicePixelRatio', { configurable: true, enumerable: true, get: () => ratio, set() {} });
  Object.assign(globalThis, { window: win, parent: { postMessage() {} }, addEventListener() {}, innerWidth: width, innerHeight: height });
  try { shim(); return look(win); } finally { for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
}
const canvas = (w, h, ratio) => page(w, h, ratio, win => [Math.round(w * win.devicePixelRatio), Math.round(h * win.devicePixelRatio)]);

test('a canvas sized by the pixel ratio has a short edge of 720 at most, and the shape of its page', () => {
  assert.deepEqual(canvas(832, 384, 2.8125), [1560, 720], 'a phone on its side');
  assert.deepEqual(canvas(384, 832, 2.8125), [720, 1560], 'and upright');
  assert.deepEqual(canvas(1180, 820, 2), [1036, 720], 'a tablet');
  assert.deepEqual(canvas(1000, 300, 3), [2400, 720], 'a long one keeps its length: only the short edge is held');
});

test("a screen that's under it keeps its own ratio", () => {
  assert.deepEqual(canvas(640, 360, 1.5), [960, 540]);
  assert.deepEqual(canvas(640, 360, 2), [1280, 720]);
});

test("a page that turns, or that has no size yet, is read as it is when it's asked; one that sets the ratio has what it set", () => {
  page(0, 0, 3, win => {
    assert.equal(win.devicePixelRatio, 3);
    Object.assign(globalThis, { innerWidth: 360, innerHeight: 800 });
    assert.equal(win.devicePixelRatio, 2);
    Object.assign(globalThis, { innerWidth: 800, innerHeight: 360 });
    assert.equal(win.devicePixelRatio, 2);
    win.devicePixelRatio = 1;
    assert.equal(win.devicePixelRatio, 1);
  });
});
