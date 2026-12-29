// Content-script entry point: loads settings, then starts the ad, pop-up and Google modules.
var ANM = globalThis.ANM || (globalThis.ANM = {});

(async () => {
  // Time reminders work everywhere, even where ad blocking is paused or turned off.
  if (window.top === window && ANM.Reminders) ANM.Reminders.start();

  const settings = await ANM.loadSettings();
  // YouTube calm mode + time-tracking reports also run where ad blocking is paused.
  if (ANM.YouTube) ANM.YouTube.start(settings);
  if (ANM.YTFocus) ANM.YTFocus.start(settings);
  const host = location.hostname.replace(/^www\./, '');
  const paused = !settings.enabled || ANM.isPaused(settings, host);
  if (ANM.Amazon) ANM.Amazon.start(settings, paused);
  // Read by page-guard.js (in the page's world) to decide whether to cancel window.open.
  document.documentElement.setAttribute('data-anm-popups', paused ? 'allow' : settings.popupMode);
  // Also for page-guard.js, which runs before settings are read: remember it for the next page load.
  try {
    if (paused || settings.popupMode === 'allow') localStorage.setItem('anm-admiral', 'off');
    else localStorage.removeItem('anm-admiral');
  } catch (e) {}
  // Read by yt-prune.js (also in the page's world); remembered so the next page load starts right.
  if (ANM.Video.isYouTube()) {
    const ytAds = paused || !settings.videoAds ? 'off' : 'on';
    document.documentElement.setAttribute('data-anm-yt-ads', ytAds);
    try { localStorage.setItem('anm-yt-ads', ytAds); } catch (e) {}
  }

  const hidePopups = !paused && settings.popupMode !== 'allow';
  const siteStyles = () => { if (hidePopups) { ANM.Reddit.injectStyle(); ANM.Sites.injectStyle(); } };
  if (!paused) ANM.Ads.injectStyle(settings);
  siteStyles();
  ANM.onPageRebuilt(() => {
    document.documentElement.setAttribute('data-anm-popups', paused ? 'allow' : settings.popupMode);
    if (!paused && !document.getElementById('anm-hide-style')) ANM.Ads.injectStyle(settings);
    siteStyles();
  });

  const stats = { ads: 0, popups: 0, sponsored: 0 };
  const hasRuntime = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  // After the extension is reloaded or updated, scripts already running in open tabs lose their
  // connection (chrome.runtime.id goes away) and sendMessage throws. Skip quietly in that case.
  const send = (msg) => {
    if (!hasRuntime || !chrome.runtime || !chrome.runtime.id) return;
    try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (e) {}
  };

  if (hasRuntime) {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg && msg.type === 'getStats') reply({ stats, host, paused });
    });
  }
  if (paused) return;

  // Lifetime totals are kept by the background worker; send them in small batches.
  let pending = { ads: 0, popups: 0, sponsored: 0 }, flushTimer = null;
  const flush = () => {
    flushTimer = null;
    send({ type: 'bump', counts: pending });
    pending = { ads: 0, popups: 0, sponsored: 0 };
  };

  let dock = null;
  // Seasons: each hidden ad sends some petals, leaves or snow drifting down.
  let ambient = null;
  if (settings.adStyle === 'seasons') ambient = new ANM.SeasonFall({ season: settings.season });

  const ctx = {
    settings,
    theme: ANM.getTheme(settings.theme),
    stats,
    bump(kind) {
      stats[kind]++;
      pending[kind]++;
      if (ambient && kind !== 'popups' && document.body) {
        try { ambient.setCount(stats.ads + stats.sponsored); } catch (e) { console.warn('Browser Buddy:', e); }
      }
      if (!flushTimer) flushTimer = setTimeout(flush, 2000);
    },
    dock() {
      if (!dock) dock = new ANM.Dock({ theme: ctx.theme, side: settings.dockSide });
      return dock;
    },
    openTab(url) {
      if (hasRuntime && chrome.runtime && chrome.runtime.id) send({ type: 'openTab', url });
      else window.open(url, '_blank', 'noopener');
    }
  };
  ANM.ctx = ctx;

  if (document.readyState === 'loading') {
    await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }

  const onGoogle = ANM.Google.isSearchPage();
  if (onGoogle) ANM.Google.start(ctx);
  else ANM.Ads.start(ctx);
  if (settings.videoAds && ANM.Video.isYouTube()) ANM.Video.start(ctx);
  if (settings.popupMode !== 'allow') ANM.Popups.start(ctx);

  // Theme and dock side update live; other changes apply on the next page load.
  ANM.onSettingsChanged((next) => {
    ctx.theme = ANM.getTheme(next.theme);
    if (dock) { dock.setTheme(ctx.theme); dock.setSide(next.dockSide); }
    if (onGoogle) ANM.Google.retheme();
    else ANM.Ads.retheme();
    ANM.Video.retheme();
  });
})();
