// ---------- the playable's side ----------
// A playable is one HTML file written for an ad network's web view, which hands it a global
// `mraid` (MRAID 2/3, the IAB's standard). Here the player is that web view: `shim` runs
// inside the playable's frame before anything of its own, and stands in for the network.
// So a partner's existing playable drops in unchanged.
//
// The frame is sandboxed with no origin of its own: it can run scripts and nothing else. It
// can't read the host game's page, storage or cookies, and can't open windows or navigate the
// game's page. And it can ask for nothing outside itself (LOCKED, below): no request leaves a
// player's device for anyone a playable's maker chose.
// All it can do is post these to the player (player.js), which decides what they're worth:
//   { houseAds: 'open' }       its install button: the player opens the store, with its own link
//   { houseAds: 'complete' }   it says it's done (mraid.close())
//   { houseAds: 'touch' }      the first touch
//   { houseAds: 'step', name } it got somewhere its maker wants counted (houseAds.step('board2')):
//                              once a showing each, a dozen names at most, for the admin's funnel
//   { houseAds: 'error', message }
// and hear { houseAds: 'viewable', value } and { houseAds: 'volume', value } from it.

export function shim() {
  const listeners = {};
  let viewable = true, volume = 100;
  const tell = (type, more) => parent.postMessage({ houseAds: type, ...more }, '*');
  const fire = (event, ...args) => { for (const f of [...(listeners[event] ?? [])]) try { f(...args); } catch (e) { console.error(e); } };
  const size = () => ({ width: innerWidth, height: innerHeight }), place = () => ({ x: 0, y: 0, ...size() });

  // with no origin, touching storage throws: a playable that remembers something gets a Map
  for (const name of ['localStorage', 'sessionStorage']) {
    try { void window[name].length; } catch {
      const m = new Map();
      Object.defineProperty(window, name, { configurable: true, value: {
        getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); },
        clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; },
      } });
    }
  }

  // Drawn about 60 times a second at most. On a 90 or 120 Hz screen a web view asks for a frame at every refresh, and a playable that
  // draws each one heats the phone for nothing its player can see. Frames between are passed over, so on a 60 Hz screen nothing
  // is. What the playable draws from anything else (a CSS animation, a video, a worker) isn't held to this.
  if (window.requestAnimationFrame) {
    const refresh = window.requestAnimationFrame.bind(window);
    const FRAME = 1000 / 60, EARLY = 2;   // ms: a refresh this little before its time is the one that was meant
    let waiting = new Map(), drawing = new Map(), ids = 0, due = 0, asked = false;
    const ask = () => { if (!asked) { asked = true; refresh(frame); } };
    const frame = now => {
      asked = false;
      if (!waiting.size) return;
      if (now < due - EARLY) { ask(); return; }
      due = now < due || now > due + FRAME ? now + FRAME : due + FRAME;   // kept to the beat, so 90 Hz comes to 60 and not 45; begun again after a stall
      drawing = waiting; waiting = new Map();
      for (const f of drawing.values()) try { f(now); } catch (e) { setTimeout(() => { throw e; }); }   // one that fails doesn't stop the rest, and is still heard of
      drawing.clear();
    };
    window.requestAnimationFrame = f => { waiting.set(++ids, f); ask(); return ids; };
    window.cancelAnimationFrame = id => { waiting.delete(id); drawing.delete(id); };
    if (window.webkitRequestAnimationFrame) { window.webkitRequestAnimationFrame = window.requestAnimationFrame; window.webkitCancelAnimationFrame = window.cancelAnimationFrame; }
  }

  // Drawn at 720p at most: the pixel ratio a playable sizes its canvas by is the one that gives its page a short edge of 720,
  // where the screen's own would give more. The long edge is whatever the page's shape makes it, and nothing moves or changes
  // size: a page is laid out in CSS pixels. Worked out as it's asked for, since the page may have no size yet. A playable that
  // sizes its canvas by something else isn't held to this.
  const ratio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  if (ratio && ratio.configurable) {
    const SHORT_EDGE = 720, own = () => ratio.get ? ratio.get.call(window) : ratio.value;
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true, enumerable: true,
      get: () => { const short = Math.min(innerWidth, innerHeight); return short > 0 ? Math.min(own(), SHORT_EDGE / short) : own(); },
      set: value => { Object.defineProperty(window, 'devicePixelRatio', { configurable: true, enumerable: true, writable: true, value }); },   // as the browser's own: one that's set is what was set
    });
  }

  // Muted when the player says so, whether or not the page listens (few made for other networks do): what it plays through
  // Web Audio passes one gain on its way out, and its audio and video elements are muted as they play.
  const outs = new Map(), playing = new Set(), muted = new Map();   // a gain for each AudioContext; the elements playing; and how they were, while the volume is 0
  if (window.AudioNode) {
    const { connect, disconnect } = AudioNode.prototype;
    const out = node => {
      if (!(node instanceof AudioDestinationNode) || (window.OfflineAudioContext && node.context instanceof OfflineAudioContext)) return node;
      let gain = outs.get(node.context);
      if (!gain) { outs.set(node.context, gain = node.context.createGain()); gain.gain.value = volume ? 1 : 0; connect.call(gain, node); }
      return gain;
    };
    AudioNode.prototype.connect = function (to, ...how) { const made = connect.call(this, out(to), ...how); return to instanceof AudioNode ? to : made; };
    AudioNode.prototype.disconnect = function (to, ...how) { return to === undefined ? disconnect.call(this) : disconnect.call(this, out(to), ...how); };
  }
  const quiet = el => { if (!muted.has(el)) muted.set(el, el.muted); el.muted = true; };
  const asItWas = el => { if (muted.has(el)) el.muted = muted.get(el); muted.delete(el); };
  const heardFrom = el => {
    if (!playing.has(el)) { playing.add(el); el.addEventListener('pause', () => { playing.delete(el); asItWas(el); }, { once: true }); }   // at its end too: one made for each sound isn't held
    if (!volume) quiet(el);
  };
  if (window.HTMLMediaElement) {
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () { heardFrom(this); return play.call(this); };
    addEventListener('play', e => heardFrom(e.target), true);   // one that starts by itself
  }
  const hush = () => { for (const gain of outs.values()) gain.gain.value = volume ? 1 : 0; playing.forEach(volume ? asItWas : quiet); };

  window.mraid = {
    getVersion: () => '3.0', getState: () => 'default', isViewable: () => viewable, getPlacementType: () => 'interstitial',
    // 'ready' is said to each who asks, once: firing it to all for every one who asked started a playable with two listeners twice
    addEventListener(event, f) { (listeners[event] ??= []).push(f); if (event === 'ready') setTimeout(() => { if (listeners.ready.includes(f)) try { f(); } catch (e) { console.error(e); } }); },
    removeEventListener(event, f) { listeners[event] = (listeners[event] ?? []).filter(g => g !== f); },
    open: url => tell('open', { url: String(url ?? '') }),
    close: () => tell('complete'), unload: () => tell('complete'),
    useCustomClose() {}, expand() {}, resize() {}, setOrientationProperties() {}, setExpandProperties() {}, setResizeProperties() {},
    getOrientationProperties: () => ({ allowOrientationChange: false, forceOrientation: 'none' }),
    getExpandProperties: () => ({ ...size(), useCustomClose: true, isModal: true }),
    supports: () => false, getMaxSize: size, getScreenSize: size, getCurrentPosition: place, getDefaultPosition: place,
    getAudioVolume: () => volume, getCurrentAppOrientation: () => ({ orientation: innerWidth > innerHeight ? 'landscape' : 'portrait', locked: true }),
  };
  // not MRAID's: this network's own, for a playable written for it. `window.houseAds?.step('board2')` elsewhere does nothing
  window.houseAds = { step: name => tell('step', { name: String(name) }) };
  // the other networks' install calls, for a playable built for one of them
  window.install = () => tell('open');                                   // Mintegral
  window.FbPlayableAd = { onCTAClick: () => tell('open') };              // Meta
  window.ExitApi = { exit: () => tell('open') };                         // Google Ads

  addEventListener('message', e => {
    if (e.source !== parent) return;
    const { houseAds: type, value } = e.data ?? {};
    if (type === 'viewable' && value !== viewable) { viewable = value; fire('viewableChange', viewable); }
    if (type === 'volume') { volume = value; hush(); fire('audioVolumeChange', volume); }
  });
  addEventListener('pointerdown', () => tell('touch'), { once: true, capture: true });
  addEventListener('error', e => tell('error', { message: String(e.message) }));
  addEventListener('unhandledrejection', e => tell('error', { message: String(e.reason) }));
}

// What a playable's page may load: what's written into it (inline, data: and blob:), and nothing fetched. MRAID asks
// no such thing, and a playable made for another network may reach for a font or call home: here that fails, as it
// would with no signal, so that showing an ad tells nobody but this network that it was shown. The policy goes in
// ahead of everything of the page's own, which is the only place a page's policy holds for all of it. What it can't
// stop is the frame sending itself to another address: the player sees that and takes the frame away (player.js).
export const LOCKED = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' data: blob:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src data: blob:; worker-src data: blob:; child-src data: blob:; form-action 'none'; base-uri 'none'";

// The playable's HTML with that policy and the shim in it, ahead of its own scripts, and the network's
// mraid.js tag (there is no such file here) out.
export function withShim(html) {
  const tag = `<meta http-equiv="Content-Security-Policy" content="${LOCKED}"><script>(${shim})()</script>`;
  const out = html.replace(/<script\b[^>]*\bsrc=["'][^"']*mraid\.js["'][^>]*>\s*<\/script>/gi, '');
  for (const after of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype[^>]*>/i]) {
    const m = out.match(after);
    if (m) return out.slice(0, m.index + m[0].length) + tag + out.slice(m.index + m[0].length);
  }
  return tag + out;
}
