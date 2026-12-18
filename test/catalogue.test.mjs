import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, loadCatalogue, filesOf } from '../core/catalogue.js';
import { withShim, shim, LOCKED } from '../core/mraidShim.js';
import { openHistory, memoryStorage as memory } from '../core/history.js';
import { DAY } from '../core/pick.js';

const BASE = 'https://example.com/indie-ads/catalogue.json';
const good = { apps: { tcb: { name: 'G1', icon: 'icons/tcb.jpg', ios: { id: 1 } } }, creatives: [{ id: 'a', app: 'tcb', kind: 'video', secs: 15, src: 'creatives/a.mp4', poster: 'creatives/a.jpg' }] };

test("paths are read against the catalogue's own URL", () => {
  const cat = validate(good, BASE);
  assert.equal(cat.creatives[0].src, 'https://example.com/indie-ads/creatives/a.mp4');
  assert.equal(cat.creatives[0].poster, 'https://example.com/indie-ads/creatives/a.jpg');
  assert.equal(cat.apps.tcb.icon, 'https://example.com/indie-ads/icons/tcb.jpg');
  assert.equal(cat.apps.tcb.id, 'tcb');
});

test('a bad entry is dropped and named; the rest stands', () => {
  const cat = validate({
    apps: { ...good.apps, ghost: { name: 'On no store' }, nameless: { ios: { id: 2 } } },
    creatives: [...good.creatives, { id: 'a', app: 'tcb', kind: 'video', secs: 15, src: 'x' }, { id: 'b', app: 'ghost', kind: 'video', secs: 15, src: 'x' },
      { id: 'c', app: 'tcb', kind: 'banner', secs: 15, src: 'x' }, { id: 'd', app: 'tcb', kind: 'video', secs: 90, src: 'x' }, { id: 'e', app: 'tcb', kind: 'video', secs: 15 },
      { id: 'f', app: 'tcb', kind: 'video', secs: 15, src: 'x', from: 'soon' }, { id: 'g', app: 'tcb', kind: 'video', secs: 15, src: 'x', aspect: '4:3' }, { app: 'tcb' }],
  }, BASE);
  assert.deepEqual(cat.creatives.map(c => c.id), ['a']);
  assert.deepEqual(Object.keys(cat.apps), ['tcb']);
  assert.equal(cat.dropped.length, 10);
  assert.deepEqual(validate(null).creatives, []);
});

// The tests' own key. A catalogue is taken only signed with the network's (catalogue.js NETWORK_KEYS), whose private half is
// the server's alone, so these servers sign with this one, and loadCatalogue is told it (`keys`: for the tests, and no game).
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, TEST = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
const KEYS = [Buffer.from(await crypto.subtle.exportKey('raw', TEST.publicKey)).toString('base64url')];
const signedReply = async body => {
  const text = JSON.stringify(body), sig = Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, TEST.privateKey, new TextEncoder().encode(text))).toString('base64url');
  return { ok: true, text: async () => text, headers: { get: h => h === 'x-catalogue-signature' ? sig : null } };
};
const answer = body => () => signedReply(body);
const down = async () => { throw new Error('offline'); };

test("loading keeps the server's last good copy, and falls back to it", async () => {
  const storage = memory(), load = (fetch, more) => loadCatalogue({ url: BASE, fetch, storage, keys: KEYS, ...more });
  assert.equal((await load(answer(good))).creatives.length, 1);
  assert.equal((await load(down)).creatives[0].id, 'a');
  assert.equal((await load(async () => ({ ok: false, status: 404 }))).creatives.length, 1);
  assert.equal((await load(answer({ apps: {}, creatives: [] }))).creatives.length, 1, 'an emptied file keeps the copy');
  assert.equal((await load(down, { storage: memory() })).creatives.length, 0, 'nothing at all: empty, not an error');
  const hung = (url, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted'))));
  assert.equal((await load(hung, { timeout: 20 })).creatives.length, 1, 'a hung request is given up on');
});

test("the order: the server's, then the copy last fetched from it, then the one shipped with the game", async () => {
  const storage = memory(), SHIPPED = 'https://game.example/ads/catalogue.json';
  const newer = { ...good, creatives: [{ ...good.creatives[0], id: 'newer' }] };
  const only = (up, body) => async url => { if (url !== up) throw new Error('offline'); return signedReply(body); };
  const load = fetch => loadCatalogue({ url: BASE, fallback: SHIPPED, fetch, storage, keys: KEYS });
  // a first run with the server away: the shipped one, its paths its own, and it isn't kept as the server's
  const first = await load(only(SHIPPED, good));
  assert.equal(first.creatives[0].src, 'https://game.example/ads/creatives/a.mp4');
  assert.equal(storage.getItem('houseAds.catalogue'), null);
  // the server answers: its catalogue, kept
  assert.equal((await load(only(BASE, newer))).creatives[0].id, 'newer');
  // offline after that: the server's copy, not the older shipped one
  const offline = await load(only(SHIPPED, good));
  assert.equal(offline.creatives[0].id, 'newer');
  assert.equal(offline.creatives[0].src, 'https://example.com/indie-ads/creatives/a.mp4');
});

test("with a catalogue in hand, a server that answers nothing is waited on briefly, and what it sends late is kept", async () => {
  const storage = memory(), newer = { ...good, creatives: [{ ...good.creatives[0], id: 'newer' }] };
  await loadCatalogue({ url: BASE, fetch: answer(good), storage, keys: KEYS });
  let reply;
  const slow = () => new Promise(ok => { reply = async () => ok(await signedReply(newer)); });
  const began = Date.now(), cat = await loadCatalogue({ url: BASE, fetch: slow, storage, keys: KEYS, patience: 20, timeout: 5000 });
  assert.equal(cat.creatives[0].id, 'a', 'the copy, not the wait');
  assert.ok(Date.now() - began < 1000);
  await reply(); await new Promise(ok => setTimeout(ok, 5));
  assert.equal((await loadCatalogue({ url: BASE, fetch: down, storage, keys: KEYS })).creatives[0].id, 'newer', 'kept for next time');
  // one shipped as an object is in hand too; with nothing in hand, the server has its whole time
  assert.equal((await loadCatalogue({ url: BASE, fallback: good, fetch: slow, storage: memory(), keys: KEYS, patience: 20, timeout: 5000 })).creatives[0].id, 'a');
  const none = loadCatalogue({ url: BASE, fetch: slow, storage: memory(), keys: KEYS, patience: 20, timeout: 5000 });
  await new Promise(ok => setTimeout(ok, 60)); await reply();
  assert.equal((await none).creatives[0].id, 'newer');
});

test("what's read as a list or a number and isn't one drops its creative, not every ad", () => {
  const c = more => ({ ...good.creatives[0], ...more });
  const cat = validate({ ...good, creatives: [c({ id: 'l', langs: 'fr' }), c({ id: 'h', hosts: 'tca' }), c({ id: 'n', langs: [1] }), c({ id: 'w', weight: '2' }), c({ id: 'b', bytes: '4000' }), c({ id: 'ok', langs: ['fr'], hosts: ['tca'], weight: 0, capPerDay: 3, bytes: 4000 })] }, BASE);
  assert.deepEqual(cat.creatives.map(x => x.id), ['ok']);
  assert.deepEqual(cat.dropped, ['creative l: langs must be a list of strings', 'creative h: hosts must be a list of strings', 'creative n: langs must be a list of strings', 'creative w: weight must be a number, 0 or more', 'creative b: bytes must be a number, 0 or more']);
});

test("a game's part and bid that aren't numbers, 0 or more, are left out, and the game kept", () => {
  const [id, app] = Object.entries(good.apps)[0];
  const cat = validate({ ...good, apps: { ...good.apps, [id]: { ...app, part: '0.5', bid: -1 } } });
  assert.ok(cat.apps[id] && !('part' in cat.apps[id]) && !('bid' in cat.apps[id]));
  assert.deepEqual(cat.dropped, [`app ${id}: its part isn't a number, 0 or more, and is left out`, `app ${id}: its bid isn't a number, 0 or more, and is left out`]);
  assert.equal(validate({ ...good, apps: { ...good.apps, [id]: { ...app, part: 0.5, bid: 2 } } }).apps[id].part, 0.5);
});

test("the shim says 'ready' to each who asks, once, however many ask", async () => {
  const saved = Object.fromEntries(['window', 'parent', 'addEventListener', 'innerWidth', 'innerHeight'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const win = { localStorage: { length: 0 }, sessionStorage: { length: 0 } };
  Object.assign(globalThis, { window: win, parent: { postMessage() {} }, addEventListener() {}, innerWidth: 320, innerHeight: 480 });
  try {
    shim();
    const heard = [];
    win.mraid.addEventListener('ready', () => heard.push('engine'));
    win.mraid.addEventListener('ready', () => heard.push('wrapper'));
    const gone = () => heard.push('gone'); win.mraid.addEventListener('ready', gone); win.mraid.removeEventListener('ready', gone);
    await new Promise(ok => setTimeout(ok, 5));
    assert.deepEqual(heard, ['engine', 'wrapper']);
  } finally { for (const [k, d] of Object.entries(saved)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});

test("the shim goes in ahead of the playable's own scripts, and the network's mraid.js tag comes out", () => {
  const out = withShim('<!DOCTYPE html><html><head><meta charset="utf-8"><script src="mraid.js"></script><script>go()</script></head></html>');
  assert.ok(!out.includes('src="mraid.js"'));
  const lock = `<meta http-equiv="Content-Security-Policy" content="${LOCKED}">`;
  assert.ok(out.startsWith(`<!DOCTYPE html><html><head>${lock}<script>(function shim()`));
  assert.ok(out.indexOf('window.mraid') < out.indexOf('go()'));
  assert.ok(withShim('<div>bare</div>').startsWith(lock + '<script>'));
  assert.ok(withShim('<!doctype html><p>').startsWith(`<!doctype html>${lock}<script>`), 'never ahead of the doctype');
});

test('a playable may load what is written into it and nothing fetched: its policy is ahead of everything of its own', () => {
  const out = withShim('<html><head><link rel="stylesheet" href="https://fonts.example/a.css"><script src="https://cdn.example/x.js"></script></head></html>');
  assert.ok(out.indexOf('Content-Security-Policy') < out.indexOf('fonts.example'), 'a policy holds only for what comes after it');
  assert.ok(LOCKED.startsWith("default-src 'none'") && !/https?:|\*|'self'/.test(LOCKED), 'nothing by address: no origin, no wildcard, not even its own (it has none)');
  for (const kind of ['script-src', 'style-src', 'img-src', 'media-src', 'font-src', 'connect-src']) assert.match(LOCKED, new RegExp(`${kind} [^;]*data: blob:`), `${kind}: what the page carries`);
  assert.ok(!LOCKED.includes('"'), 'it sits in an attribute');
});

test('history: showings a day old stop counting; the last shown and the watched are kept', () => {
  const storage = memory(), h = openHistory(storage, 'houseAds.tca'), T = 1e12;
  h.shown('a', T); h.shown('b', T + 1000); h.shown('a', T + DAY + 500); h.watched('tcb'); h.watched('tcb');
  const { seed, ...back } = openHistory(storage, 'houseAds.tca').get();
  assert.deepEqual(back, { shown: { b: [T + 1000], a: [T + DAY + 500] }, last: 'a', watched: { tcb: 2 }, apps: {} });
  assert.ok(Number.isInteger(seed) && seed === h.get().seed, "the player's seed is drawn once, and kept");
});

test("history: a seed that can't be kept is the same every session, so the same ads are downloaded each time", () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  const seeds = [0.3, 0.7].map(r => openHistory(full, 'houseAds.tca', () => r).get().seed);
  assert.deepEqual(seeds, [0, 0]);
  assert.notEqual(openHistory(memory(), 'houseAds.tca', () => 0.3).get().seed, 0, 'one that is kept is drawn');
});

test("history: a game shown `after` times with no store tap rests, longer each time; a tap starts it over", () => {
  const storage = memory(), h = openHistory(storage, 'houseAds.tca'), T = 1e12, fatigue = { after: 3, rest: 14, grow: 2 };
  const show = (n, at) => { for (let i = 0; i < n; i++) h.shown('x', at + i, { app: 'tcb', fatigue }); };
  show(2, T);
  assert.deepEqual(h.get().apps.tcb, { n: 2, rests: 0, until: 0 });
  show(1, T + 10);
  assert.deepEqual(h.get().apps.tcb, { n: 0, rests: 1, until: T + 10 + 14 * DAY });
  show(3, T + 20 * DAY);
  assert.equal(h.get().apps.tcb.until, T + 20 * DAY + 2 + 28 * DAY);
  for (let k = 0; k < 6; k++) show(3, T + (k + 50) * DAY);
  assert.equal(h.get().apps.tcb.until, T + 55 * DAY + 2 + 180 * DAY, 'never longer than MAX_REST');
  h.tapped('tcb');
  assert.equal(openHistory(storage, 'houseAds.tca').get().apps.tcb, undefined);
  h.shown('y', T, { app: 'pr' });
  assert.equal(h.get().apps.pr, undefined, 'no fatigue given: nothing counted');
  h.shown('y', T, { app: 'pr', fatigue: { ...fatigue, after: 0 } });
  assert.equal(h.get().apps.pr, undefined, 'after: 0 is off');
});

test("a game on neither store stands if it has a page of its own, https; a page that isn't is left off a game that is on one", () => {
  const cat = validate({ apps: { proto: { name: 'Prototype', web: { url: 'https://studio.example/playtest', label: 'playtest' } }, bad: { name: 'Bad', web: { url: 'javascript:alert(1)' } },
    half: { name: 'Half', ios: { id: 1 }, web: { url: 'http://plain.example' } } }, creatives: [] }, BASE);
  assert.deepEqual(cat.apps.proto.web, { url: 'https://studio.example/playtest', label: 'playtest' });
  assert.equal('web' in cat.apps.half, false);
  assert.deepEqual(cat.dropped, ['app bad: on neither store, and no page of its own']);
});

test('a signed catalogue: the server signs, the game checks, and what is not the network\'s is as no answer', async () => {
  // as the network's server signs (SERVER.md): r and s over the text, base64url; and the public point of a secret
  const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, secretOf = s => crypto.subtle.importKey('pkcs8', Buffer.from(s, 'base64'), ECDSA, true, ['sign']);
  const sign = async (secret, text) => Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await secretOf(secret), new TextEncoder().encode(text))).toString('base64url');
  const publicKey = async secret => { const { d, ...open } = await crypto.subtle.exportKey('jwk', await secretOf(secret)); return Buffer.from(await crypto.subtle.exportKey('raw', await crypto.subtle.importKey('jwk', { ...open, key_ops: ['verify'] }, ECDSA, true, ['verify']))).toString('base64url'); };
  const { signedBy, loadCatalogue, SIGNATURE } = await import('../core/catalogue.js');
  const { memoryStorage } = await import('../core/history.js');
  const pair = async () => { const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); return Buffer.from(await crypto.subtle.exportKey('pkcs8', p.privateKey)).toString('base64'); };
  const secret = await pair(), key = await publicKey(secret), other = await publicKey(await pair());
  const cat = name => JSON.stringify({ apps: { a: { name, ios: { id: 1 } } }, creatives: [{ id: 'one', app: 'a', kind: 'video', secs: 15, src: 'one.mp4' }] });
  const ours = cat('Ours'), sig = await sign(secret, ours);
  assert.equal(key.length, 87);
  assert.equal(await signedBy(key, ours, sig), true);
  for (const [k, t, s] of [[key, cat('Theirs'), sig], [other, ours, sig], [key, ours, ''], [key, ours, 'not a signature'], ['', ours, sig]]) assert.equal(await signedBy(k, t, s), false);

  const url = 'https://ads.example/catalogue.json', storage = memoryStorage();
  const server = (text, s) => async () => ({ ok: true, text: async () => text, headers: { get: h => h === SIGNATURE ? s : null } });
  const name = async (fetch, more) => Object.values((await loadCatalogue({ url, fetch, storage, keys: [key], ...more })).apps)[0]?.name ?? null;
  assert.equal(await name(server(cat('Theirs'), sig)), null);                 // a middleman's catalogue under our signature: nothing
  assert.equal(await name(server(cat('Theirs'), null)), null);                // or under none
  assert.equal(await name(server(cat('Theirs'), null), { fallback: JSON.parse(cat('Shipped')) }), 'Shipped');   // the game's own, which it trusts as itself
  assert.equal(await name(server(ours, sig)), 'Ours');
  assert.equal(await name(server(cat('Theirs'), await sign(await pair(), cat('Theirs')))), 'Ours');   // signed, by someone else: the copy kept
  storage.setItem('houseAds.catalogue', cat('Theirs'));                       // a copy written over on the device: not ours either
  assert.equal(await name(async () => { throw new Error('offline'); }), null);
  // a list of keys: any one of them will do
  assert.equal(Object.values((await loadCatalogue({ url, fetch: server(ours, sig), storage: memoryStorage(), keys: [other, key] })).apps)[0].name, 'Ours');
  // the keys are the network's, built in: unsigned, or signed with any other, is never taken
  const { NETWORK_KEYS } = await import('../core/catalogue.js');
  assert.ok(NETWORK_KEYS.length > 0 && NETWORK_KEYS.every(k => k.length === 87) && Object.isFrozen(NETWORK_KEYS));
  assert.equal(Object.values((await loadCatalogue({ url, fetch: server(cat('Anyone'), null), storage: memoryStorage() })).apps).length, 0);
  assert.equal(Object.values((await loadCatalogue({ url, fetch: server(ours, sig), storage: memoryStorage() })).apps).length, 0);
  // and nothing a game says changes them: not a key of its own, nor the one in the catalogue it shipped with
  const { createIndieAds } = await import('../core/index.js');
  const withKey = { ...JSON.parse(cat('Shipped')), signedBy: key };
  const first = async (more, fetch) => Object.values((await createIndieAds({ host: 'h', catalogue: [url, withKey], storage: memoryStorage(), cache: false, fetch, ...more }).catalogue).apps)[0].name;
  assert.equal(await first({}, server(ours, sig)), 'Shipped');
  assert.equal(await first({ signedBy: key }, server(ours, sig)), 'Shipped');
  assert.equal(await first({}, server(ours, null)), 'Shipped');
});

test('nothing over http: not the catalogue, not a file or link it names, not the ingest', async () => {
  const { secure, loadCatalogue } = await import('../core/catalogue.js');
  const { memoryStorage } = await import('../core/history.js');
  for (const ok of ['https://a.example/c.json', 'http://localhost:8787/c.json', 'http://127.0.0.1/c.json', 'capacitor://localhost/c.json', 'f/one.mp4']) assert.equal(secure(ok), true, ok);
  for (const no of ['http://a.example/c.json', 'HTTP://A.EXAMPLE/', 'http://localhost.evil.example/']) assert.equal(secure(no), false, no);
  let asked = 0;
  const raw = { apps: { a: { name: 'A', ios: { id: 1 }, icon: 'http://cdn.example/i.png', tracking: 'http://t.example/c' }, b: { name: 'B', ios: { id: 2 }, tracking: { ios: 'https://t.example/c' } } },
    creatives: [{ id: 'plain', app: 'a', kind: 'video', secs: 15, src: 'http://cdn.example/v.mp4' }, { id: 'fine', app: 'a', kind: 'video', secs: 15, src: 'v.mp4', poster: 'http://cdn.example/p.jpg' }] };
  const fetch = async () => { asked++; return signedReply(raw); };
  assert.equal((await loadCatalogue({ url: 'http://ads.example/catalogue.json', fetch, storage: memoryStorage(), keys: KEYS })).creatives.length, 0);
  assert.equal(asked, 0);
  const cat = await loadCatalogue({ url: 'https://ads.example/catalogue.json', fetch, storage: memoryStorage(), keys: KEYS });
  assert.deepEqual(cat.creatives.map(c => [c.id, c.src, c.poster]), [['fine', 'https://ads.example/v.mp4', null]]);
  assert.deepEqual([cat.apps.a.icon, cat.apps.a.tracking, cat.apps.b.tracking], [null, undefined, { ios: 'https://t.example/c' }]);
  const { createIndieAds } = await import('../core/index.js');
  const went = [], ads = createIndieAds({ host: 'h', catalogue: { apps: {}, creatives: [] }, ingest: 'http://ingest.example/e', mix: 'http://ingest.example/mix', storage: memoryStorage(), cache: false, fetch: async u => { went.push(String(u)); return { ok: false }; } });
  const quiet = console.error; console.error = () => {}; try { ads.offered('p'); await new Promise(r => setTimeout(r, 2200)); } finally { console.error = quiet; }
  assert.deepEqual(went, []);
});

test("how a creative asks to be shown (0.5.0): read as the player will, its files against the catalogue's URL", () => {
  const video = { id: 'v', app: 'tcb', kind: 'video', secs: 45, src: 'v.mp4' };
  const one = more => validate({ apps: good.apps, creatives: [{ ...video, ...more }] }, BASE);
  const c = one({ endCard: { portrait: 'cards/p.jpg' }, storeButton: { ios: 'b/ios.png', portrait: { anchor: 'bottom-center', width: 420, y: 96, colour: 'red' }, pulse: true },
    loop: { from: 38.5 }, tap: { button: 5, whole: 'end' }, overrun: true, fade: 2, backdrop: 'video' });
  assert.deepEqual(c.dropped, []);
  assert.deepEqual(c.creatives[0].endCard, { portrait: 'https://example.com/indie-ads/cards/p.jpg', landscape: null });
  assert.deepEqual(c.creatives[0].storeButton, { ios: 'https://example.com/indie-ads/b/ios.png', android: null, portrait: { anchor: 'bottom-center', width: 420, y: 96 }, pulse: {} });
  assert.deepEqual([c.creatives[0].loop, c.creatives[0].tap, c.creatives[0].overrun, c.creatives[0].fade, c.creatives[0].backdrop], [{ from: 38.5 }, { button: 5, whole: 'end' }, true, 2, 'video']);
  // a button with no picture is the player's own, put where it's asked; and a pulse of its own
  assert.deepEqual(one({ storeButton: { landscape: { anchor: 'middle-right', x: 40 }, pulse: { secs: 2 } } }).creatives[0].storeButton, { ios: null, android: null, landscape: { anchor: 'middle-right', x: 40 }, pulse: { secs: 2 } });
  // a creative with none of them is as it was
  assert.deepEqual(Object.keys(one({}).creatives[0]).sort(), ['app', 'id', 'kind', 'poster', 'secs', 'src']);
});

test("one of them that can't be read is left out and named, and the creative plays without it", () => {
  const video = { id: 'v', app: 'tcb', kind: 'video', secs: 30, src: 'v.mp4' };
  const bad = { endCard: [{ portrait: 5 }, { portrait: 'p.jpg', landscape: 'http://plain.example/l.jpg' }, 'card.jpg', {}],
    storeButton: [{ ios: 'http://plain.example/b.png' }, { portrait: { anchor: 'north' } }, { portrait: { width: 5000 } }, { landscape: { y: 'low' } }, { pulse: { scale: 9 } }, 'big'],
    loop: [{ from: 30 }, { from: -1 }, { from: '25' }, 25], tap: [{ button: 'soon' }, { whole: -1 }, {}, 5], overrun: ['yes', 1], fade: [9, -1, '2'], backdrop: ['art'] };
  for (const [field, values] of Object.entries(bad)) for (const value of values) {
    const cat = validate({ apps: good.apps, creatives: [{ ...video, [field]: value }] }, BASE), what = `${field}: ${JSON.stringify(value)}`;
    assert.equal(cat.creatives.length, 1, what);
    assert.equal(field in cat.creatives[0], false, what);
    assert.deepEqual(cat.dropped, [`creative v: ${field} can't be read, and is left out`], what);
  }
  // a video's, on a playable
  const play = validate({ apps: good.apps, creatives: [{ id: 'p', app: 'tcb', kind: 'playable', secs: 30, src: 'p.html', loop: { from: 20 }, overrun: true, endCard: { landscape: 'l.jpg' } }] }, BASE);
  assert.deepEqual(play.dropped, ["creative p: loop is a video's, and is left out", "creative p: overrun is a video's, and is left out"]);
  assert.deepEqual([play.creatives[0].loop, play.creatives[0].overrun, play.creatives[0].endCard.landscape], [undefined, undefined, 'https://example.com/indie-ads/l.jpg']);
  // overrun: false is said, and kept
  assert.equal(validate({ apps: good.apps, creatives: [{ ...video, overrun: false }] }, BASE).creatives[0].overrun, false);
});

test("what the schema says of them is what's read: each bound taken, a step past it not, every anchor", () => {
  const schema = JSON.parse(readFileSync(new URL('../schema/catalogue.schema.json', import.meta.url), 'utf8')), fields = schema.properties.creatives.items.properties, place = schema.$defs.place.properties;
  const kept = (field, value) => field in validate({ apps: good.apps, creatives: [{ id: 'v', app: 'tcb', kind: 'video', secs: 30, src: 'v.mp4', [field]: value }] }, BASE).creatives[0];
  const bounds = (name, { minimum, maximum }, wrap, field) => { for (const [n, ok] of [[minimum, true], [maximum, true], [minimum - 0.01, false], [maximum + 0.01, false]]) assert.equal(kept(field, wrap(n)), ok, `${name}: ${n}`); };
  for (const k of ['width', 'x', 'y']) bounds(`place.${k}`, place[k], n => ({ portrait: { [k]: n } }), 'storeButton');
  for (const anchor of place.anchor.enum) assert.equal(kept('storeButton', { landscape: { anchor } }), true, anchor);
  const pulse = fields.storeButton.properties.pulse.oneOf[1].properties;
  for (const k of ['secs', 'scale']) bounds(`pulse.${k}`, pulse[k], n => ({ pulse: { [k]: n } }), 'storeButton');
  bounds('fade', fields.fade, n => n, 'fade');
  for (const backdrop of fields.backdrop.enum) assert.equal(kept('backdrop', backdrop), true, backdrop);
});

test('the catalogue is asked for with the game that asks, and this release, said in its address, and what it names beside itself is still found', async () => {
  const { createIndieAds } = await import('../core/index.js'), { SDK } = await import('../core/wire.js');
  const body = JSON.stringify({ version: 1, apps: { b: { name: 'B', studio: 't', ios: { id: 2 } } }, creatives: [{ id: 'b-15', app: 'b', kind: 'video', secs: 15, src: 'creatives/b.mp4' }] });
  const asked = async url => { const went = []; await createIndieAds({ host: 'my game', catalogue: url, storage: memory(), cache: false, fetch: async u => { went.push(String(u)); return { ok: true, text: async () => body, headers: { get: () => null } }; } }).catalogue; return went[0]; };
  assert.equal(await asked('https://x.test/ads/catalogue.json'), `https://x.test/ads/catalogue.json?host=my%20game&sdk=${SDK}`);
  assert.equal(await asked('https://x.test/ads/catalogue.json?v=2'), `https://x.test/ads/catalogue.json?v=2&host=my%20game&sdk=${SDK}`);
  // what it names is read against the catalogue's own address, as asked
  const cat = await loadCatalogue({ url: `https://x.test/ads/catalogue.json?host=my%20game&sdk=${SDK}`, fetch: answer(JSON.parse(body)), storage: memory(), keys: KEYS });
  assert.equal(cat.creatives[0].src, 'https://x.test/ads/creatives/b.mp4');
});

test("a game that names no catalogue has the network's, its ingest and its mix; one that names its own has only what it names", async t => {
  const { createIndieAds } = await import('../core/index.js'), { NETWORK } = await import('../core/catalogue.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = async more => {
    const went = new Set(), settle = () => new Promise(ok => setImmediate(ok));
    createIndieAds({ host: 'h', storage: memory(), cache: false, fetch: async u => { went.add(String(u).split('?')[0]); throw new Error('offline'); }, placements: { tile: {} }, ...more }).offered('tile');
    await settle(); t.mock.timers.tick(2500); await settle();   // what's counted is sent two seconds after the last of it (analytics.js)
    return [...went].sort();
  };
  const [list, counts, mix] = ['/catalogue.json', '/e', '/mix'].map(path => NETWORK + path), own = ['https://x.test/e', 'https://x.test/mix'];
  for (const [more, want] of [[{}, [list, counts, mix]], [{ catalogue: [null, good] }, [list, counts, mix]], [{ ingest: null }, [list, mix]], [{ mix: null }, [list, counts]], [{ catalogue: BASE }, [BASE]], [{ catalogue: [list, good] }, [list]], [{ catalogue: good }, []], [{ catalogue: BASE, ingest: own[0], mix: own[1] }, [BASE, ...own]]])
    assert.deepEqual(await asked(more), want);
});

test("the network's page of its games: kept if it's https and ends in a /, and no other", () => {
  const cat = more => validate({ version: 1, more, apps: {}, creatives: [] }).more;
  assert.equal(cat('https://ads.example/games/'), 'https://ads.example/games/');
  for (const bad of ['http://ads.example/games/', 'javascript:alert(1)', 'https://ads.example/ games/', 'https://ads.example', 7, undefined]) assert.equal(cat(bad), null);
});


test('modern endcards validate, resolve cached art and normalize the fixed CTA fade', () => {
  const read = more => validate({ ...good, creatives: [{ ...good.creatives[0], ...more }] }, BASE);
  const cat = read({ endCardMode: 'orientation', endCardSecs: 3, endCardCta: { type: 'custom', image: 'button.png', fade: true, pulse: {} } });
  assert.deepEqual(cat.dropped, []);
  const c = cat.creatives[0];
  assert.equal(c.endCardMode, 'orientation'); assert.equal(c.endCardSecs, 3);
  assert.equal(c.endCardCta.fade, 0.5);
  assert.deepEqual(c.endCardCta.pulse, { maxSize: 105, secs: 1 });
  assert.ok(filesOf(c).some(([field, url]) => field === 'endCardCta.image' && url === 'https://example.com/indie-ads/button.png'));
  assert.equal(read({ endCardCta: { type: 'large', fade: 4, during: false } }).creatives[0].endCardCta.fade, 0.5);
  assert.equal(read({ endCardCta: { type: 'compact', fade: false } }).creatives[0].endCardCta.fade, 0);
  for (const more of [{ endCardSecs: -1 }, { endCardSecs: 31 }, { endCardMode: 'other' }, { endCardCta: { type: 'custom', image: 'http://plain.example/b.png' } }, { endCardCta: { type: 'compact', during: 'yes' } }, { endCardCta: { type: 'large', fade: 6 } }]) {
    const field = Object.keys(more)[0], result = read(more);
    assert.equal(result.creatives.length, 1);
    assert.equal(field in result.creatives[0], false);
    assert.equal(result.dropped.length, 1);
  }
});

test('a catalogue that came empty is asked for again as the game comes back or offers a slot, at most once a minute; one in hand is not', async () => {
  const { createIndieAds } = await import('../core/index.js');
  let clock = 0, asked = 0;
  const offline = async u => { if (String(u).startsWith(BASE)) asked++; throw new Error('offline'); };
  const ads = createIndieAds({ host: 'h', catalogue: BASE, storage: memory(), cache: false, fetch: offline, now: () => clock });
  assert.equal((await ads.catalogue).creatives.length, 0);
  assert.equal(asked, 1);
  assert.equal(ads.refresh(), null, 'not again within the minute');
  clock = 61e3;
  const again = ads.refresh();
  assert.ok(again, 'asked again');
  await again;
  assert.equal(asked, 2);
  assert.equal(ads.offered('p'), null, 'and not again within the minute of that');
  clock = 122e3;
  assert.ok(ads.offered('p'), 'offering a slot asks again too');
  // a catalogue in hand (shipped, or given whole) isn't asked for again
  const shipped = createIndieAds({ host: 'h', catalogue: [BASE, good], storage: memory(), cache: false, fetch: offline, now: () => clock });
  await shipped.catalogue; clock += 61e3;
  assert.equal(shipped.refresh(), null);
  const whole = createIndieAds({ host: 'h', catalogue: { apps: {}, creatives: [] }, storage: memory(), cache: false, fetch: offline, now: () => clock });
  await whole.catalogue; clock += 61e3;
  assert.equal(whole.refresh(), null);
});
