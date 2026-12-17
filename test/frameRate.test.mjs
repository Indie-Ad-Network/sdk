import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shim } from '../core/mraidShim.js';

// The shim holds a playable to 60 frames a second whatever the screen's rate. Here it runs over a screen of any rate, with
// time of its own: `run(secs)` refreshes it for that long.
function screen(hz, { jitter = 0 } = {}) {
  const names = ['window', 'parent', 'addEventListener', 'innerWidth', 'innerHeight'];
  const saved = names.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  let asked = [], now = 1000, n = 0;
  const win = { localStorage: { length: 0 }, sessionStorage: { length: 0 }, requestAnimationFrame: f => { asked.push(f); return asked.length; }, cancelAnimationFrame() {} };
  Object.assign(globalThis, { window: win, parent: { postMessage() {} }, addEventListener() {}, innerWidth: 320, innerHeight: 480 });
  try { shim(); } finally { for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  const refresh = () => { now += 1000 / hz; const all = asked; asked = []; const at = now + (++n % 2 ? jitter : -jitter); for (const f of all) f(at); return all.length; };
  return { win, refresh, run: secs => { let calls = 0; for (let i = 0; i < Math.round(secs * hz); i++) calls += refresh(); return calls; }, wait: ms => { now += ms; } };
}
const counting = win => { const at = []; const loop = t => { at.push(t); win.requestAnimationFrame(loop); }; win.requestAnimationFrame(loop); return at; };

test('a playable draws about 60 times a second at most, on any screen', () => {
  for (const [hz, least, most] of [[30, 30, 30], [60, 60, 60], [59.94, 59.8, 60], [60.3, 60.1, 60.4], [90, 59, 61], [120, 59, 61], [144, 58, 62]]) {
    for (const jitter of [0, 0.4]) {
      const s = screen(hz, { jitter }), at = counting(s.win);
      s.run(10);
      assert.ok(at.length / 10 >= least - 0.1 && at.length / 10 <= most + 0.1, `${hz} Hz (jitter ${jitter}) drew ${at.length / 10} a second`);
    }
  }
});

test('after a stall it goes on at 60, with no burst to catch up', () => {
  const s = screen(90), at = counting(s.win);
  s.run(1); s.wait(5000); const before = at.length; s.run(1);
  assert.ok(Math.abs(at.length - before - 60) <= 1, `${at.length - before} in the second after`);
});

test('every callback asked for runs once, in order, together; one cancelled does not, even by one before it', () => {
  const s = screen(120), heard = [];
  let third;
  s.win.requestAnimationFrame(t => { heard.push(['a', t]); s.win.cancelAnimationFrame(third); });
  const second = s.win.requestAnimationFrame(() => heard.push(['never']));
  third = s.win.requestAnimationFrame(() => heard.push(['nor this']));
  s.win.requestAnimationFrame(t => heard.push(['d', t]));
  s.win.cancelAnimationFrame(second);
  s.run(0.1);
  assert.deepEqual(heard.map(h => h[0]), ['a', 'd']);
  assert.equal(heard[0][1], heard[1][1], 'the same frame, the same time');
  assert.equal(s.refresh(), 0, 'and with nothing waiting, no frame is asked for');
});
