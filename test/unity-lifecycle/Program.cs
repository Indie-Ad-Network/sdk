using System;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using IndieAdNetwork;
using UnityEngine;

sealed class View : IIndieAdsWebView
{
    public event Action<string> MessageReceived;
    public event Action BackPressed;
    public event Action Lost;
    public bool visible, disposed, failHide, failDispose;
    public int disposals;
    public string key;
    public JsonElement started;   // the config the page was started with
    public int ask;   // the last device() call's question: whether the page is there
    public string shown;   // the last show() call's arguments
    public object Alive => new { type = "alive", n = ask };
    public void LoadHtml(string html, string origin) { Emit(new { type = "loaded" }); }
    public void Evaluate(string js)
    {
        if (js.StartsWith("indieAdsHost.start("))
            key = (started = JsonDocument.Parse(js[19..^1]).RootElement).GetProperty("key").GetString();
        else if (js.StartsWith("indieAdsHost.show("))
            shown = js[18..^1];
        else if (js.StartsWith("indieAdsHost.device(") && JsonDocument.Parse(js[20..^1]).RootElement.TryGetProperty("ask", out var a))
            ask = a.GetInt32();
    }
    string Packet(object[] items) => JsonSerializer.Serialize(new { k = key, items });
    public void Emit(params object[] items) { MessageReceived?.Invoke(Packet(items)); }
    public Action Capture(params object[] items)
    { var callback = MessageReceived; string packet = Packet(items); return () => callback?.Invoke(packet); }
    public void SetVisible(bool value)
    { visible = value; if (!value && failHide) throw new InvalidOperationException("hide"); }
    public void Dispose()
    { disposed = true; disposals++; if (failDispose) throw new InvalidOperationException("dispose"); }
    public bool Detached => MessageReceived == null && BackPressed == null && Lost == null;
    public void Lose() { Lost?.Invoke(); }
}

static class Program
{
    static int checks, done, hidden;
    static IndieAdResult result;
    static object Sdk => typeof(IndieAds).GetField("instance", BindingFlags.Static | BindingFlags.NonPublic).GetValue(null);
    static void Call(object sdk, string method, params object[] args) => sdk.GetType().GetMethod(method, BindingFlags.Instance | BindingFlags.NonPublic).Invoke(sdk, args);
    static void Check(bool condition, string why) { checks++; if (!condition) throw new Exception(why); }
    // `make`: each web view the package asks for (one view, made again and again, unless said); `keep`: keepWebView
    static View Start(Func<IIndieAdsWebView> make = null, bool keep = true)
    {
        var view = make == null ? new View() : null;   // with `make`, the caller keeps its own
        IndieAds.Init(new IndieAdsConfig { host = "first", age = 16, catalogueUrl = "https://example.com/catalogue.json", createWebView = make ?? (() => view), keepWebView = keep });
        return view;
    }
    static View Showing(bool present = true)
    {
        var view = Start();
        Check(IndieAds.Show("coins", r => { done++; result = r; }), "show rejected");
        if (present) view.Emit(new { type = "event", e = new { @event = "show" } });
        return view;
    }
    static void Reset()
    {
        IndieAds.Shutdown();
        foreach (var obj in GameObject.Pending.ToArray()) obj.DestroyNow();
        GameObject.Pending.Clear();
        done = hidden = 0;
        result = default;
        Screen.sleepTimeout = 30;
    }
    // what a page says: what's available (one placement), and that it wants to be told what it can't know
    static readonly object Says = new { type = "demand", demand = new[] { new { placement = "coins", share = 1, available = 2 } } };
    static readonly object Device = new { type = "device" };
    // the game goes away, and comes back at `backAt`
    static void Away(float backAt)
    {
        Call(Sdk, "OnApplicationFocus", false); Time.realtimeSinceStartup = backAt; Call(Sdk, "OnApplicationFocus", true);
    }
    static void Main()
    {
        IndieAds.OnHidden += () => hidden++;
        IndieAds.Shutdown();
        var view = Start();
        view.Emit(new { type = "demand", demand = new[] { new { placement = "coins", share = 1, available = 2 } } });
        Check(IndieAds.Demand("coins").available == 2, "demand fixture");
        IndieAds.Shutdown(); IndieAds.Shutdown();
        Check(!IndieAds.IsInitialised && !IndieAds.IsShowing && IndieAds.Demand("coins").available == 0, "idle shutdown retained state");
        Check(view.disposals == 1 && view.Detached && done == 0 && hidden == 0, "idle shutdown callbacks or duplicate dispose");

        // the network's addresses where the game names no catalogue; only what it names where it does
        string Named(IndieAdsConfig config)
        {
            Reset(); var page = new View(); config.host = "first"; config.createWebView = () => page;
            IndieAds.Init(config);
            return string.Join(" ", new[] { "catalogue", "ingest", "mix" }.Select(k => page.started.GetProperty(k).GetString() ?? "-"));
        }
        const string Net = "https://indieadnetwork.com", Own = "https://x.test/catalogue.json";
        Check(Named(new IndieAdsConfig()) == Net + "/catalogue.json " + Net + "/e " + Net + "/mix", "the network's addresses");
        Check(Named(new IndieAdsConfig { ingestUrl = "" }) == Net + "/catalogue.json  " + Net + "/mix", "an empty ingest is none");
        Check(Named(new IndieAdsConfig { catalogueUrl = Own }) == Own + " - -", "a server of its own");
        Check(Named(new IndieAdsConfig { catalogueUrl = Own, ingestUrl = "https://x.test/e" }) == Own + " https://x.test/e -", "its own ingest");

        Reset(); view = Showing(false); IndieAds.Shutdown();
        Check(done == 1 && hidden == 0 && !result.shown && !result.granted, "pending show cancellation");
        Check(Screen.sleepTimeout == 30 && view.disposed && !view.visible, "pending show cleanup");

        Reset(); view = Showing(); var old = Sdk;
        view.Emit(new { type = "store", link = new { id = "123" } }, new { type = "banner", link = new { id = "123" } });
        var stale = view.Capture(new { type = "done", n = 1, shown = true, granted = true }, new { type = "loaded" });
        IndieAds.SetConsent(false); // A pending page remake must not survive shutdown.
        IndieAds.Shutdown();
        Check(done == 1 && hidden == 1 && result.shown && !result.granted, "presented cancellation result");
        Check(view.Detached && !view.visible && view.disposals == 1 && Screen.sleepTimeout == 30, "presented cleanup");
        Check(IndieAdsNative.closedListener == IndieAdsNative.listener && IndieAdsNative.banner == null, "store cleanup");
        var next = Showing(); var successor = Sdk;
        Check(((IndieAds)old).gameObject.name != ((IndieAds)successor).gameObject.name, "native listener reused");
        stale(); Call(old, "OnApplicationFocus", true); Call(old, "Update"); Call(old, "OnDestroy");
        Check(ReferenceEquals(Sdk, successor) && IndieAds.IsShowing && done == 1 && next.visible, "old session affected replacement");
        next.Emit(new { type = "done", n = 1, shown = true, granted = true });
        Check(done == 2 && result.granted && hidden == 2, "replacement cannot finish");

        Reset(); view = Showing(); ((IndieAds)Sdk).gameObject.DestroyNow();
        Check(!IndieAds.IsInitialised && done == 1 && view.disposed && hidden == 1, "external destruction cleanup");

        Reset(); view = Start(); View replacement = null;
        IndieAds.Show("coins", r => {
            Check(!IndieAds.IsInitialised && !IndieAds.IsShowing && !r.granted, "state not cleared before callback");
            replacement = Start();
        });
        old = Sdk; IndieAds.Shutdown(); Call(old, "OnDestroy");
        Check(IndieAds.IsInitialised && replacement != null && !replacement.disposed, "callback reinitialization destroyed");

        Reset(); view = Showing(); Action throws = () => throw new InvalidOperationException("subscriber");
        IndieAds.OnHidden += throws;
        try { IndieAds.Shutdown(); throw new Exception("subscriber exception swallowed"); }
        catch (InvalidOperationException) {}
        finally { IndieAds.OnHidden -= throws; }
        Check(done == 1 && view.disposed && Screen.sleepTimeout == 30 && !IndieAds.IsInitialised, "subscriber prevented completion");

        foreach (bool hide in new[] { true, false })
        {
            Reset(); view = Showing(); view.failHide = hide; view.failDispose = !hide;
            try { IndieAds.Shutdown(); throw new Exception("boundary exception swallowed"); }
            catch (InvalidOperationException) {}
            Check(done == 1 && hidden == 1 && view.disposed && view.Detached && Screen.sleepTimeout == 30 && !IndieAds.IsInitialised, "boundary failure prevented cleanup");
        }
        Reset(); view = Showing();
        Action shutdownOnEvent = IndieAds.Shutdown;
        Action<IndieAdEvent> handler = e => shutdownOnEvent();
        IndieAds.OnEvent += handler;
        try { view.Emit(new { type = "event", e = new { @event = "first_touch" } }, new { type = "loaded" }); }
        finally { IndieAds.OnEvent -= handler; }
        Check(done == 1 && view.disposals == 1, "batched message continued after shutdown");
        Reset();
        foreach (bool ready in new[] { false, true })
        {
            view = Start();
            view.Emit(new { type = "more", link = new { url = "https://example.com/games/first" } });
            var games = new NativeWebView(); NativeWebView.next = games;
            Check(IndieAds.ShowMoreGames(IndieAdsOpenIn.Game), "games page did not open");
            if (ready) games.Emit("indie-ads:games-ready");
            Check(games.visible == ready, "games readiness fixture");
            var lateReady = games.CaptureMessage("indie-ads:games-ready");
            var lateFailure = games.CaptureFailure();
            int opened = Application.opened.Count;
            old = Sdk;
            IndieAds.Shutdown();
            Check(games.disposed && games.Detached && !games.visible && !IndieAds.IsInitialised, "shutdown retained games web view");
            Start(); successor = Sdk;
            lateReady(); lateFailure(); Call(old, "Update"); Call(old, "OnDestroy");
            Check(!games.visible && Application.opened.Count == opened && ReferenceEquals(Sdk, successor), "late games callback reopened page or affected successor");
            Reset();
        }
        // the campaign of the ad a game was installed from: core/storeLinks.js campaignOf's, of the referrer Play hands back
        Check(IndieAds.CampaignOf("utm_source=tca&utm_medium=house&utm_campaign=half%20off%2Fnow&utm_content=x") == "half off/now", "campaign of a network referrer");
        Check(IndieAds.CampaignOf("utm_source=google-play&utm_medium=organic") == null && IndieAds.CampaignOf("utm_medium=cpc&utm_campaign=theirs") == null && IndieAds.CampaignOf("") == null, "campaign of another install");
        {
            string first = "unset", second = "unset", late = "unset";
            IndieAds.GetInstallCampaign(c => first = c);
            Check(first == null, "asked before Init");
            Start(); IndieAdsNative.referrerAsks = 0;
            IndieAds.GetInstallCampaign(c => first = c); IndieAds.GetInstallCampaign(c => second = c);
            Check(IndieAdsNative.referrerAsks == 1, "overlapping callers asked Play more than once");
            Call(Sdk, "NativeInstallReferrer", "utm_medium=house&utm_campaign=starter50");
            Check(first == "starter50" && second == "starter50", "campaign not handed to each caller");
            IndieAds.GetInstallCampaign(c => late = c);
            IndieAds.Shutdown();
            Check(late == null && IndieAdsNative.referrerAsks == 2, "a caller still waiting at shutdown was not answered");
            Reset();
        }
        // 0.6.20: the web view is kept between ads; it goes when memory is low, and what it said goes with it (Wants is false
        // until a page that's up says again); it's made again later. A lost page's word goes too, and one lost while the game
        // was away, or silent as it comes back, is made again at once. keepWebView off: put away when idle, its word kept.
        {
            int made = 0, changed = 0; View current = null;
            Action onChange = () => changed++;
            Func<IIndieAdsWebView> make = () => { made++; return current = new View(); };
            Time.realtimeSinceStartup = 1000;
            Start(make);
            IndieAds.OnDemandChanged += onChange;
            try
            {
                current.Emit(Says); current.Emit(new { type = "idle" });
                Check(made == 1 && !current.disposed && IndieAds.Wants("coins"), "an idle page put away with keepWebView on");
                Application.LowMemory();
                Check(current.disposed && !IndieAds.Wants("coins") && changed == 2, "kept when memory was low, or its word kept");
                Time.realtimeSinceStartup = 1004; Call(Sdk, "Update");
                Check(made == 1, "made again at once after low memory");
                Time.realtimeSinceStartup = 1006; Call(Sdk, "Update");
                Check(made == 2 && !IndieAds.Wants("coins"), "not made again after low memory, or claimed before it said");
                current.Emit(Says);
                Check(IndieAds.Wants("coins"), "its word not taken once it said");
                current.Lose();
                Check(current.disposed && IndieAds.Demand("coins").available == 0 && changed == 4, "a lost page's word kept");
                Time.realtimeSinceStartup = 1015; Call(Sdk, "Update");
                Check(made == 2, "made again before the longer wait");
                Time.realtimeSinceStartup = 1017; Call(Sdk, "Update");
                Check(made == 3, "a lost web view not made again");

                // lost while the game was away: made again as it comes back, not on the timer
                Call(Sdk, "OnApplicationFocus", false); current.Lose();
                Time.realtimeSinceStartup = 1100; Call(Sdk, "OnApplicationFocus", true);
                Check(made == 4, "a page lost while away not made again as the game came back");
                // lost just after it came back (word of it arriving late): the same
                Call(Sdk, "OnApplicationFocus", false); Call(Sdk, "OnApplicationFocus", true);
                current.Lose(); Call(Sdk, "Update");
                Check(made == 5, "a page lost just after the game came back waited on the timer");
                // back at the front, a page must answer what it's told; one that says nothing was emptied in the background
                current.Emit(Device);
                Away(1200);
                current.Emit(current.Alive);
                Time.realtimeSinceStartup = 1205; Call(Sdk, "Update");
                Check(made == 5 && !current.disposed, "a page that answered was taken for lost");
                Away(1300);
                Time.realtimeSinceStartup = 1305; Call(Sdk, "Update");
                Check(made == 6 && !IndieAds.Wants("coins"), "a page that said nothing as the game came back not made again, or its word kept");
                // a page that ran a minute without trouble: the next is made again after the shortest wait
                Time.realtimeSinceStartup = 1400; current.Lose();
                Time.realtimeSinceStartup = 1404; Call(Sdk, "Update");
                Check(made == 6, "made again at once after a page that ran a minute");
                Time.realtimeSinceStartup = 1406; Call(Sdk, "Update");
                Check(made == 7, "the waits not started again after a page that ran a minute");
            }
            finally { IndieAds.OnDemandChanged -= onChange; }
            Reset();
            Application.LowMemory();   // a session shut down no longer hears it
            Start(make, keep: false);
            current.Emit(Says); current.Emit(new { type = "idle" });
            Check(made == 8 && current.disposed && IndieAds.Wants("coins"), "keepWebView off: an idle page's word not kept");
            Check(IndieAds.Show("coins", r => { done++; result = r; }) && made == 9, "keepWebView off: Show didn't make the page");
            Reset(); Time.realtimeSinceStartup = 0;
        }
        // 0.6.21: with an ad up the page must answer too, given longer (ShowingAnswerSeconds); one that doesn't ends the ad
        // (shown, no reward) and the game's analytics hear fail, why unanswered (lost, when the system said). An answer still
        // awaited as the game goes away again isn't awaited: frames before focus comes back don't find it late.
        {
            int fails = 0; IndieAdEvent fail = default;
            Action<IndieAdEvent> onFail = e => { if (e.@event == "fail") { fails++; fail = e; } };
            // an ad up, a page that has asked what it can't know, and the game away and back at 2100
            View ShowingAndBack() { fails = 0; Time.realtimeSinceStartup = 2000; var v = Showing(); v.Emit(Device); Away(2100); return v; }
            IndieAds.OnEvent += onFail;
            try
            {
                view = ShowingAndBack();
                // 0.6.22: only the answer to this question counts, not something said before it, held while the game was away
                Time.realtimeSinceStartup = 2101; view.Emit(new { type = "event", e = new { @event = "q50" } }, new { type = "alive", n = view.ask - 1 });
                Time.realtimeSinceStartup = 2105; Call(Sdk, "Update");
                Check(IndieAds.IsShowing && done == 0 && !view.disposed && fails == 0, "an ad ended before its page had its longer wait");
                Time.realtimeSinceStartup = 2111; Call(Sdk, "Update");
                Check(done == 1 && result.shown && !result.granted && hidden == 1 && view.disposed && !view.visible && !IndieAds.IsShowing, "an ad whose page went silent wasn't ended, or was left up");
                Check(fails == 1 && fail.why == "unanswered" && fail.placement == "coins", "the game's analytics didn't hear of a silent ad page");
                // made again in the same frame (Update's remake follows), not after the wait
                Check(Sdk.GetType().GetField("view", BindingFlags.Instance | BindingFlags.NonPublic).GetValue(Sdk) != null, "a silent ad page, emptied while the game was away, not made again at once");
                Reset();

                view = ShowingAndBack();
                Time.realtimeSinceStartup = 2101; view.Emit(view.Alive);
                Time.realtimeSinceStartup = 2111; Call(Sdk, "Update");
                Check(IndieAds.IsShowing && done == 0 && !view.disposed && fails == 0, "an ad whose page answered was ended");
                view.Lose();
                Check(done == 1 && !result.granted && fails == 1 && fail.why == "lost" && fail.placement == "coins", "an ad whose page was lost not ended, or not heard of");
                Reset();

                fails = 0;
                view = Start(); view.Emit(Device); view.Lose();
                Check(fails == 0, "a page lost with no ad up heard of as an ad's");
                Reset();

                view = ShowingAndBack();
                Call(Sdk, "OnApplicationFocus", false);   // gone again before it answered
                Time.realtimeSinceStartup = 2300; Call(Sdk, "Update");   // a frame before focus is back
                Check(IndieAds.IsShowing && done == 0 && !view.disposed && fails == 0, "an answer awaited as the game went away was found late");
                Call(Sdk, "OnApplicationFocus", true); view.Emit(view.Alive);
                Time.realtimeSinceStartup = 2311; Call(Sdk, "Update");
                Check(IndieAds.IsShowing && !view.disposed, "asked again on the way back, an answer not taken");
            }
            finally { IndieAds.OnEvent -= onFail; }
            Reset(); Time.realtimeSinceStartup = 0;
        }
        // 0.6.22: a page made again isn't asked if it's there until it has asked what it can't know (it may still be loading);
        // and one put away for memory just after the game came back waits to be made again, as at any other time.
        {
            int made = 0; View current = null;
            Func<IIndieAdsWebView> make = () => { made++; return current = new View(); };
            Time.realtimeSinceStartup = 3000;
            Start(make); current.Emit(Device);
            Call(Sdk, "OnApplicationFocus", false); current.Lose();
            Call(Sdk, "Update");   // a frame behind the lock screen: made again before focus is back
            Check(made == 2, "a page lost while away not made again");
            Time.realtimeSinceStartup = 3100; Call(Sdk, "OnApplicationFocus", true);
            Time.realtimeSinceStartup = 3105; Call(Sdk, "Update");
            Check(made == 2 && !current.disposed, "a page made again, that hadn't asked yet, taken for lost");
            current.Emit(Device);
            Away(3200); current.Emit(current.Alive);
            Application.LowMemory();
            Call(Sdk, "Update");
            Check(made == 2 && current.disposed, "put away for memory just after the game came back, and made again at once");
            Time.realtimeSinceStartup = 3206; Call(Sdk, "Update");
            Check(made == 3, "put away for memory, and not made again after the wait");
            Reset(); Time.realtimeSinceStartup = 0;
        }
        // 0.7.1: ShowIfWanted is Wants and Show in one, and its callback always comes: shown false is the paid network's.
        {
            int calls = 0; IndieAdResult got = default;
            Action<IndieAdResult> note = r => { calls++; got = r; };
            IndieAds.ShowIfWanted("coins", note);
            Check(calls == 1 && !got.shown && got.via == null, "before Init: no callback, or a showing");
            var page = Start(); page.Emit(new { type = "demand", demand = new[] { new { placement = "coins", share = 0.5, available = 2, owed = 0 } } });
            UnityEngine.Random.value = 0.7f; IndieAds.ShowIfWanted("coins", note);
            Check(calls == 2 && !got.shown && !IndieAds.IsShowing && !page.visible, "not the network's turn, and shown anyway");
            UnityEngine.Random.value = 0.2f; IndieAds.ShowIfWanted("coins", note, "50 coins");
            Check(calls == 2 && IndieAds.IsShowing && page.visible && page.shown.EndsWith(",false"), "the network's turn, and not shown");
            Check(page.shown.Contains("\"50 coins\""), "the reward not passed on");
            IndieAds.ShowIfWanted("coins", note);
            Check(calls == 3 && !got.shown && IndieAds.IsShowing, "a second ad over the first, or no callback for it");
            page.Emit(new { type = "event", e = new { @event = "show" } }, new { type = "done", n = 1, shown = true, granted = true });
            Check(calls == 4 && got.shown && got.granted && got.via == "house", "the network's showing not told as the house's");
            // a game owed showings has the slot whatever the roll, and the page is told to show only theirs
            page.Emit(new { type = "demand", demand = new[] { new { placement = "coins", share = 0.0, available = 1, owed = 1 } } });
            Check(IndieAds.Demand("coins").owed == 1, "owed not kept from the page");
            UnityEngine.Random.value = 0.99f; IndieAds.ShowIfWanted("coins", note);
            Check(calls == 4 && IndieAds.IsShowing && page.shown.EndsWith(",true"), "an owed game's turn not taken, or not said");
            page.Emit(new { type = "done", n = 2, shown = false });
            Check(calls == 5 && !got.shown && got.via == null, "none appeared, and not the paid network's");
            // nothing available: never the network's, owed or not
            page.Emit(new { type = "demand", demand = new[] { new { placement = "coins", share = 1.0, available = 0, owed = 1 } } });
            UnityEngine.Random.value = 0f; IndieAds.ShowIfWanted("coins", note);
            Check(calls == 6 && !got.shown && !IndieAds.IsShowing, "a slot taken with nothing to show");
            UnityEngine.Random.value = 0f;
            Reset();
        }
        Signatures();
        Console.WriteLine($"Unity lifecycle harness: {checks} checks passed.");
    }

    // The Editor's check of the catalogue's signature (IndieAdsSignature.cs), as a device's (core/catalogue.js signedBy) decides it.
    static void Signatures()
    {
        // made by WebCrypto, as the server signs and the player checks: base64url, and base64 the same
        const string key = "BJOnogn9pVVF8y18O995xI9P_5z-g6ej0nyaS0Wf35OjA27anF04GrrIyNxv5fFNqS5KKkyVXSvSv0dOx5lO_Jw";
        const string text = "{\"version\":2,\"apps\":{\"mygame\":{\"name\":\"My Game ✓\"}},\"creatives\":[]}";
        const string sig = "XN9mH7T6enEeEUqsGPpeIaQ6ygvFWLmBe4jPAH_KJUTOzf_H4BVhqzC6BqgQZkG_dLRkS-_nkl68-TdT29i5Fg";
        Check(IndieAdsSignature.SignedBy(key, text, sig), "WebCrypto's signature refused");
        Check(IndieAdsSignature.SignedBy(key, text, "XN9mH7T6enEeEUqsGPpeIaQ6ygvFWLmBe4jPAH/KJUTOzf/H4BVhqzC6BqgQZkG/dLRkS+/nkl68+TdT29i5Fg=="), "the same in base64 refused");
        Check(!IndieAdsSignature.SignedBy(key, text.Replace("✓", "x"), sig), "another text taken");
        Check(!IndieAdsSignature.SignedBy(key, text, sig.Substring(0, 85) + (sig[85] == 'A' ? "B" : "A")), "another signature taken");
        Check(!IndieAdsSignature.SignedBy(key, text, "") && !IndieAdsSignature.SignedBy(key, text, null) && !IndieAdsSignature.SignedBy(null, text, sig), "nothing taken for a signature or a key");
        Check(!IndieAdsSignature.SignedBy("not a key!", text, sig) && !IndieAdsSignature.SignedBy(sig, text, sig), "a signature, or nothing, taken for a key");
        Check(!IndieAdsSignature.SignedBy("B" + key.Substring(1, 42) + (key[43] == 'A' ? "B" : "A") + key.Substring(44), text, sig), "a point off the curve taken for a key");
        Check(IndieAdsSignature.SignedByAny(new[] { "not a key", key }, text, sig) && !IndieAdsSignature.SignedByAny(IndieAdsSignature.NetworkKeys, text, sig), "any of the keys, and only those");
        // and against .NET's own, many times: keys and signatures of every shape (leading zeros, high bits)
        var rng = new System.Random(7);
        for (int i = 0; i < 40; i++)
        {
            using var ec = System.Security.Cryptography.ECDsa.Create(System.Security.Cryptography.ECCurve.NamedCurves.nistP256);
            var q = ec.ExportParameters(false).Q;
            string pub = Convert.ToBase64String(new byte[] { 4 }.Concat(q.X).Concat(q.Y).ToArray()).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            var bytes = new byte[rng.Next(0, 300)];
            rng.NextBytes(bytes);
            string said = Convert.ToBase64String(bytes);
            string signed = Convert.ToBase64String(ec.SignData(System.Text.Encoding.UTF8.GetBytes(said), System.Security.Cryptography.HashAlgorithmName.SHA256));
            Check(IndieAdsSignature.SignedBy(pub, said, signed), ".NET's signature refused");
            Check(!IndieAdsSignature.SignedBy(key, said, signed), "another key's signature taken");
        }
    }
}
