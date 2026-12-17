# The Indie Ad Network SDK in a Unity game

The Unity package of [Indie Ad Network](https://indieadnetwork.com): cross-promotion for indie games, where your game shows other indie games' rewarded and interstitial ads (videos and MRAID playables) and theirs show yours, one impression for one. To join, sign up at [indieadnetwork.com](https://indieadnetwork.com/#signup); [How it works](https://indieadnetwork.com/how-it-works) says what it is.

The package's player (`core/`, as one page: `Runtime/Resources/IndieAdsPlayer.html`) in the package's own web view, with a say in how its ads are mixed with a paid network's.

## Set up

Add the package by its git URL. In Unity: Window → Package Manager → **+** → *Add package from git URL…*, and paste:

```
https://github.com/Indie-Ad-Network/sdk.git?path=/unity#v0.7.9
```

What follows the `#` is the release (`CHANGELOG.md` has each): it's how a game stays on the version it was tested with. If the Android build is minified, keep the web view's Java side, which is reached by name: `-keep class com.indieadnetwork.sdk.** { *; }` in `proguard-user.txt`. The package never asks what else is on a device, so nothing is added to the Android manifest's `<queries>` or to `Info.plist`.

The catalogue comes from the server, and the last copy fetched is kept for a player who is offline. A first run that can't reach it asks again as the game comes back to the front or offers an ad, at most once a minute.

## Use

```csharp
IndieAds.Init(new IndieAdsConfig {
    host = "mygame",
    language = () => MyGame.LanguageCode,           // if the game has a language setting; left out, the device's
    placements = new[] {
        new IndieAdPlacement { id = "FreeCoins" },
        new IndieAdPlacement { id = "Loading", format = IndieAdFormat.Interstitial },
    },
});

// each ad: the network's if it's its turn, and the callback always comes
IndieAds.ShowIfWanted("FreeCoins", result => {
    if (result.granted) { /* the reward */ }
    else if (!result.shown) { /* not the network's turn, or nothing appeared: the paid network's */ }
});
```

Nothing rated above the game's age rating in the dashboard is shown in it; `rating = "4+"` is for a game that wants to be stricter. There are no addresses to set (0.7.7): the network's are built in. `ingestUrl = ""` counts nothing, and `reportUrl` can then say where a test showing's reports go (`"https://indieadnetwork.com/flag"`).

`ShowIfWanted` (0.7.1) is the whole of a slot: it decides whose turn it is, shows the network's ad on its turn, and calls back exactly once whatever happens, so there's one place to fall back to the paid network. The turn is the network's when a game your studio owes showings has an ad ready (theirs is shown), else by the share, rolled once. Declined, the callback comes before `ShowIfWanted` returns. `result.via` is `"house"` when the network's ad was shown.

A game that decides for itself (a waterfall of networks, say) asks and shows in two steps, as before 0.7.1:

```csharp
if (IndieAds.Wants("FreeCoins")) {   // rolls the share: once per ad
    bool showing = IndieAds.Show("FreeCoins", result => {
        if (!result.shown) { /* nothing appeared: the paid network's after all */ }
        else if (result.granted) { /* the reward */ }
    });
    if (!showing) { /* the paid network's: no callback will come */ }
} else { /* the paid network's */ }
```

`IndieAds.Demand(placement)` is `{ share, available, owed }`, always to hand (the page sends it whenever it may have changed): `available` is how many creatives this player could be shown there now, and `share` what the network asks of that placement's slots (the game's share, or the placement's own), 0 when nothing is available, or when the player has had the game's `perDay` of house ads today or every game left is resting (the root README's exchange). `Wants` rolls it; `owed` is how many of those games your studio owes showings, which `ShowIfWanted` gives the slot to first. The share is the catalogue's `exchange` (`core/exchange.js`), or, from the network's server (`mixUrl`), the ingest's count of what's owed between studios.

`IndieAds.OnEvent` hears every event of the player, for the game's own analytics.

## Consent

In the UK and the EEA the law asks for a player's agreement before anything is kept on their device for advertising ([the SDK's README](../README.md#consent) has what, and what to set up in a consent platform). Say what was answered:

```csharp
IndieAds.Init(new IndieAdsConfig { …, consent = IndieAds.CmpConsent() ?? false });

// and when the answer changes (the platform's dialog answered, or changed in your settings):
IndieAds.SetConsent(IndieAds.CmpConsent() ?? false);
```

`IndieAds.CmpConsent()` reads what the game's consent platform has kept (Google's User Messaging Platform, or any other on the IAB's framework): `true` where the player agreed or needn't be asked, `false`, or `null` where no platform has said, as in the Editor. A game with no platform passes its own dialog's answer. Without consent nothing is kept on the device: ads stream, and what's been shown is remembered only until the game closes (the web view is kept between ads for it, whatever `keepWebView` says). `consent` is true unless said, so a game with players in the UK or the EEA must say, and at `Init`: a page made before the answer has already kept things.

`IndieAds.OnShown` and `IndieAds.OnHidden` say an ad is on screen and has gone, whoever showed it: a game pauses its music and sound on the one and resumes them on the other, once, rather than in every place that calls `Show`. The ad plays in a web view over the game, which keeps running under it (no other activity or window takes the app's place, as a paid network's ad does), so nothing else quiets the game, or stops it drawing. `OnHidden` comes before `Show`'s `done`, and only for an ad that appeared. `IndieAds.Offered(placement)` when a placement's button is put in front of the player.

**Consider drawing less while an ad is up.** A playable is a game of its own: with yours still drawing under it, the phone draws two at once, and a phone kept busy gets warm and slows down. The SDK never changes the game's frame rate, and these two events are the place to do it:

```csharp
using UnityEngine.Rendering;

// a device only: in the Editor the stand-in ad is drawn by Unity itself
IndieAds.OnShown += () => { if (!Application.isEditor) OnDemandRendering.renderFrameInterval = 30; };   // one frame in 30 is drawn
IndieAds.OnHidden += () => OnDemandRendering.renderFrameInterval = 1;                                   // every frame again
```

`renderFrameInterval` is how often a frame is drawn, and nothing else: scripts go on, and `targetFrameRate` stays as it is. Lowering `targetFrameRate` instead slows the whole game loop, the SDK's callbacks with it. A coroutine waiting on `WaitForEndOfFrame` waits for a frame that's drawn.

## The ad a game was installed from

For a game that unlocks something for players who came from one of its ads (a creative's campaign, the admin's Campaign box; [the SDK's README](../README.md#the-ad-a-game-was-installed-from) has the whole of it):

```csharp
IndieAds.GetInstallCampaign(campaign => { if (campaign == "starter50") ShowStarterOffer(); });   // after Init
```

`done` is called once, on the main thread, with the campaign or `null`. Android only: Google Play is asked which store link the game was installed from, which it keeps for 90 days. `null` on iOS, in the Editor, before `Init`, after those days, and for an install not from one of the network's ads. Nothing is kept or sent.

Play must be visible to the game (Android 11 on). A game that sells anything through Google Play already sees it; one that doesn't adds this to its `Assets/Plugins/Android/AndroidManifest.xml`, inside `<manifest>`:

```xml
<queries><package android:name="com.android.vending" /></queries>
```

## Session lifecycle

Call `IndieAds.Shutdown()` on Unity's main thread when a player logs out, opts out of ads, or before initializing a different player/profile. It hides and disposes the ad and More games web views, dismisses this session's iOS App Store sheet, removes the store banner and restores the game's sleep timeout. An outstanding `Show` completes once with `granted = false`; `shown` says whether the ad had appeared. For an ad that appeared, `OnHidden` comes before the completion callback. With no active ad, neither is called.

Shutdown is safe to repeat. `IsInitialised` and `IsShowing` become false before callbacks; a callback may call `Init` for the next session. `Init` otherwise keeps its existing behavior: another call while initialized is ignored. Event subscriptions survive shutdown, so owners still unsubscribe when destroyed. Destroying the SDK's GameObject also cleans up its session.

Shutdown does not erase persistent storage or change storage consent. Use `SetConsent` for that choice; a store opened outside the game cannot be closed by the SDK. Invalidate the game's pending reward/account ownership before shutdown, since its completion callback runs synchronously.

## The web view

`NativeWebView` is the system's own web view laid over the game (WKWebView on iOS, `android.webkit.WebView` on Android; `Runtime/Plugins/`), with no third-party plugin between. The ads play in it, and it's plain enough for a game's other pages:

```csharp
NativeWebView view = NativeWebView.Create();            // null in the Editor and on other platforms
view.PageFinished += url => view.SetVisible(true);
view.PageFailed += (code, message) => { /* a network error (negative), or an HTTP status of 400 or more */ };
view.SetFrame(NativeWebView.UnitRectOf(panelRectTransform));   // fractions of the screen; left alone, it's all of it
view.LoadUrl("https://example.com/help");
// SetAlpha, Stop, Evaluate(javascript), MessageReceived (the page's window.nativeWebView.postMessage(string)), Dispose
```

A game with a web view it would rather the ads used gives it as `IndieAdsConfig.createWebView` (`IIndieAdsWebView`).

## What to know

For the ads themselves, see [Creatives](../CREATIVES.md) and the [playable kit](../playable-kit/README.md); for the catalogue, placements and events, [the SDK](../README.md).

- **The player speaks the player's language** (`strings/README.md` has the list). `language` wants only what the game knows: "es" on a phone set to es-MX becomes Latin America's Spanish by itself. The reward's words (`IndieAdPlacement.reward`) are the game's own, so the game translates those.

- **The web view is kept between ads** (it costs tens of MB), so an ad starts at once. It's put away when the system says memory is low (`Application.lowMemory`), or if the system takes it, and made again a few seconds later (longer each time it happens again), or as the game comes back if that's where it was taken: back at the front, a page that doesn't answer within 4 seconds is taken for lost too. With an ad up it has 10 seconds, and if it doesn't answer, or the system says it's gone, the ad ends (`shown` if it had started, never `granted`) and `OnEvent` hears `fail`, with `why` `unanswered` or `lost`: an ad's page the system emptied while the player was away can't close itself, and the game would otherwise wait on it for good. While it's away `Demand` is nothing and `Wants` is false, so the slot is the paid network's rather than an ad that would wait for the web view. `keepWebView = false` puts it away whenever it's idle instead, and makes it again at `Show`, which on a slow phone can be seconds before the ad appears. Without the player's consent it's always kept: it's the only record of what's been shown.
- **The game isn't paused for you.** The ad is a view over the game, which goes on running under it: pause, and quiet, your own game from `Show` until its callback.
- **An ad that hasn't started in `showTimeout` seconds (6) is given up**: the callback gets `shown == false`.
- **A playable can't speak for the page.** It runs in a sandboxed frame, and though a frame can reach `postMessage` on Android, the game acts only on messages carrying a key made for each page and given to the page alone; on iOS only the page's own frame is heard at all.
- **A "More games" button of your own**: `IndieAds.ShowMoreGames()` opens the network's page of the games yours shows the ads of (the page an ad's ⓘ leads to) in the device's browser; `IndieAds.ShowMoreGames(IndieAdsOpenIn.Game)` opens it in a web view over your game, which the page's own ✕ (or the back button) closes. `IndieAds.GetMoreGamesURL()` is the address alone, to open your own way. All three have nothing until the catalogue is in, a moment after `Init`, and for a player you've said is under 13 (`age`): show the button when `GetMoreGamesURL()` isn't null.
- **In the Editor there is no web view, so a stand-in plays** (0.6.3 on; `Runtime/EditorAds.cs`). In Play mode `Show` answers true and an ad goes up over the Game view: one of the catalogue's videos, the real file, played by Unity's own VideoPlayer, shown as its creative asks (its end card's art, where its store button sits and the picture of it, a pulse, a card of its own, a fade, a loop, when a tap opens the store), with the countdown, the close and the store button drawn by the stand-in. `Demand`, `Wants`, the callbacks, `OnShown`/`OnHidden` and `OnEvent` come as on a phone, so a game's own code can be tried. Two buttons under its label are for testing: the ad's end now, and "nothing was shown". Opt-in endcard settings also select large or compact actions, their fixed 0.5-second fade, matching-orientation art and the unified countdown/Skip/close control with its minimum ending time. It is not the player: no playables, no blur behind a video that doesn't fill the screen, no WebP pictures (Unity reads JPEG and PNG), no caps, resting or languages, the share is the catalogue's with nothing owed, and nothing is sent to the ingest. With no video that fits, a rewarded placement gets a card that counts down and an interstitial shows nothing. The game's own controls under it still take clicks, as they don't on a device. It needs the Video, IMGUI and UnityWebRequest modules (Image Conversion for pictures), which a new project has; without them the Editor is as before, `Show` false. Nothing of it is in a build.
- **The Editor checks your settings as a device takes them.** In Play mode the stand-in reads the catalogue as a phone does: the server's only over https and signed with the network's key, built into the package (there's nothing to set); else the one shipped. What a device would do differently from what you meant is in the Console as `[IndieAds] Editor check:`, an error where a release build would show fewer ads or none (a catalogue that isn't signed by the network, a `host` the catalogue or the mix doesn't know, an address that isn't https), a warning where it would count or check less (no `ingestUrl`, `test` on). With nothing to say, it says so in one line. A game with errors there will have the same problem on a phone.
- **Trying the ads out**: `IndieAdsConfig.test`, or `IndieAds.SetTest(true)` from a debug menu, plays the game's own ads too, games that are resting, and past a creative's daily cap. Nothing it shows is sent to the ingest, so it never counts in what studios owe each other. Never turn it on in a player's game.
- After a change to `core/` or `web/`: `node tools/build-player.mjs`, and commit the page it writes.

The device overlay embeds Cairo Black for AD, info and timer text. The build
step reads core/fonts/Cairo-Black.ttf and generates core/controlFont.js for offline
web playback. The package includes the font's license in Cairo-OFL.txt.
