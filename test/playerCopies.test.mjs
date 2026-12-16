import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// tools/build-player.mjs writes the one player page twice: for the Unity package (which the native Android SDK copies
// as it builds) and for the native iOS SDK, whose files a game drags in. `node tools/build-player.mjs --check` says
// whether they're stale; this, without esbuild, that they're the same page.
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test("the iOS SDK's player is the Unity package's", () => {
  assert.equal(read('ios/IndieAds/IndieAdsPlayer.html'), read('unity/Runtime/Resources/IndieAdsPlayer.html'), 'run node tools/build-player.mjs');
});

test("the Editor checks the network's catalogue with the player's own keys", async () => {
  const { NETWORK_KEYS } = await import('../core/catalogue.js');
  const cs = read('unity/Runtime/IndieAdsSignature.cs');
  assert.deepEqual([.../NetworkKeys = \{([^}]*)\}/.exec(cs)?.[1].matchAll(/"([^"]+)"/g) ?? []].map(m => m[1]), NETWORK_KEYS, 'IndieAdsSignature.NetworkKeys');
});

test("every native SDK has the network's own addresses, as the player does", async () => {
  const { NETWORK } = await import('../core/catalogue.js');
  for (const [file, said] of [['unity/Runtime/IndieAds.cs', /const string Network = "([^"]+)"/], ['android/indieads/src/main/java/com/indieadnetwork/sdk/IndieAdsConfig.java', /String NETWORK = "([^"]+)"/], ['ios/IndieAds/IndieAds.m', /kNetwork = @"([^"]+)"/]]) {
    const text = read(file);
    assert.equal(said.exec(text)?.[1], NETWORK, file);
    for (const path of ['/catalogue.json', '/e', '/mix']) assert.ok(text.includes(`"${path}"`), `${file}: ${path}`);
  }
});
