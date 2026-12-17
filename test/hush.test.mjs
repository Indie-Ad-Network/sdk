import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shim } from '../core/mraidShim.js';

// The shim mutes a playable when the player says volume 0, whether or not the page listens. Here over a stand-in for the
// browser's audio: what's connected to what, and elements that play.
test('a playable is muted from outside: what it plays through Web Audio and its elements, and heard again as it was', t => {
  class AudioNode { constructor(context) { this.context = context; this.to = new Set(); } connect(n) { this.to.add(n); return n; } disconnect(n) { if (n) this.to.delete(n); else this.to.clear(); } }
  class AudioDestinationNode extends AudioNode {}
  class HTMLMediaElement { muted = false; addEventListener(type, f) { this[`on${type}`] = f; } play() { this.played = true; return Promise.resolve(); } }
  class Context { constructor() { this.destination = new AudioDestinationNode(this); } createGain() { return Object.assign(new AudioNode(this), { gain: { value: 1 } }); } }
  class OfflineAudioContext extends Context {}
  const on = {}, parent = { postMessage() {} }, window = { AudioNode, HTMLMediaElement, OfflineAudioContext, localStorage: { length: 0 }, sessionStorage: { length: 0 } };
  const globals = { window, parent, AudioNode, AudioDestinationNode, HTMLMediaElement, OfflineAudioContext, innerWidth: 320, innerHeight: 480, addEventListener: (type, f) => { (on[type] ??= []).push(f); } };
  for (const [k, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, k, old); else delete globalThis[k]; });
  }
  shim();
  const volume = value => { for (const f of on.message) f({ source: parent, data: { houseAds: 'volume', value } }); };

  const ctx = new Context(), a = new AudioNode(ctx), b = new AudioNode(ctx);
  assert.equal(a.connect(ctx.destination), ctx.destination, 'the page is told what it would be');
  b.connect(ctx.destination); a.connect(b);
  const [out] = [...a.to]; assert.ok(b.to.has(out), 'one way out for both'); assert.deepEqual([...out.to], [ctx.destination]); assert.ok(a.to.has(b), 'the rest as it was');
  const music = new HTMLMediaElement(), already = new HTMLMediaElement(); already.muted = true; music.play(); already.play();
  volume(100); assert.equal(out.gain.value, 1);
  volume(0); assert.equal(out.gain.value, 0); assert.ok(music.muted && music.played);
  const late = new Context(), c = new AudioNode(late); c.connect(late.destination); assert.equal([...c.to][0].gain.value, 0, 'one begun since is muted too');
  const jingle = new HTMLMediaElement(); jingle.play(); assert.equal(jingle.muted, true);
  const ended = new HTMLMediaElement(); ended.play(); ended.onpause(); assert.equal(ended.muted, false, 'one that has stopped is let go, as it was');
  volume(100); assert.equal(out.gain.value, 1); assert.deepEqual([music.muted, jingle.muted, already.muted], [false, false, true], 'each as the page had it');
  a.disconnect(ctx.destination); assert.deepEqual([...a.to], [b]);
  const off = new OfflineAudioContext(), d = new AudioNode(off); d.connect(off.destination); assert.ok(d.to.has(off.destination), 'nothing is heard of one drawn offline: left alone');
});
