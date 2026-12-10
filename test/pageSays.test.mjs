import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageSays } from '../playable-kit/tools/page-says.js';

test("what a playable's page says: the form's Finish early and Keep playing start as its house-ads tag asks, within what its code does", async () => {
  const head = s => `<html><head><meta charset="utf-8"><meta name="house-ads" content='${JSON.stringify(s)}'></head><body><script>`;
  const closes = 'mraid && mraid.close();', pauses = "mraid.addEventListener('viewableChange', f);";
  const says = html => { const { finishEarly, keepPlaying, secs } = pageSays(html); return { finishEarly, keepPlaying, secs }; };
  // both said, and the code there for each
  assert.deepEqual(says(head({ secs: 60, finishEarly: true, keepPlaying: true }) + closes + pauses), { finishEarly: true, keepPlaying: true, secs: 60 });
  // Finish early must be asked for: a page made for another network closes on its own ✕, and that isn't an ending
  assert.deepEqual(says('<html>' + closes + pauses), { finishEarly: false, keepPlaying: true, secs: undefined }, 'no tag: never early, played on if it pauses');
  assert.equal(says(head({ secs: 30 }) + closes).finishEarly, false, 'a tag that doesn\'t ask');
  assert.equal(says(head({ finishEarly: true }) + pauses).finishEarly, false, 'asked for, but nothing in it closes');
  // Keep playing needs no asking, only a page that stands still when told; and the tag may say not
  assert.equal(says(head({ keepPlaying: true }) + closes).keepPlaying, false, 'it never listens for viewableChange');
  assert.equal(says(head({ keepPlaying: false }) + pauses).keepPlaying, false, 'the tag says not');
  // secs only as the form may take it
  assert.equal(says(head({ secs: 90 })).secs, undefined);
  assert.equal(says(head({ secs: '60' })).secs, undefined);
  // the tag as the kit escapes it, and one that can't be read
  assert.equal(says(`<meta name="house-ads" content='{"keepPlaying":true,"x":"it&#39;s &amp; that"}'>` + pauses).keepPlaying, true);
  assert.match(pageSays(`<meta name="house-ads" content='{keepPlaying}'>`).error, /isn’t JSON/);
  assert.deepEqual([pageSays(closes).closes, pageSays(closes).pauses, pageSays(pauses).closes, pageSays(pauses).pauses], [true, false, false, true], 'what the code can bear out, which the Worker holds a ticked box to');
  assert.equal(pageSays('<html></html>').said, null);
  const t0 = Date.now(); pageSays(`<meta name="house-ads" content='{`.repeat(20000) + 'x'.repeat(2e6));
  assert.ok(Date.now() - t0 < 1000, 'a page of tags never closed is read once, not once for each');
});

test('a page with a store button of its own (what an own end card needs): mraid.open() by name, or through a helper, to a store', () => {
  const opens = html => pageSays(html).opens;
  assert.equal(opens('mraid.open("https://apps.apple.com/app/id1")'), true);
  assert.equal(opens('window.mraid && mraid.open(url)'), true);
  const helper = "const STORE_URLS = { ios: 'https://apps.apple.com/app/id1', android: 'https://play.google.com/store/apps/details?id=a.b' };\n"
    + 'const mraid = () => window.mraid;\nfunction install() { const m = mraid(); if (m) { m.open(isIOS() ? STORE_URLS.ios : STORE_URLS.android); } }';
  assert.equal(opens(helper), true, 'm.open(STORE_URLS.ios), where m is mraid');
  assert.equal(opens(helper.replace('m.open(isIOS() ? STORE_URLS.ios : STORE_URLS.android)', 'm.close()')), false, 'a store named, but never opened');
  assert.equal(opens("const url = 'https://apps.apple.com/app/id1'; window.open(url); // no mraid here"), false, 'window.open, and no mraid');
  assert.equal(opens("mraid.close(); window.open('https://apps.apple.com/app/id1')"), false, "window.open isn't the player's way to the store");
  assert.equal(opens("mraid.close(); xhr.open('GET', 'assets.bin'); // https://apps.apple.com"), false, "an XHR's open isn't a store's");
  assert.equal(opens('// opens the store itself with mraid.open.\nmraid.close()'), false, 'said in a comment, never called');
  assert.equal(opens('window.ExitApi && window.ExitApi.exit();'), true, "Google's install call, which the player answers as mraid.open (core/mraidShim.js)");
  assert.equal(opens('FbPlayableAd.onCTAClick()'), true, "Meta's");
});
