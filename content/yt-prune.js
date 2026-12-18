// YouTube, first line of defence. Runs in the page's own JavaScript world at document_start.
// YouTube tells its player which ads to play inside the same data that describes the video
// (ytInitialPlayerResponse on first load, then /youtubei/v1/player responses while you browse).
// We strip the ad fields out of that data before the player reads it, so most ads never start.
// Anything that still gets through is handled by content/video.js (mute, fast-forward, Skip).
//
// Turned off when Browser Buddy is off, paused on youtube.com, or "Fast-forward YouTube ads" is off:
// main.js remembers that choice in this site's localStorage and on <html data-anm-yt-ads>.
(() => {
  if (window.__anmYtPrune) return;
  window.__anmYtPrune = true;

  const AD_KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams', 'adBreakParams'];

  const enabled = () => {
    const attr = document.documentElement && document.documentElement.getAttribute('data-anm-yt-ads');
    if (attr) return attr !== 'off';
    try { return localStorage.getItem('anm-yt-ads') !== 'off'; } catch (e) { return true; }
  };

  let pruned = 0;
  const report = () => {
    pruned++;
    try { document.documentElement && document.documentElement.setAttribute('data-anm-yt-pruned', String(pruned)); } catch (e) {}
  };

  // Removes ad fields from a player response (or a wrapper holding one). Returns the same object.
  const prune = (obj, depth) => {
    if (!obj || typeof obj !== 'object' || depth > 3) return obj;
    if (Array.isArray(obj)) {
      for (const item of obj) prune(item, depth + 1);
      return obj;
    }
    let hit = false;
    for (const k of AD_KEYS) {
      if (k in obj) { try { delete obj[k]; hit = true; } catch (e) {} }
    }
    if (hit) report();
    for (const k of ['playerResponse', 'response', 'data']) {
      if (obj[k] && typeof obj[k] === 'object') prune(obj[k], depth + 1);
    }
    return obj;
  };
  const looksRelevant = (obj) => obj && typeof obj === 'object' &&
    (Array.isArray(obj)
      ? obj.slice(0, 5).some((x) => x && typeof x === 'object' && (x.playerResponse || x.response))
      : (obj.playerResponse || obj.videoDetails || obj.streamingData || obj.adPlacements || obj.playerAds || obj.adSlots));
  const maybePrune = (obj) => (enabled() && looksRelevant(obj) ? prune(obj, 0) : obj);

  // 1. Data embedded in the first page load: `var ytInitialPlayerResponse = {...}`.
  const trap = (name) => {
    let value;
    try {
      const existing = Object.getOwnPropertyDescriptor(window, name);
      if (existing && !existing.configurable) return;
      if (existing && 'value' in existing) value = maybePrune(existing.value);
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get: () => value,
        set: (v) => { value = maybePrune(v); }
      });
    } catch (e) {}
  };
  trap('ytInitialPlayerResponse');

  // 2. JSON parsed by the page (covers most player and "next video" responses).
  const realParse = JSON.parse;
  JSON.parse = function () {
    const out = realParse.apply(this, arguments);
    try { return maybePrune(out); } catch (e) { return out; }
  };

  // 3. fetch() responses read with .json() don't go through JSON.parse.
  const isPlayerUrl = (u) => /\/youtubei\/v1\/(player|next|reel\/reel_item_watch)/.test(u || '');
  const realJson = Response.prototype.json;
  Response.prototype.json = function () {
    const url = this.url;
    return realJson.apply(this, arguments).then((out) => {
      try { return isPlayerUrl(url) ? maybePrune(out) : out; } catch (e) { return out; }
    });
  };
  const realText = Response.prototype.text;
  Response.prototype.text = function () {
    const url = this.url;
    return realText.apply(this, arguments).then((txt) => {
      if (!enabled() || !isPlayerUrl(url) || !/"(adPlacements|playerAds|adSlots)"/.test(txt)) return txt;
      try { return JSON.stringify(prune(realParse(txt), 0)); } catch (e) { return txt; }
    });
  };

  // 4. Older code paths use XMLHttpRequest.
  try {
    const desc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    if (desc && desc.get) {
      Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
        configurable: true,
        get() {
          const txt = desc.get.call(this);
          if (!enabled() || !txt || !isPlayerUrl(this.responseURL) || !/"(adPlacements|playerAds|adSlots)"/.test(txt)) return txt;
          try { return JSON.stringify(prune(realParse(txt), 0)); } catch (e) { return txt; }
        }
      });
    }
  } catch (e) {}
})();
