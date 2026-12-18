# Changelog

Every release of the Indie Ad Network SDK (called house-ads until 0.5.0, and HouseAds in its code until 0.6.0): the whole repository, not only the Unity package. What the network's server does is its own to say, and isn't logged here.

The repository has one version, [Semantic Versioning](https://semver.org), and a release is the tag `vX.Y.Z` (a Unity game takes it as `…/sdk.git?path=/unity#vX.Y.Z`). Before 1.0.0 a minor version may break a game that takes it, and a patch may not. `npm test` fails if the packages' versions differ or the newest entry here isn't that version.

Two numbers are not this one, and change only when a format does: `VERSION` in `core/wire.js` (what games send the ingest) and the catalogue's `version`. Games already released go on sending and reading the old ones.

## [0.8.2] - 2026-12-18

### Changed
- **A playable's ring runs over its whole time, as a video's does.** The number counts down to Skip (an interstitial's) or the reward (a rewarded playable that may be left early); the ring went with it, emptying there. Now it empties at the playable's end, and goes on after Skip or the reward comes.

### Fixed
- **A player whose storage can't be written is downloaded the same ads ahead each session.** Their seed for the order ads are downloaded in (0.8.1) couldn't be kept, so a new one was drawn every session, and other ads were downloaded each time. One that can't be kept is now 0, the same every session.

## [0.8.1] - 2026-12-18

### Changed
- **Every studio is as likely as every other, however many games and creatives it has.** A creative was drawn by its own weight, so a game with five creatives came up five times as often as a game with one. Now a studio is drawn first, then one of its games by its part of the studio (an app's `part`, the catalogue's; alike where it says none), then one of that game's creatives by its weight against the game's others (a creative's `inGame`, else its `weight`). Each is among what this player can be shown here: a game with nothing to show gives its part to its studio's others. A game's `bid`, what the exchange says it's owed, and its own studio's ×2 lift the game; a video of the wrong shape still counts half. A developer's test still draws a kind first.
- **A game owed showings no longer jumps the paid network.** `ShowIfWanted` (Unity, Android, iOS) and `show(…, { paid })` put a game this studio owed first whenever one of its ads was ready, whatever the share, so any debt at all took slots from the paid network. Now the slot is the network's by the share alone: higher while the studio owes, as its split while owing says, with the games owed likelier within it. `demand().owed` still names them, for a game that decides the order itself.
- **The few creatives downloaded ahead are drawn by chance, in an order of each player's own.** They were the likeliest, the same few for every player, so a studio whose chance was spread over many creatives was downloaded last. Each player's history keeps a seed, so the order stays the same from session to session and nothing is downloaded again and again.

## [0.8.0] - 2026-12-17

### Changed
- **A playable stays on screen under its end card**, where one that was skipped, or said it was done, was taken away and the card stood on black. One that says it's done (`mraid.close()`) goes on drawing under the card until the ad is closed, so its ending can play out behind it; one that's skipped, or whose time is up, is told to pause. The game's own `art` is no longer put over a playable; a creative's `endCard` still is.
- **A playable is muted by the SDK**, not only asked to be: under its end card, and all through where the game says `muted`. Its Web Audio and its audio and video elements are silenced whether or not the page listens for `audioVolumeChange`, as many made for other networks don't.

### Fixed
- **Skip offers Keep playing**, on a playable marked `keepPlaying`, as its time being up does.
- **A playable that finishes by itself in an interstitial is counted as `complete`**, not as `skip`.
- The comments on the events for an ad shown and hidden, and the READMEs, say how a game can draw less while an ad is up.

## [0.7.9] - 2026-12-17

### Changed
- **The countdown's ring redraws about 30 times a second**, however long the countdown. In 0.7.8 one of 10 seconds or less, an interstitial's usual wait among them, was still redrawn at every refresh of the screen, 90 or 120 times a second on many Android phones, and a longer one 10 times.

## [0.7.8] - 2026-12-17

### Changed
- **An ad draws about 60 times a second at most**, where a 90 or 120 Hz Android screen had it draw at every refresh, heating the phone. A playable's `requestAnimationFrame` is held to 60 (`core/mraidShim.js`); on a 60 Hz screen nothing changes. The countdown's ring steps with its clock, ten times a second, where a tween redrew the page at every refresh for as long as it ran; a countdown of 10 seconds or less, the end card's, is tweened as before. What a playable draws from a CSS animation or a worker isn't held.
- **A playable draws at 720p at most**: the `devicePixelRatio` it sizes its canvas by is held to what gives its page a short edge of 720 pixels (`core/mraidShim.js`). The long edge follows the page's shape, and the layout doesn't change. It's a tablet, or a playable that drew at a phone's full resolution, that draws fewer pixels for it. A playable that doesn't go by `devicePixelRatio` isn't held.

## [0.7.7] - 2026-12-16

### Changed
- **The network's addresses needn't be said.** A game that names no catalogue has the network's, with its ingest and its mix, on Unity, the web and Capacitor, Android and iOS: `host` and `placements` are the whole of a setup. One that names its catalogue is as it was, and has only the ingest and the mix it names. To count nothing, `ingestUrl` is empty (`ingest: null` on the web).
- **`rating` can be left out.** The network's server gives a game no ad rated above its age rating in the dashboard, from release 0.6.1 on. A rating said in the code is still kept to as well, for a game that wants to be stricter.
- On iOS `catalogueUrl` is nullable.

## [0.7.6] - 2026-12-14

### Changed
- **An interstitial holds the player 10 seconds where nothing says otherwise**, not 5: a video's Skip comes at 10 s and ✕ at 13. A time the game's code says (`minSecs`) is kept, as is one its studio says in the dashboard.
- **A `skipAfter` of 5 is read as unsaid.** It was the default of every Unity, Android and iOS placement, so a game that never said a time sent 5 anyway, and a Unity placement saved in a scene keeps it. A game that wants 5 seconds sets `minSecs = 5`.

### Added
- **The catalogue can say the time where nothing else does**: `exchange.defaultMinSecs`, `{ interstitial, rewarded }`. It comes after a time the catalogue says for the game or the placement, and after the game's code; with none, an interstitial's is 10 s and a rewarded ad's is its creative's own. The Unity Editor's stand-in reads it too.

## [0.7.5] - 2026-12-10

### Fixed
- **The playable kit's `pageSays` finds a store button that isn't written as `mraid.open(`**: another network's install call the player answers the same way (`ExitApi.exit()`, `FbPlayableAd.onCTAClick()`), or `mraid`'s `open` reached through a helper, as in `const m = mraid(); m.open(STORE_URLS.ios)`. A page built so can be marked as ending on its own card. `window.open()` still isn't one: a player's web view doesn't take it to the store.

## [0.7.4] - 2026-12-08

### Fixed
- **Leaving Play mode in the Unity Editor no longer logs a `MissingReferenceException`** from `EditorAds.Clear`: when Unity destroyed the Editor's stand-in before `IndieAds`, letting it go touched what was already gone.

## [0.7.3] - 2026-12-07

### Changed
- **A catalogue that comes empty is asked for again.** On a first run offline, or with a server that didn't answer within its 4 seconds, a game had no ads until its next start: the catalogue was asked for once a page, and a page lasts the session. Now it's asked for again as the game comes back to the front or offers an ad, at most once a minute; once it's in, the mix is asked again and the ads wanted are downloaded, and the game hears what's available and where its More games page is. On the web, `refresh()` and `offered()` return the promise of it, or `null`, and `ads.catalogue` is the latest.
- **A copy of the catalogue shipped with the game isn't needed**, and the docs no longer ask for one: it's out of date as soon as the build is. One a game already ships is still read for a first run with no server. The Editor no longer warns when there's none.

## [0.7.2] - 2026-12-04

### Deprecated
- **`catalogueKey`** (Unity, Android and iOS `IndieAdsConfig`) and **`signedBy`** (the web's `createIndieAds`) are ignored: setting one is a compiler warning (Unity, Android, iOS) or a console warning (web) that says to delete the line. The catalogue shipped with a game no longer gives the key either. They go in a later release that may break a game.

### Changed
- **The catalogue is checked with the network's key, built in** (`core/catalogue.js` `NETWORK_KEYS`), on every platform: a game takes the server's catalogue only with the network's signature, and nothing it says changes the key, so there's none for a developer to set or get wrong. A list, so a key to come can ship a release before the server signs with it; the server's deploy checks that what it serves verifies with a key each release has built in. A catalogue from any other server isn't signed by the network, and isn't taken.

### Added
- **The Editor checks a game's settings as a device would take them** (Play mode, `EditorAds.cs`). It says, as `[IndieAds] Editor check:` errors, what would leave a release build with fewer ads or none: a server catalogue that isn't signed with the network's key (and then, as a device does, it goes by the shipped catalogue alone), saying whether `catalogueUrl` isn't the network's or the package is older than the key; a `host` that isn't a game in the catalogue, or one the `mixUrl` doesn't know; and a catalogue, ingest or mix address that isn't https. As warnings: no shipped catalogue, or one signed with another key; no `ingestUrl`, or one that can't be reached (asked with OPTIONS, so nothing is counted); and `test` on. All good, it says so in one line. Each is said once for the same settings. The signature is checked as the player checks it (ECDSA P-256 over the catalogue's text) by `IndieAdsSignature.cs`, compiled only in the Editor, with the same built-in keys.
- **The Editor's stand-in shows a player under 13 only games fit for one** (`age`), as a device does, and has no More games page for them.

## [0.7.1] - 2026-11-27

### Added
- **`ShowIfWanted`: a slot in one call** (Unity `IndieAds.ShowIfWanted`, Android `IndieAds.showIfWanted`, iOS `[IndieAds showIfWanted:done:]`). It decides whose turn the slot is, shows the network's ad on its turn, and calls back exactly once whatever happens: `result.shown` false is the paid network's, for any reason (not the network's turn, nothing to show, before `Init`, another ad up, or one that never appeared). Before, a game asked `Wants`, then `Show`, and had to fall back to its paid network in three places, one of them `Show` answering false with no callback to come. The turn is as a Capacitor game's `show({ paid })` has it: the network's when a game your studio owes showings has an ad ready (and then theirs is shown), else by the share, rolled once. So a Unity or native game that takes it pays off what its studio owes as quickly as a web game does. `Wants` and `Show` are as they were, for a game that decides for itself.
- **`IndieAdDemand.owed`**: how many of the games available your studio owes showings. **`IndieAdResult.via`**: `"house"` when the network's ad was shown, else null.
- The page's `show()` takes a sixth argument, `owed`: only the games owed showings. A game of 0.7.0 or before never sends it.

## [0.7.0] - 2026-11-27

### Added
- **An SDK for native Android games** (`android/`): the same player as the Unity package, in the system's web view over the game's activity, for a game written in Java, Kotlin or C++ with no Unity. `IndieAds` is the Unity package's API in Java, and keeps its page alive the same way; every method may be called from any thread (a C++ game's GL thread), and callbacks come on the main thread. It's an AAR with no dependencies, minSdk 21, and the player is taken from the Unity package's as it's built. `android/sample` is a game with three buttons (Interstitial, Rewarded, More games) in test mode. Tried on a Galaxy A16 (Android 16): both formats, the back button as the ad's ✕, More games and Google Play from it, going home mid-ad, and memory running low.
- **An SDK for native iOS games** (`ios/`): the same, in Objective-C, over the game's view controller: the App Store sheet and banner as in the Unity package, files to drag into a game's project or a local Swift package, iOS 15 on. `tools/build-player.mjs` writes the player into it beside the Unity package's, and `npm test` checks they're the same page. `ios/Sample` is the same three-button game, run on an iPhone 15 Pro Max.

- **More games where there's no web view** (Android, a device with none): the page of games, which a page with no web view can't say, is the shipped catalogue's `more` and the game's id, as the page has it, and opens in the browser.
- **A privacy manifest for the iOS SDK** (`ios/IndieAds/PrivacyInfo.xcprivacy`): no tracking; advertising data (each ad's events) and other user content (a player's report of an ad), linked to no one; user defaults (the consent platform's answer) and system boot time (the clock between two things in the app). A Swift package brings it; a game that drags the files in merges it into its own.

### Changed
- **A developer's test sees videos as well as playables.** In test mode the kind is chosen first, each as likely, then a creative of that kind by weight as before; and the likeliest of each kind is among the few downloaded ahead. Before, a catalogue of mostly playables, or a portrait game whose videos are all landscape (half the weight), could go a whole test without a video. What a player sees is unchanged.

### Fixed
- **The countdown ring tweened back up before the end card's countdown.** When the reward's (or Skip's) countdown ran out and the end card's few seconds began, the ring filled again over a quarter of a second and then counted down. It now starts full at once; the countdown itself runs down smoothly as ever. In every package: it's the player's.

## [0.6.23] - 2026-11-24

### Changed
- **A creative's campaign is its App Store campaign too** (`ct`, which App Store Connect's App Analytics counts under Campaigns). Before, an App Store link's campaign was always the game that showed the ad and the ad's id, whatever the creative's campaign said; that went only to Google Play and tracking links. Apple lists a campaign once it has five first-time downloads, so the network's taps, spread over a campaign for each game and ad, often showed nothing at all: one name for many ads (the admin's Campaign box, say `ian`) puts them together. A creative with no campaign is as before. Games that have shipped keep sending the old campaign until they take this release.

## [0.6.22] - 2026-11-24

### Fixed
- **An ad page the system emptied could still pass for there** (0.6.20, 0.6.21), leaving the game paused under a blank ad. Anything the page said counted as its answer as the game came back, and something it said just before the player left (a video's q50, say) can reach the game only once it's back. Now the game's question has a number, and the page says that number back (`alive`) first thing, before it looks at anything: only that is an answer.
- **A page made again could be taken for lost while it was still loading.** It was asked if it was there as the game came back before it had asked what it can't know, which a page does once its catalogue is in, and answering could take longer than the wait. It's asked only once it has.
- **A web view put away for memory just after the game came back** (or with the game away but still running, as behind Android's notification shade) **was made again at once**, taking the memory straight back. Now it's always made again after the wait, longer each time.
- **An ad's web view ended because it was lost is hidden at once**, not left over the game until the end of the frame, after `OnHidden` and the callback had run.

## [0.6.21] - 2026-11-24

### Fixed
- **A game left paused under a blank ad.** If the player left mid-ad (the store button, or home) and the system emptied the web view while they were away, as iOS now and then does without a word, the page never said the ad was done, and its close button went with it: the game waited on the ad for good. The check made as the game comes back (0.6.20) was skipped with an ad up; now it isn't. With an ad up the page has 10 seconds to answer, not 4 (a playable can keep it busy). One that doesn't is taken for lost: the ad ends, shown if it had started and with no reward, and the page is made again at once.
- **An ad page taken for lost when it wasn't.** An answer still awaited as the game went away again was looked for on the way back, and on Android frames can run before focus returns (the lock screen), so a page that hadn't had the chance to answer could be taken for lost. It's asked again on the way back instead.

### Added
- **`OnEvent` hears when an ad's web view goes while it's up**: `fail`, with `why` `lost` (the system said its page's process went) or `unanswered` (silent as the game came back), and the placement. It's the package's own: the page can't say it, so the network's ingest doesn't hear it. Many `unanswered` and few `lost` would mean pages too busy to answer in time rather than emptied.

## [0.6.20] - 2026-11-23

### Changed
- **The web view is kept between ads (`keepWebView` is true unless said).** Before, it was put away 4 seconds after each ad and what its page had said was available kept, so `Wants` gave the house the slot and `Show` made the web view again from nothing: the system's web view, the player's page, then up to 1.5 s each for the catalogue and the mix from the network. On a slow phone that's seconds of nothing on screen, and at `showTimeout` (6 s) the ad was given up, the game's paid network showing after it. Kept, an ad starts at once. It's put away all the same **when the system says memory is low** (`Application.lowMemory`, iOS and Android), and made again 5 seconds later, longer each time (to 10 minutes). Without the player's consent it's kept whatever happens, as before: it's the only record of what's been shown. `keepWebView = false` is as before.
- **What a page said is available goes with it** when it's put away for memory, made again for a change of consent, lost, or gives up an ad that never started: `Demand` is nothing and `Wants` false until a page that's up says otherwise (`OnDemandChanged` says when), so a slot is never claimed for an ad that would wait on a web view being made, or one that can't be made. A page put away because it's idle, with `keepWebView` off, keeps its word, as before.

### Fixed
- **A web view that's lost** (its page's process gone, or none to be had), **or that never started an ad**, is made again 5 seconds later, longer after each time (from the shortest again once a page has run a minute without trouble), as for low memory. Before, nothing made it again until an ad was asked for, and what it had said was available stood meanwhile.
- **A web view the system emptied while the game was in the background** (iOS does it as a matter of course) is made again as the game comes back, not on that timer. One emptied without a word, as iOS now and then does, is found out too: back at the front the page is told something it answers at once, and one that hasn't answered in 4 seconds is taken for lost, rather than given an ad break it can't fill.

## [0.6.19] - 2026-11-23

### Fixed
- **A game closed at once on an Android phone with no web view** (none installed, or switched off). Making the ad's web view threw the system's `MissingWebViewPackageException` on the UI thread, which ended the game, as soon as `IndieAds.Init` ran. Seen in Google Play's vitals on a Moto g24 power (Android 14). Now the view says it's lost, as when its page's process goes, and none is made again while the game runs: `NativeWebView.Create()` returns null, so no ad is shown, and the More Games page opens in the browser as it does where house ads aren't running. Nothing for a game to do but take this release.

## [0.6.18] - 2026-11-20

### Added
- **The campaign of the ad a game was installed from**, for a game that unlocks something for those players: `ads.getInstallCampaign()`, and in Unity `IndieAds.GetInstallCampaign(done)`. Android only, for 90 days after an install from Google Play: Play is asked which of the network's store links the game came from, and its campaign is answered (`null` otherwise, and on iOS). Play's own service is asked, so a game takes no library for it; nothing is kept or sent. The Capacitor plugin has `installReferrer()` for it, and asks to see Google Play in its manifest.
- **A creative for one platform alone** (`os`: `ios` or `android`) is shown only there. A release before this one doesn't read it, so the network's server gives those releases none of these creatives.

## [0.6.17] - 2026-11-18

### Added
- **The catalogue is asked for with this release in its address** (`&sdk=0.6.17`, after the game's `host`), so a server can give each release what it can draw. The network's server uses it to give a playable that may be played on its end card style only where Keep playing is drawn on it (0.6.17 on); earlier releases, which don't say, are given the player's own card. A plain file's server takes no notice.

## [0.6.16] - 2026-11-18

### Fixed
- **A playable that may be played on lost its Keep playing button when its end card had a style.** Since 0.6.9 the end card styles bring a store button of their own and hid the card's buttons, Keep playing among them. A playable marked `keepPlaying` now ends on the large card, whatever style it asks for, with Keep playing under its store button; the card goes while it's played on and comes back, without the button, when that time is up.

## [0.6.15] - 2026-11-17

### Fixed
- **A playable was stretched behind the App Store's sheet when the sheet turned the screen.** On an iPhone the sheet is upright, so over a landscape game the screen turns to portrait; the playable, paused under it, was left drawn for landscape and pulled to the new shape. It now keeps the size it had, filling the screen, until the store is put away.

## [0.6.14] - 2026-11-17

- Center AD, info and countdown text using the rasterized ink bounds, with font-load repainting retained. This corrects the remaining device alignment differences after 0.6.13.
- Apply a small optical correction to the info glyph and timer digits; their alignment has been confirmed on iPhone.
- Rebuild games using the Unity package to include the updated embedded player. Existing placements and integration code remain compatible.

## [0.6.13] - 2026-11-17

- Draw AD, info and timer backgrounds with CSS using the original half-transparent black and rounded corners; remove the background bitmap assets.
- Center text using painted canvas bounds inside fixed text surfaces. Retry initial countdown rendering after attachment, fixing a misplaced initial 5 when font metrics were unavailable before the overlay was mounted.

## [0.6.12] - 2026-11-17

- Center AD, info and countdown text by the visible glyph bounds instead of the font line box, including remeasurement after the embedded font loads. This addresses differences between browser previews and device web views without shifting the backgrounds or icons.
- Keep the existing fonts, colours, control sizes and countdown behavior.
- Validation: glyph-bound alignment checks and SDK tests pass; device rendering still requires verification in a new game build.

## [0.6.11] - 2026-11-17

- Refresh the overlay with RocketJump skip/close artwork and AD/info/timer backgrounds, Cairo Black AD/timer text and an italic info glyph, no header game name or gradient, and a clockwise full-video ring that remains visible while skippable. The numeric countdown still tracks skip eligibility.
- Embed Cairo Black and include its OFL license for offline web playback.
- Add a localhost production-player test view (`npm run preview`).

- Fix localhost preview startup by waiting for frame readiness before sending Play; prevent stale frames from starting newer or stopped requests.
- The current countdown/Skip/close UI is now the default for every creative. Creatives saved before the new display fields existed no longer fall back to the old top-left close button and Reward earned tag. Their endcard minimum defaults to three seconds without changing reward eligibility.
- The Unity Editor stand-in uses the same default controls. Custom images, loops and CTA choices remain per-creative settings; games on earlier SDK releases keep their shipped player.

## [0.6.10] - 2026-11-17

An interstitial's playable always comes to its end card. Nothing to do to take it.

### Fixed
- **An interstitial's playable could be left without its end card being seen.** A playable had ✕ at the game's time, and ✕ closed the ad where it stood: the end card, and its store button, came only to a player who stayed for the playable's whole time. It is now left as a video is: Skip at the game's time takes it to its end card, and ✕ is there 3 s later; one that comes to its own time has ✕ at once. A playable with an end card of its own (`ownCard`) is as before. This is the presentation creatives have had since before 0.6.9; one that takes 0.6.9's opt-in display already went to its end card.

## [0.6.9] - 2026-11-17

- Opt-in endcard display: one countdown/Skip/close control, a configurable minimum endcard time (default 3 seconds), and no Reward earned label. Existing creatives retain their released presentation.
- Independent large or compact call to action, optional compact action during playback, background darkening and a fixed 0.5-second action fade. Earlier custom-button images and pulses remain supported and cached.
- Matching-orientation custom video endcards use the video's framing and backdrop, restoring the default card when an image is missing or fails. Static final frames, loops and image cards share the same action styles.
- The generated Unity device player includes these changes; the Editor stand-in follows the new action styles, orientation changes and timer/Skip/close transitions. See CREATIVES.md for the catalogue fields.

## [0.6.8] - 2026-11-17

How long an ad holds a player, which way up it's shown, and a way to close the SDK down. Nothing to do to take it; players wait longer for an interstitial's Skip than in 0.6.3 to 0.6.7.

### Added
- Unity: `IndieAds.Shutdown()` closes the current session for logout, ad opt-out or profile changes, allowing a fresh `Init`. Pending ads finish once without a reward; shown ads send `OnHidden` first. Cleanup hides/disposes the ad and More games web views, restores sleep timeout, removes the store banner and dismisses the session's iOS App Store sheet. Late page/store callbacks cannot address a replacement session. Event subscriptions and persistent storage are retained.
- **A video can be kept to its own shape of screen: `aspectOnly`.** A video cut for portrait has always been shown in landscape games too (and the other way), letterboxed, at half its weight. One marked `aspectOnly` isn't: it is shown only where the screen is the shape it was cut for. A playable may say a shape and be kept to it the same way; one that says none is shown in both, as before. Both are set in a creative's form on the network's dashboard.
- **A playable says the earliest it may be left: `minSecs`**, beside how long it plays (`secs`). As a video's `skipFrom`: an interstitial slot with a shorter time than it doesn't show it, and a slot too short for its whole time does if it may be left by then. In a rewarded slot its reward comes at the later of that and the game's time, and it plays on to its own time with the reward in; ✓ before then is to its end card. A playable that says none is as before.

### Changed
- **An interstitial's video shows Skip at the game's time, not 3 seconds before it.** From 0.6.3 Skip came 3 s ahead of the placement's least time, which with nothing said was 2 s in: too soon for an ad to have been seen. Now it comes at that time (5 s with nothing said), 12 s in at the latest, and ✕ on the end card 3 s after Skip, as before: so the way out is never later than 15 s. Players wait longer for Skip than in 0.6.3 to 0.6.7.

## [0.6.7] - 2026-11-17

A game's own "More games" button. Nothing to do to take it.

### Added
- **A game's own way to the page of more games** (Unity). `IndieAds.ShowMoreGames()` opens the network's page of the games this one shows the ads of, the page an ad's ⓘ leads to: in the device's browser, or with `IndieAdsOpenIn.Game` in a web view over the game, closed by the page's own ✕ or the back button. `IndieAds.GetMoreGamesURL()` is its address, for a game that would do something of its own with it. Both have nothing (false, null) until the catalogue is in, for a player the game has said is under 13, and where the catalogue names no such page.
- The same in the web core: `ads.showMoreGames()` opens it and resolves whether there was one to open, and `ads.moreGames()` resolves its address or null.

## [0.6.6] - 2026-11-17

Times that are as good as equal are equal. Nothing to do to take it.

### Changed
- **Two times within 0.05 s are the same time**, where a creative is fitted to a placement: its earliest skip (`skipFrom`) against the placement's least time and its longest (`maxSecs`), and its length against `maxSecs` and against `skipFrom`. A video that may be skipped from 5 s fits a 5 s interstitial however either number was rounded on its way, and one of 15.03 s fits a 15 s slot. Whole numbers compared as they should before.

## [0.6.5] - 2026-11-17

A fix to 0.6.3. Take it in place of 0.6.3 or 0.6.4; nothing to do besides.

### Fixed
- **A rewarded playable was cut off at the game's time.** In a rewarded placement given a least time (`minSecs`, or the dashboard's), a playable had its reward at that time, was counted as watched for its whole length (`reward` with its full `secs`), and was taken down for the end card there and then. The earlier reward is a video's alone: a playable's reward comes at its own time, or when it says it's done if it's marked `finishEarly`, whatever the game's time. The still card likewise. No placement had a time until 0.6.3, so only a game that set one was touched.
- The playable kit's harness takes `?least=`, the game's least time, to try this by hand.

## [0.6.4] - 2026-11-17

Who the Unity package says it is by. Nothing to do to take it, and nothing in a game changes.

### Changed
- **The Unity package's author is Indie Ad Network** (`unity/package.json`), with the network's address: it's what Unity's Package Manager shows under the package's name. It said the studio that began it.

## [0.6.3] - 2026-11-17

Ads in the Unity Editor, and how long an ad holds a player. Nothing to do to take it; an interstitial's way out changes for players (below).

### Added
- **A stand-in plays ads in the Editor's Play mode** (Unity). The Editor has no web view, so `IndieAds.Show` answered false there and never called back: a game's ad code couldn't be tried without a device build, and code that waited on the callback hung. Now `Show` answers true and an ad goes up over the Game view: one of the catalogue's videos, the real file, played by Unity's VideoPlayer and shown as its creative asks (the end card's art, the store button's place and picture, a pulse, a card of its own, a fade, a loop, when a tap opens the store), under a countdown, a close and a store button of the stand-in's drawing. `Demand`, `Wants`, the callbacks and every event come as they do on a phone. Two buttons are for testing: the ad's end now, and "nothing was shown". It isn't the player: no playables, no caps or resting, nothing sent to the ingest. Compiled only in the Editor, where the Video, IMGUI and UnityWebRequest modules are in the project. [The Unity README](README.md) has the rest.

- **A game says how long each placement holds a player: `minSecs`** (`IndieAdPlacement.minSecs` in Unity). A studio can say another in the dashboard, with no release: one for its game's interstitials and one for its rewarded ads, and one for any single placement by its name (`exchange.hosts.<game>.minSecs` and `…placements.<name>.minSecs` in the catalogue). An interstitial's was `skipAfter`, still read; 5 s where neither is said, 15 at most.
- **A creative says the earliest it may be skipped: `skipFrom`** (a video). In a rewarded slot the reward comes at the later of that and the game's time; in an interstitial slot with a shorter time than it, the video isn't shown. It also lets a long video into a shorter slot, if it may be left by then. [Creatives](../CREATIVES.md#dressing-the-end-card-and-how-a-video-is-shown).

### Changed
- **An interstitial's video is left by Skip, and closed from its end.** There was a ✕ after `skipAfter` seconds that closed the ad where it stood. Now **Skip** is shown 3 s before the game's time (at once, if that is under 3 s) and takes the video to its end card; ✕ is there 3 s later. With nothing said that is Skip at 2 s and ✕ at 5 s, where ✕ alone was at 5 s. A video that reaches its end by itself has ✕ at once. A playable and the still card are as before: ✕ at the game's time.
- **A rewarded video's reward can come before its end**, where the game says a time for the placement or the creative says `skipFrom`. The ✓ then takes the video to its end card, and the player leaves from there. With neither said it is as before: the reward at the video's end.
- A quarter of a video isn't counted (`q25`…) once the video has been left for its end.
- **This log is of the SDK alone.** Entries that were the network's server's (its dashboard, its migrations) are gone from it.
- The READMEs agree with the code on a video cut for the other shape of screen: it is shown, letterboxed, at half its weight.

## [0.6.2] - 2026-11-16

How a creative that brings its own end card is shown. Nothing to do to take it.

### Added
- **`ownCard`: a creative ends on a card of its own.** A video rests on its last frame with the store button alone over it: the usual button in the player's language, or the creative's own picture of it (`storeButton`), and nothing else of the player's, no dimming, icon or line. The video itself opens nothing when tapped, unless `tap.whole` says from when. A playable with a card and a store button of its own (`mraid.open()`) is left to show them: its time up, the reward is in and it plays on until it's closed or says it's done, and no card of the player's is put over it.

- **A report of an ad says why.** "Report this ad" behind the ⓘ now asks what's wrong, one of five to be picked (it didn't play or froze; it couldn't be closed; it's inappropriate; it's misleading; something else), with the box for a few words kept under them. The pick goes with the report as `reason` (`core/wire.js` `REASONS`), to a game's `onEvent` too. In every language the player speaks.

### Changed
- **`ownEndCard` is how that was said before, and it made the whole video a store button from its first frame.** Players tapped through without meaning to: a video marked so was tapped several times as often as any other creative. It still means what it did, for a catalogue that says it; the network's server now says `ownCard`. A game on a release before this one doesn't know `ownCard`, and shows such a creative with the usual end card.

## [0.6.1] - 2026-11-16

### Added
- **"More indie games from this network" behind an ad's ⓘ**, where the network has a page of its games (`more` in the catalogue, an https address): it opens that page for the game showing the ad, outside the game, by the same way a store link is opened. It isn't offered to a player the game has said is under 13, and a catalogue without `more` shows no such line: nothing to do to take it, and nothing changes for a network that doesn't serve one. In every language the player speaks (`seeMore` in `strings/`).

### Changed
- **A game says which game it is when it asks for the catalogue**: `?host=<its id>` on the catalogue's address, as it already says to the mix. A server can then give each game a list of its own; one that serves a plain file takes no notice. It says nothing about the player. Nothing to do to take it.

## [0.6.0] - 2026-11-16

The code takes the network's name: `HouseAds` is `IndieAds`. Nothing an ad does has changed, and the old names still work in this release, with a warning, so a game can take it first and rename after. They go in the release after this one. 0.5.1 was never tagged, so what it lists below comes with this release too.

### To take it
- **A Unity game renames when it likes**: `using HouseAdsNetwork;` becomes `using IndieAdNetwork;`, and `HouseAds`, `HouseAdsConfig`, `HouseAdPlacement`, `HouseAdFormat`, `HouseAdResult`, `HouseAdDemand`, `HouseAdEvent` and `IHouseAdsWebView` each have `IndieAd` where they had `HouseAd`. Until it does, the old names compile as they are and Unity says of each that it's obsolete. Three things have no old name: a variable declared as `HouseAdFormat` (the values `HouseAdFormat.Rewarded` and `.Interstitial` still work), `NativeWebView` and `HouseAdsNative` used by name, and an assembly definition that names `HouseAdsNetwork` rather than pointing at it (it's `IndieAdNetwork` now).
- **`Resources/house-ads-catalogue.json` can stay**: the package looks for `indie-ads-catalogue.json` first and the old name after.
- **A Capacitor app changes its dependency's name** to `indie-ads-capacitor` in `package.json` (the root package is `indie-ads`) and runs `npx cap sync`: the plugin is `IndieAds`. `createHouseAds` is still exported beside `createIndieAds`.
- **A minified Android build keeps `com.indieadnetwork.sdk.**`**, as before: the package of the Java hasn't changed.

### Changed
- **Every name a game types has `IndieAds` for `HouseAds`**: `createIndieAds`, and in Unity the namespace `IndieAdNetwork` with `IndieAds`, `IndieAdsConfig` and the rest. The logs are `[IndieAds]` in Unity and `[indie-ads]` on the web.

### Not changed
- **What's kept on a player's device keeps its names** (`houseAds.…` in storage, the `house-ads` database), so a player's history and downloaded ads carry over an update.
- **What a playable says and hears keeps its names**: `window.houseAds.step()`, the `houseAds` messages and the `<meta name="house-ads">` tag. Playables already made, and games already released, go on as they are.

## [0.5.1] - 2026-11-16

For a player's privacy: what else is on their device is no longer asked, a playable can ask for nothing outside itself, and a game says whether the player agreed to anything being kept. It takes things out of 0.5.0, which no game shipped, so it's a patch all the same.

### To take it
- **A Unity game needs nothing done**: the build no longer adds the catalogue's games to the Android manifest's `<queries>`. A manifest kept by hand that has them still: take them out.
- **A Capacitor app runs `npx cap sync`**, and once `node tools/native-queries.mjs --android …/AndroidManifest.xml`, which takes out the `<queries>` that tool wrote for older releases. It no longer writes any.

### Added
- **A game says whether the player has agreed to things being kept on their device**: `consent` in `createHouseAds`, `HouseAdsConfig.consent` and `HouseAds.SetConsent` in Unity. The UK and the EEA ask it for advertising. Without it nothing is kept or read there: ads stream, what's been shown is remembered until the game closes, and what an earlier session kept is taken away. True unless said, so a game that says nothing is as it was: **one with players in the UK or the EEA must say.** In Unity the web view is kept between ads while there's no consent, since what's been shown is remembered in it alone.
- **`cmpConsent()` (`HouseAds.CmpConsent()` in Unity) reads a consent platform's answer**, for a game that asks with Google's User Messaging Platform or any other on the IAB's Transparency and Consent Framework: whether the law applies to this player, and whether they agreed to purpose 1, storing on the device. The Capacitor plugin has a `consent` call for it (`npx cap sync`). [Consent](../README.md#consent) has what to set up.

### Removed
- **Android is no longer asked which of the network's games are installed.** It was asked so that a game a player has wasn't advertised to them, and the answer never left the device; but which games someone has is theirs to know, and reading it for advertising is the kind of thing the law in the UK and the EEA wants a player's agreement for. iOS hasn't been asked since 0.3.0. A game's daily cap and its rest (shown too often with no store tap) are what spare a player who already has it, as on iOS.
- With it go `HouseAdsNative.IsInstalled` (Unity), the Capacitor plugin's `isInstalled`, `isInstalled` in `createHouseAds`'s `native` option (one given is not called), and `installed` in `core/pick.js`.
- `tools/native-queries.mjs` only takes out what it wrote before.

### Changed
- **A playable can ask for nothing outside itself.** Its frame was already kept from the game's page, its storage and its windows; now its page is also given a policy that lets it load only what's written into it (inline, `data:` and `blob:`). MRAID asks no such thing, so a playable made for another network that fetches a font, a script or a picture, or calls its maker's server, goes without: as it would with no signal. `playable-kit/tools/check.mjs` already says of a page that it "reaches outside itself". One thing can't be forbidden a frame, sending itself to another address: the player empties a frame that does, and says so (`fail`, `why: "playable"`).
- **Unity: the page asks the game for what it can't know with `{ type: 'device' }`**, where it sent the catalogue's games (`{ type: 'apps' }`), and is answered with whether the network costs the player and no more. The page and the package go together, so nothing is to be done.

## [0.5.0] - 2026-11-16

The SDK in its own repository and under its own name, and a creative that says how it's shown. (There is no 0.4.0.)

### To take it
- **A Unity game changes its package**: remove `com.thevoxelagents.house-ads` from `Packages/manifest.json` and add `https://github.com/Indie-Ad-Network/sdk.git?path=/unity#v0.5.0`, which is `com.indieadnetwork.sdk`. **A minified Android build keeps `com.indieadnetwork.sdk.**`** where it kept `com.thevoxelagents.houseads.**`. Nothing in a game's code changes.
- **A web or Capacitor game points its submodule or dependency at the new repository** (the plugin is its `capacitor/` folder, as before). A Capacitor app runs `npx cap sync`: the plugin's Android side is `com.indieadnetwork.sdk`.
- Nothing else: every creative already in a catalogue plays as it did.

### Added
- **A creative may dress the end card.** `endCard` is art of its own for portrait and landscape screens, shown whole in place of the icon and line; `storeButton` puts the store button where the creative wants it, as a picture for each store or in the player's words, with a pulse if asked. For a video or a playable. Where the art can't be had the card is the usual one.
- **A video may say how it's shown.** `backdrop: "video"` blurs its own picture behind it where it doesn't fill the screen; `fade` brings the end card up over its last seconds; `loop` plays it on from a second of it at its end, silent, with the store button over it; `tap` says when the store button is there and from when a tap anywhere on the video opens the store.
- **A video may be shown in a placement shorter than it**, if marked `overrun`. The reward comes at the placement's `maxSecs` and the video plays on; ✕ or ✓ after that goes to its end card (or its loop), and from there out. None of these shortens the wait for a reward.
- **The cache keeps a creative's end card art and its button's picture** for the player's store beside what it plays, so a dressed card is there with no signal.
- **Three things more are counted**: a `store_open` says what was tapped (`from`: the ad itself, the player's store button, or the end card's); `skip`, a video left for its end once its reward was in; and `paid`, a slot `show({ paid })` gave the game's paid network. All go to `onEvent`. A server from before 0.5.0 leaves them out.
- [The server](../SERVER.md): what a game asks of the network's server, for anyone who would answer in its place. [Creatives](../CREATIVES.md#dressing-the-end-card-and-how-a-video-is-shown) has each new field.

### Changed
- **A video on screen that doesn't move for 12 seconds gives way to the still card**, as one that can't be played does (`fail`, with `why: "stall"`). Before, the countdown stood still for as long as the player waited. This one is for every video.
- **In a Unity game the screen stays on while an ad is up.**
- **The SDK has a repository of its own: `https://github.com/Indie-Ad-Network/sdk`.** It begins at 0.3.5, as released; the releases before it are below. The network's server (the admin, the catalogue, the counts) is kept apart.
- **The Unity package is `com.indieadnetwork.sdk`**, where it was `com.thevoxelagents.house-ads`, and its Android side with the Capacitor plugin's is `com.indieadnetwork.sdk` too: see "To take it".
- What a playable's page says of itself is read by `playable-kit/tools/page-says.js`, and the prompt that cuts a video from a trailer is `creative-prompt.txt`: both were the server's files.

## [0.3.5] - 2026-11-14

### Changed
- **A playable that closes itself always ends on the end card.** Before, `mraid.close()` before the playable's time was up did nothing unless the creative was marked Finish early, so a playable made for another network had a close of its own that seemed broken. Now a close always takes the playable away and shows the end card. Finish early only decides when the reward comes: with it, at the close; without it, the countdown runs on over the card and the reward comes when it is out. `complete` is counted for both.
- **Finish early and Keep playing are filled in from the playable when it is uploaded.** The upload form reads the file: Keep playing starts ticked if the page pauses when told it isn't viewable, Finish early only if the page's `<meta name="house-ads">` tag asks for it, and Seconds from the tag. Whoever uploads may change either, and a box the page's code can't bear out can't be ticked. The playable kit writes the tag (`page({ settings })`). See [Hosting a playable](../PLAYABLE_HOST.md#settings-from-the-page).

## [0.3.4] - 2026-11-14

### Changed
- **The bar lies over a playable on every screen wider than tall.** In 0.3.3 that was only a phone held sideways (a screen up to 500 px high); a tablet in landscape still had the solid bar across its shorter side. Now any landscape screen has the bar over the playable's top and the game's name left out of it. The side-by-side end card is still only for a screen up to 500 px high, where the stacked one doesn't fit.

## [0.3.3] - 2026-11-14

### Changed
- **On a phone held sideways, the bar lies over a playable instead of above it.** The bar was a solid strip across the top that took a seventh of the screen's height from the game. In landscape on a phone (a screen up to 500 px high) it is now drawn over the top of the playable on a fade, as it always was over a video, and a touch between its buttons goes to the playable. A playable should keep what matters out of the top 12% of its frame, as before. The game's name is left out of the bar in this shape, for videos too: it is on the end card and behind the ⓘ. Portrait and tablets are as they were.
- **The end card fits a phone held sideways.** Its icon, name, line, studio and buttons were one under another, taller than the screen, and the App Store's banner across the foot covered the buttons. In landscape on a phone they are side by side: the icon, the words, then the buttons one above the other, clear of the banner.

### Added
- **The playable kit films an ad as a video.** `playable-kit/tools/record.mjs` plays a built playable in headless Chrome and writes an MP4 as [Creatives](../CREATIVES.md) asks for one, with the ad's own sound; `template/play.mjs` is who plays it. See the kit's README.

## [0.3.2] - 2026-11-13

### Changed
- **A game counts double only in its own studio's games.** `own` in the catalogue made a game twice as likely to be picked in every game that showed house ads, another studio's included: the network's own games ahead of everyone's, everywhere. Now a game is weighted double where the host is of the same `studio` (a studio's games come first in its own games), and as any other everywhere else. A host that isn't in the catalogue, or has no `studio` there, favours none. Games already released go on weighting `own` double until they take this release.
- **Who may be shown to a player under 13 is said on its own:** `under13` on a game. `own` said that too. Where `under13` is left out, `own` still says it, so a catalogue from before reads as it did; a game released before 0.3.2 reads only `own`. The dashboard asks the two apart (an admin's to say), and its catalogue says `under13` either way of a game that's `own`.
- `own` is left meaning what it otherwise did: the network's own game, whose App Store links carry the catalogue's provider token.

## [0.3.1] - 2026-11-13

### Changed
- **A report from a test showing is sent, marked as a test.** In 0.3.0 a developer's test showing sent no report, and a development build with no `ingestUrl` (so as to count nothing) had nowhere to send one, so the way a report goes couldn't be tried before release. Now a report goes whenever there's somewhere to send it, with `test: true` from a test showing. The dashboard keeps those apart: they're left out of the ⚠️ count, the bar across the Dashboard and the marks on creatives, and the Reports tab lists them only under "Show test reports". Migration `0008_flag_tests.sql`: **run `npm run migrate` in `ingest/` before deploying the Worker.**

### Added
- **Where reports go, on its own:** `reports` in `createHouseAds`, `HouseAdsConfig.reportUrl` in Unity: the ingest's `/flag`. Left out, it's `/flag` beside the ingest, as before. A development build that leaves the ingest out can set it and see its test reports arrive.

## [0.3.0] - 2026-11-13

Apple compliance, security, and ad reporting.

### Added
- **A player can report an ad.** The "Ad" label has an ⓘ beside it and is a button: it stops the ad's clock and says whose ad this is (the Indie Ad Network), what it was chosen by, and takes a report, with up to 200 characters if the player types any. Apple asks both of an app with ads (App Store Review Guidelines 2.5.18). The game hears the event `report` (with `message`); with an ingest it goes to `POST /flag` with the ad, the game, the placement, the platform, the language and this release, and nothing about the player. In all 21 languages. Nothing to do in a game.
- **A signed catalogue.** The network's server signs the catalogue (ECDSA P-256), and a game given the public key (`signedBy` in `createHouseAds`, `HouseAdsConfig.catalogueKey` in Unity; the dashboard shows it under Network) uses the server's catalogue only if the signature is the network's: someone between a player and the server, false certificate and all, can't serve ads of their own. Unsigned or wrongly signed is as no answer: the last catalogue kept, or the one shipped. The key is also in every catalogue the server gives, and a game takes it from the copy it ships with: **download the shipped catalogue again once the server signs, and there is nothing else to set.** A game with no key takes the catalogue as before.

### Changed
- **https, and nothing else.** A catalogue, ingest or mix address that's `http://` isn't used (said in the console), nor a creative, picture or tracking link a catalogue names; `localhost` is let be, for a developer's own server. Every address the docs have ever given is https, so nothing to do unless a game's wasn't.

### Removed
- **iOS is no longer asked which games are installed.** Apple's review guidelines (5.1.2 iv) say not to collect which other apps are on a device for advertising, and that was this check's purpose, though the answer never left the device. Gone from Unity (`canOpenURL` in the native side, and the build step that wrote each game's URL scheme to `LSApplicationQueriesSchemes`) and from the Capacitor plugin (`isInstalled` on iOS); `tools/native-queries.mjs --ios` now only takes out what it wrote before. On iOS a game the player has may be advertised to them: its creatives' daily cap and its rest after showings with no store tap are what limit that. Android is unchanged. A catalogue's `ios.scheme` is read by nothing from here on. `HouseAdsNative.IsInstalled` takes the Android package alone.
- **To do in a game that takes it:** an Xcode project that Unity appends to, or an `Info.plist` kept by hand, still lists the schemes an older release put in `LSApplicationQueriesSchemes`: take them out (a build that replaces the project has none).

## [0.2.9] - 2026-11-13

### Changed
- **Nothing is logged unless the game asks** (Unity): `HouseAdsConfig.log` now covers the package's warnings (an ad that never started, a web view lost, an unreadable message, nothing on the device to open a store link) as well as what the page says, and on Android the web view's console, the player's and a playable's, which went to logcat whatever the setting. `NativeWebView.LogConsole` (off by default) is the console's switch for a view made outside HouseAds, and `HouseAds.Init` sets it from `log`. iOS never wrote a web view's console to the device log. Nothing to change in a game that takes it, unless it wants those warnings: set `log`.

## [0.2.8] - 2026-11-12

### Added
- **A paid network beside the house's ads, in the order the package says** (the web core: a page, or a Capacitor app). `ads.show(placement, { paid })` takes the game's other network as a function and decides whose slot it is: a game this studio owes showings goes first, if one of its ads is ready; else the house's share of the slots, by chance; else the paid network, and if that has none to show, a house ad after all. The answer's `via` is `'house'` or `'paid'`. `ads.demand()` also gives `owed`, the games owed among those this player could be shown; `show(placement, { among })` keeps a showing to the games named, for a game that decides the order itself; and `turn()` (core/exchange.js) is the rule on its own. The ingest's `/mix` now names the games owed (`owedTo`); from a server not yet deployed with it, they're the games it made likelier. Unity's `HouseAds.Wants` is as it was, the share by chance with no owed-first yet, though the page now tells it how many games are owed.

## [0.2.7] - 2026-11-12

Fixes to 0.2.6. Nothing to change in a game that takes it.

### Changed
- **The mix is asked beside the catalogue, not after it.** An ad on a network that answers nothing starts after 1.5 s, not 3; on one that answers, a round trip sooner.
- **What's wanted is downloaded whenever the game says what the device is**, not only at launch and after an ad: a game opened on mobile data fills its cache once it's back at the front on Wi-Fi (Unity).
- **A creative's `weight`, `capPerDay` and `bytes`** are checked as `langs` and `hosts` are: one that isn't a number, 0 or more, drops its creative.
- **Less held in memory**: a playable's page isn't kept a second time for the length of its ad, and a downloaded video isn't copied before it's stored.

### Fixed
- `npm test` fails if `core/` or `web/` uses a method or CSS the oldest web views haven't (`.at()`, `replaceAll`, `inset`…), which 0.2.6 took out by hand.

## [0.2.6] - 2026-11-12

Fixes. Nothing to change in a game that takes it.

### Fixed
- **Creatives stopped being downloaded after a download with nothing to do.** Once everything wanted was already on the device, the cache took that finished download for one still under way, and every one after it did nothing: for as long as the page lived, a creative at its daily cap was never replaced by the next, and ads ended on the still card (`cache_miss`). A web or Capacitor game, and a Unity game with `keepWebView`.
- **iOS: creatives downloaded on mobile data at launch** (Unity). The first answer to "does this network cost the player?" was always no, because the system hadn't yet said; and the first answer is the one the downloads at launch go by. It's now asked as the game starts, and the first answer waits for it (300 ms at most; not known by then is taken as yes).
- **`HouseAds.Offered` was lost while the web view was put away** (Unity), which with `keepWebView` off is most of the time between ads: offers went uncounted, and the opt-in rate read too high. The page is made again to hear it, as for `SetTest`, and isn't put away until the offer is on its way.
- **An ad asked for on a network that answers nothing timed out** (Unity, "the ad never started"). The player waited 4 s for the catalogue and 4 s more for the mix before using the copies it already had; a Unity game gives an ad 6 s to start. With a catalogue in hand (the last one fetched, or the one shipped) the server is now waited on for 1.5 s, and the mix for 1.5 s; what either sends later is kept for next time.
- **A playable could open a store, or another app, with no tap** (Unity), by sending its own frame to an `itms-apps:`, `market:` or other app's link: the web view handed any such link to the system. Only the player's own page may now; a frame's is refused.
- **A playable that throws every frame** sent a `fail` for each, 60 a second, which pushed the showing's own events out of the queue. A showing now counts each different error once, three at most. And the queue, when full while a batch was being sent, could drop events not yet sent in place of those that were.
- **`langs` or `hosts` given as a word, not a list**, in a hand-written catalogue stopped every ad in every game. Such a creative is now dropped and named, as any bad entry is.
- **A landscape game on Android downloaded portrait cuts** (Unity; likely, not seen on a device): the web view, not yet shown, has no size, and was taken for portrait. The game now says which way its screen is.
- **A playable with two `mraid` `ready` listeners was started twice**: each was called once for every listener there was.
- **The player on iOS 14.0–14.4 and Android System WebView 80–86** was laid out with CSS those can't read (`inset`), so an ad could be heard and not seen; and `Array.prototype.at`, which iOS before 15.4 hasn't, could stop an ad when every weight was 0.

## [0.2.5] - 2026-11-12

### Added
- **The App Store's banner over the end card** (Unity, iOS 14 and up). When an ad stands ended, on the end card or on a video's own, the App Store's overlay for the game comes up at the foot of the screen: its icon, its name and a Get button that installs it without the player leaving, with the same campaign and provider tokens as the sheet. The end card keeps its own button, clear of the banner, and opening the sheet takes the banner away while it's up. It goes when the ad closes or is played on. Only for a game with an App Store id and no tracking link; nothing changes on Android, in a browser, or in a Capacitor app, whose shell has no `banner` yet. A tap on the banner is Apple's to count (the campaign report), not a `store_open`; that it was put up is the event `store_banner`, once a showing, a column on the dashboard (migration 0006, to run before the Worker is deployed).

## [0.2.4] - 2026-11-12

### Added
- **A video with an end card of its own.** A video marked `ownEndCard` in the catalogue (a tick in the admin) ends on its own last frame: the player's end card isn't put over it, and the store button under it goes. A tap anywhere on the video, from its first frame, opens the store, as the button does. The reward, the countdown and ✕ are as for any video; one that won't play still becomes the player's card. A game on an earlier release shows the player's end card over it, as before.

### Fixed
- **The end card names the studio.** Under the game's line it showed the studio's id (`tva`), which the catalogue's `studio` is, for the exchange to count by. The catalogue now carries the studio's name beside it, `studioName`, and the card shows that, or nothing where there is none. A game on an earlier release goes on showing the id.

## [0.2.3] - 2026-11-12

### Added
- **`HouseAds.OnShown` and `HouseAds.OnHidden`** (Unity): an ad is on screen, and has gone, whoever called `Show`. The game keeps running under the ad's web view, so its music plays on unless the game pauses it: one place now does, for every ad. `OnHidden` comes before `Show`'s `done`, and only after an `OnShown`.

## [0.2.2] - 2026-11-11

### Changed
- **The button's words are of the link it opens.** A game with a tracking link and a page of its own, not on the player's store, had the tracking link under the page's words ("Sign up"); the words are the store's now, as the link is. `cta()` takes the link chosen as a last argument, and without it answers as before.

### Internal
- The player tells a playable what it's told from one place, and its time is up by one rule, not two. Nothing a game or a playable sees is different.

## [0.2.1] - 2026-11-11

### Added
- **Test mode**, for a developer trying the ads out: `test: () => true` in `createHouseAds`, `HouseAdsConfig.test` or `HouseAds.SetTest` in Unity (`houseAdsHost.test(on)` in the page). The game's own ads, games already installed and creatives at their daily cap all play, and nothing is sent to the ingest. `ads.prefetch()` downloads what it makes wanted.
- **Keep playing.** A playable marked `keepPlaying` in the catalogue (a tick in the admin) is paused under the end card when its time is up, not taken away: told it isn't viewable, and its volume 0. The card offers Keep playing, which brings it back for up to 2 minutes more, with the store button where the ✓ was and ✕ the way out. A new event, `keep_playing`, counted by the ingest (migration `0004`, run before the Worker is deployed) and shown in the dashboard as Played on. Only for a playable that pauses when told: one that didn't would go on under the card until the ad closed.
- **A share per placement.** In the catalogue's `exchange`, a game's `placements` give one of its placements its own share (and max): `{ "tcw": { "placements": { "FreeCoins": { "share": 0 } } } }`. One given a share and no max stays at it, whatever is owed. `GET /mix` answers them as `placements`, and `demand(placement)` (`HouseAds.Demand`) gives the placement's.
- **A day's limit.** `perDay`, for the network or one game: the most house ads a player is shown in 24 hours in that game. Counted on the device.
- **Fatigue.** A game whose ads a player has been shown 6 times with no store tap rests for 14 days, twice as long each time again, up to 180 days; a store tap starts it over. When every game rests, nothing is available, and a game's paid network has its slots back. `fatigue: { after, rest, grow }` in the `exchange`, for the network or one game; `after: 0` turns it off. Counted on the device, in the history it already kept.
- **A game not on a store.** A game's record may have `web: { url, label }`: its own page, https, opened in the browser where the game isn't on the player's store, or on none yet (a prototype with a playtest to join). The button says one of `signUp`, `playtest`, `wishlist`, `learnMore`, in the player's language, and the page's address takes the tracking link's macros. Counted as `store_open`. A game with only a page is dropped by SDKs before this one, as on neither store. In the admin: Website, in a game's form.
- **A playable's funnel.** A playable says how far a showing got with `window.houseAds?.step('board2')`: once a showing each, a dozen names a playable. A new event, `step`, with the name and the seconds it was reached at, counted by the ingest, and drawn on the dashboard under Playables: impressions, the first touch, each step in the order reached, the store tap.

### Changed
- **A playable ends as a video does.** When its time is up, or it says it's done, it stops and the end card takes its place (the game's icon, name, line and store button). It used to run on under the ✓. It's taken off the page, not asked to pause, so nothing of it goes on playing or sounding.

### Fixed
- **Android: playables and videos draw.** The build step makes the game's activity hardware accelerated, which Unity's manifest turns off. Unaccelerated, the web view drew in software: a playable's canvas stayed blank and a video showed one frame while its sound played.

## [0.2.0] - 2026-11-11

### Added
- **Interstitials.** A placement with `format: 'interstitial'`: no reward, ✕ after `skipAfter` seconds (5), and nothing shown when nothing is ready.
- **The exchange.** `ads.demand(placement)` answers a game with a paid ad network to show instead: how many creatives this player could be shown, and what share of the game's slots the network asks for. The share is the catalogue's `exchange` settings, or with `mix: url` the ingest's new `GET /mix`, which raises it with what the game's studio owes other studios in showings, and makes the games it owes likelier to be picked.
- **The Unity package** (`unity/`): `HouseAds.Init`, `Demand`, `Wants`, `Show`; the App Store sheet; the installed-game and metered-network checks; build steps that write `LSApplicationQueriesSchemes` and `<queries>` from the catalogue the game ships.
- **`NativeWebView`**: the system's web view over a Unity game (WKWebView, `android.webkit.WebView`), which the ads play in and a game can use for its other pages.
- **Languages.** The player's own words in 19 languages, with Latin America's Spanish apart from Spain's and Portugal's Portuguese apart from Brazil's (`strings/`, `core/locale.js`). The device's language, or the game's: `lang` (`HouseAdsConfig.language` in Unity), whose region is filled in from the device. Arabic reads right to left. A catalogue's `line` may be given per language, and a creative may be kept to some languages (`langs`).
- `web/host.js` and `tools/build-player.mjs`: `core/` as one page for a native game's web view.
- `ads.catalogue`, `ads.settled()`, `ads.refresh()`.
- A shipped catalogue may be given as an object: `catalogue: [url, object]`.

### Changed
- `show()` also resolves `shown`: whether anything was put in front of the player.
- `cta()` takes the words to use as a fourth argument (English without).

### For a game taking this version
- Nothing changes for a game that only shows rewarded ads: a catalogue with no `exchange` asks for no share, and `show()` is as it was.
- A minified Android build of a Unity game must keep `com.thevoxelagents.houseads.**`.

## [0.1.0] - 2026-11-10

The first version, untagged: the player (15 s and 30 s videos, MRAID playables, the still card), the pick, store links, the catalogue and its schema, the cache, the Capacitor plugin, and analytics with its ingest and report.
