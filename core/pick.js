// ---------- which creative, for this placement, now ----------
// Pure: everything it needs is passed in, so the rules are tested in Node (test/pick.test.mjs).
//
// Nothing at all once the player has been shown `perDay` house ads in 24 h (exchange.js).
// Otherwise a creative is out if any of these says so, in this order:
//   1. out of its dates, or for the other  5. shown `capPerDay` times in 24 h
//      platform (`os`)
//   2. it advertises the host itself       6. not ready to play (`ready(creative)`: the cache's word)
//   3. rated above the host; or not one    7. longer than the placement takes (`maxSecs`: but a video marked `overrun`, or one
//                                              that may be left by then, `skipFrom`), or not a kind it takes; or for an
//                                              interstitial, not to be left before a later second than the game's (`minSecs`)
//      for a player under 13, who is one   8. the one shown last, if there's another
//   4. its game is resting: shown too often with no store tap (history.js)
// Of those left, one by chance (chances): a studio first, every studio as likely as every other however many games and
// ads it has; then one of its games, by its part of the studio; then one of that game's ads, by its weight against the
// game's others. A game is lifted by its bid where the player is, by `boost[app]` where the exchange says it's owed
// showings (exchange.js), and × OWN_BOOST in a game of its own studio; and a video of the wrong shape for the screen
// counts × WRONG_SHAPE (it plays letterboxed: worse, but not nothing; one marked `aspectOnly` isn't shown at all).
//
// `among`, a set of games: only theirs (index.js show(), for a host that decides the order itself), and
// under every rule above: being owed lifts no cap and ends no rest.
//
// `test`, a developer trying the ads out, drops the rules about this player and this host: 2, 4, 5,
// `perDay` and a creative's own `hosts`. So the host's own ads play too, on a device that has every game. And it sees
// every kind there is, not mostly the commonest: a kind first, a video and a playable as likely as each other, and then
// by chance within it; and one of each kind is among those downloaded ahead (`wanted`).
import { studioOf } from './catalogue.js';

export const DAY = 864e5;

const OWN_BOOST = 2, WRONG_SHAPE = 0.5, CAP_PER_DAY = 2;
const CHILD = 13;
export const isChild = age => age != null && age < CHILD;   // by the game's own word: only games fit for one, and no way out to the web
export const ageOf = rating => parseInt(rating, 10) || 0;   // '9+' → 9; none → 0, fit for anyone

// a showing counts against the cap for a day
export const recent = (times, now) => (times ?? []).filter(t => now - t < DAY);
// how many house ads this player has been shown in 24 h, of every creative
export const shownToday = (history, now) => Object.values(history?.shown ?? {}).reduce((n, times) => n + recent(times, now).length, 0);
// a game whose ads this player has been shown too often with no store tap: not shown them until `until`
export const resting = (history, app, now) => (history?.apps?.[app]?.until ?? 0) > now;

// The apps this player may be shown at all: rules 2–4.
function appOk(app, { host, rating, age, history, now, test = false }) {
  if (!app || (!test && app.id === host)) return false;
  if (rating != null && ageOf(app.rating) > ageOf(rating)) return false;
  if (isChild(age) && !app.under13) return false;
  return test || !resting(history, app.id, now);
}

// The least time a placement holds a player to an ad, in seconds: the game's to say (`minSecs`). An interstitial's
// was `skipAfter` before 0.6.3, still read, and is SKIP_SECS where neither is said; never more than SKIP_MOST, which
// is as long as Google Play lets a full-screen ad go unclosable. A rewarded ad's is null where the game says none: its
// creative's own time rules then (player.js). A `skipAfter` of OLD_SKIP_SECS is read as unsaid: it was the Unity, Android
// and iOS placements' own default before 0.7.6, there in every placement whose game never said a time (0.7.6 on, a game
// that wants 5 s says `minSecs: 5`).
export const SKIP_SECS = 10, SKIP_MOST = 15, OLD_SKIP_SECS = 5;
// When an interstitial's video shows Skip, for a placement that holds the player `least` seconds: at that time, and SKIP_BY in at the
// latest. Skip takes the video to its end, where ✕ is HOLD_SECS later: so the way out is never later than SKIP_MOST.
export const HOLD_SECS = 3, SKIP_BY = SKIP_MOST - HOLD_SECS;
export const skipAtOf = least => Math.min(SKIP_BY, Math.max(0, least));
// Two times within SLACK seconds are the same time: a creative that may be left at 10 fits a 10 s slot, however either was rounded on its way here.
export const SLACK = 0.05;
const secsOr = (v, otherwise) => Number.isFinite(v) && v >= 0 ? v : otherwise;
// The time the game's code says for a placement, or null where it says none
export const leastOwn = (placement = {}) => secsOr(placement.minSecs, placement.format === 'interstitial' && placement.skipAfter !== OLD_SKIP_SECS ? secsOr(placement.skipAfter, null) : null);
export const leastOf = (placement = {}) => { const own = leastOwn(placement); return placement.format === 'interstitial' ? Math.min(SKIP_MOST, own ?? SKIP_SECS) : own; };

// cut for the other shape of screen than the one it would be shown on; one that says no shape, or a screen that says none, never is
const wrongShape = (c, aspect) => !!c.aspect && !!aspect && c.aspect !== aspect;

export function eligible({ catalogue, host, placement = {}, rating, age, history, lang = null, now = Date.now(), ready = () => true, test = false, perDay = null, among = null, aspect = null, os = null }) {
  if (!test && perDay != null && shownToday(history, now) >= perDay) return [];
  const least = placement.format === 'interstitial' ? leastOf(placement) : null;
  return catalogue.creatives.filter(c => {
    const app = catalogue.apps[c.app];
    if (among && !among.has(c.app)) return false;
    if ((c.from && now < Date.parse(c.from)) || (c.to && now >= Date.parse(c.to))) return false;
    if (c.os && os && c.os !== os) return false;   // for one platform alone: 'ios' or 'android' (0.6.18 on; the server gives a release before none of these)
    if (!appOk(app, { host, rating, age, history, now, test })) return false;
    if (!test && c.hosts && !c.hosts.includes(host)) return false;
    if (c.langs && lang && !c.langs.some(l => String(l).toLowerCase().split('-')[0] === lang.toLowerCase().split('-')[0])) return false;   // a creative with words in it, for those who read them
    if (rating != null && c.rating && ageOf(c.rating) > ageOf(rating)) return false;
    if (!test && recent(history?.shown?.[c.id], now).length >= (c.capPerDay ?? CAP_PER_DAY)) return false;
    if (!ready(c)) return false;
    if (placement.kinds && !placement.kinds.includes(c.kind)) return false;
    // cut for one shape of screen, and its studio would have it shown on no other (`aspectOnly`): without that, the wrong shape only halves its weight
    if (c.aspectOnly && wrongShape(c, aspect)) return false;
    // an interstitial's time is the game's to say: a creative that mustn't be left before a later second than that isn't shown there
    if (c.skipFrom != null && least != null && c.skipFrom > least + SLACK) return false;
    // longer than the placement takes: unless it says it may be left by then (`skipFrom`), or may run on past it (`overrun`, a video's alone)
    return !(placement.maxSecs && c.secs > placement.maxSecs + SLACK && !c.overrun && !(c.skipFrom != null && c.skipFrom <= placement.maxSecs + SLACK));
  });
}

const weighted = (list, weightOf, rand) => {
  let at = rand() * list.reduce((sum, x) => sum + weightOf(x), 0);
  for (const x of list) if ((at -= weightOf(x)) < 0) return x;
  return list[list.length - 1];   // by index: the oldest web views a game of ours runs on have no at()
};
// What the server says of a game and an ad, from 0.8.1 (a catalogue that doesn't say is taken as alike): a game's `part`
// of its studio (its studio's games together 1) and its `bid` where the player is (both checked as the catalogue is read);
// an ad's `inGame`, its own weight against its game's others. An ad's `weight` is what releases before read, all of that
// in one number, which can't be taken apart again: it stands for `inGame` where a catalogue has none, as in a build's own copy.
const inGame = c => c.inGame ?? c.weight ?? 1;
const shapeOf = (c, aspect) => wrongShape(c, aspect) ? WRONG_SHAPE : 1;

// How likely each of `games` (ids) is, as a game is drawn: its studio as likely as any other, shared by its games here
// by their parts, and lifted by its bid, by `boost` where the exchange says it's owed showings, and × OWN_BOOST in a game
// of its own studio. Map game → a number.
function gameChances(games, { catalogue, host, boost }) {
  const mine = studioOf(catalogue, host), studio = new Map(games.map(app => [app, studioOf(catalogue, app)])), parts = new Map();
  const part = app => catalogue.apps[app]?.part ?? 1;
  for (const app of games) parts.set(studio.get(app), (parts.get(studio.get(app)) ?? 0) + part(app));
  return new Map(games.map(app => { const of = parts.get(studio.get(app)); return [app, of > 0 ? part(app) / of * (catalogue.apps[app]?.bid ?? 1) * (studio.get(app) === mine ? OWN_BOOST : 1) * (boost?.[app] ?? 1) : 0]; }));
}

// Each of `list`'s chance, as pick() draws it: Map creative → a number, by which it's drawn. A studio's part is shared
// by its games here, a game's by its ads here: one this player or placement can't be shown leaves its part to the rest.
function chances(list, o) {
  const games = new Map();   // a game's ads here, and their weights together
  for (const c of list) { const g = games.get(c.app) ?? games.set(c.app, { ads: [], sum: 0 }).get(c.app); g.ads.push(c); g.sum += inGame(c); }
  const game = gameChances([...games.keys()].filter(app => games.get(app).sum > 0), o), out = new Map();
  for (const [app, g] of games) for (const c of g.ads) out.set(c, (game.get(app) ?? 0) * inGame(c) * shapeOf(c, o.aspect) / (g.sum || 1));
  if (!o.test) return out;
  // a developer's test: each kind's together 1, so each is as likely; a kind that comes to nothing, nothing, rather than 0 / 0
  const kinds = {};
  for (const [c, n] of out) kinds[c.kind] = (kinds[c.kind] ?? 0) + n;
  for (const [c, n] of out) out.set(c, kinds[c.kind] > 0 ? n / kinds[c.kind] : 0);
  return out;
}

// One of them, by chance; `rand` is Math.random's shape. null when there's nothing to show.
export function pick(o) {
  let list = eligible(o);
  if (list.length > 1) list = list.filter(c => c.id !== o.history?.last);
  if (!list.length) return null;
  const chance = chances(list, o);
  return weighted(list, c => chance.get(c), o.rand ?? Math.random);
}

// The `keep` creatives to have downloaded and ready, most wanted first: each placement's first (so none is left with
// nothing it can show), then the rest. `placements` is the host's { name: { maxSecs, kinds } }; the rest as for eligible().
// In an order drawn by chance, once for this player (`history.seed`): each ad as likely to come early as it is to be
// shown, and in the same order session after session while what can be shown stays the same, so nothing is downloaded
// again and again. Ranked by chance alone, every player would have the same few, and a studio's many ads, each a small
// chance, would come last. A weighted draw without putting back: each ad's key is a number of its own (of the seed and
// its id) to the power of one over its chance, highest first (Efraimidis and Spirakis).
export function wanted({ placements = {}, keep = 3, ...o }) {
  const seed = o.history?.seed ?? 0, logs = new Map(), best = new Map(), firsts = [];
  const log = c => logs.get(c) ?? logs.set(c, Math.log(unit(`${seed}|${c.id}`))).get(c);
  const byKey = (list, chanceOf) => list.map(c => [c, chanceOf(c) > 0 ? log(c) / chanceOf(c) : -Infinity]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const each = Object.values(placements);
  for (const placement of each.length ? each : [{}]) {
    const list = eligible({ ...o, placement }), chance = chances(list, o);
    for (const c of list) best.set(c, Math.max(best.get(c) ?? 0, chance.get(c)));
    if (list.length) firsts.push(byKey(list, c => chance.get(c))[0]);
  }
  const all = byKey([...best.keys()], c => best.get(c));
  const out = new Set(firsts);
  if (o.test) for (const kind of new Set(all.map(c => c.kind))) out.add(all.find(c => c.kind === kind));   // a developer's test: each kind ready to see
  const first = out.size;   // never cut: in a test with more placements than `keep`, a kind left out would never be seen
  for (const c of all) out.add(c);
  return [...out].slice(0, o.test ? Math.max(keep, first) : keep);
}
// A number in (0, 1) of a string, the same each time: FNV-1a, then mixed (MurmurHash3's last step), so strings that differ
// only at the end (a game's ads, a1 and a2) aren't numbers near each other
function unit(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h ^= h >>> 16;
  return ((h >>> 0) + 0.5) / 2 ** 32;
}

// With nothing to play, a game to put on the still card: any the player may be shown, whatever
// its creatives' caps and whether or not their files are here (not one resting). null when there is none.
export function cardFor({ catalogue, host, rating, age, history, now = Date.now(), rand = Math.random, test = false }) {
  const apps = Object.values(catalogue.apps).filter(a => appOk(a, { host, rating, age, history, now, test }));
  if (!apps.length) return null;
  const chance = gameChances(apps.map(a => a.id), { catalogue, host });   // as pick() draws a game
  const app = weighted(apps, a => chance.get(a.id), rand).id;
  return { id: `${app}-card`, app, kind: 'card' };
}
