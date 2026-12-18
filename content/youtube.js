// YouTube: reports what you're doing for time tracking, and "calm mode":
//  - hide Shorts (shelves, the Shorts tab, Shorts mixed into feeds) and optionally open Shorts as
//    regular videos so there's no endless swipe
//  - filter recommendations (home page, and optionally "Up next") to categories you picked, letting
//    an occasional other video through so it doesn't become a bubble
// Runs even where ad blocking is paused.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YouTube = {
  // Recommendation tiles on the home page, and in the sidebar beside a video.
  HOME_ITEMS: 'ytd-browse[page-subtype="home"] ytd-rich-item-renderer',
  SIDE_ITEMS: '#related ytd-compact-video-renderer, #related yt-lockup-view-model, ytd-watch-next-secondary-results-renderer yt-lockup-view-model',
  // Search results: only excluded channels are taken out here (the category filter leaves search alone).
  SEARCH_ITEMS: 'ytd-search ytd-video-renderer, ytd-search yt-lockup-view-model',

  SHORTS_CSS: `
    ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer, ytd-reel-item-renderer,
    ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
    ytd-rich-item-renderer:has(a[href^="/shorts/"]), ytd-video-renderer:has(a[href^="/shorts/"]),
    ytd-grid-video-renderer:has(a[href^="/shorts/"]), ytd-compact-video-renderer:has(a[href^="/shorts/"]),
    yt-lockup-view-model:has(a[href^="/shorts/"]), ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2,
    grid-shelf-view-model:has(ytm-shorts-lockup-view-model), ytd-item-section-renderer:has(ytd-reel-shelf-renderer),
    ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
    yt-tab-shape[tab-title="Shorts"], tp-yt-paper-tab:has([title="Shorts"]),
    yt-chip-cloud-chip-renderer:has(a[title="Shorts"])
    { display: none !important; }`,

  // Mix tiles (a stacked "collection" thumbnail plus a list=RD… link; playlists are list=PL…),
  // and the older mix tiles.
  MIXES_CSS: `
    html[data-anm-hide-mixes] ytd-rich-item-renderer:has(yt-collection-thumbnail-view-model):has(a[href*="list=RD"]),
    html[data-anm-hide-mixes] yt-lockup-view-model:has(yt-collection-thumbnail-view-model):has(a[href*="list=RD"]),
    html[data-anm-hide-mixes] ytd-radio-renderer, html[data-anm-hide-mixes] ytd-compact-radio-renderer
    { display: none !important; }`,

  isYouTube() {
    return ANM.DEV_FORCE_YOUTUBE || /(^|\.)youtube\.com$/.test(location.hostname);
  },

  start(settings) {
    if (!this.isYouTube() || window.top !== window) return;
    this.settings = settings;
    this.surpriseCount = 0;
    this.hidden = 0;
    this.showAll = false;
    this.matchers = ANM.ytMatchers(settings.ytCategories || [], settings.ytCustomWords);
    this.blockers = ANM.ytMatchers(settings.ytBlockCategories || [], settings.ytBlockWords);
    this.epoch = 0; // bumped when settings change, so every tile is decided again

    if (settings.ytShortsAsVideos) this.redirectShorts();
    this.injectStyle();
    this.startReporting();

    const run = () => ANM.whenIdle ? ANM.whenIdle(() => this.filter()) : this.filter();
    let timer = null;
    const schedule = () => { if (!timer) timer = setTimeout(() => { timer = null; run(); }, 350); };
    this.schedule = schedule;
    // Excluded channels and categories update live (e.g. a channel excluded from the Focus screen).
    ANM.onSettingsChanged((next) => this.update(next));
    const begin = () => {
      new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
      run();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
    // YouTube is a single-page app: these fire on every in-app navigation.
    window.addEventListener('yt-navigate-start', () => { if (settings.ytShortsAsVideos) this.redirectShorts(); });
    window.addEventListener('yt-navigate-finish', () => {
      if (settings.ytShortsAsVideos) this.redirectShorts();
      this.hidden = 0;
      this.updateBanner();
      this.report();
      schedule();
    });
  },

  update(next) {
    this.settings = next;
    document.documentElement.toggleAttribute('data-anm-hide-mixes', !!next.ytHideMixes);
    this.matchers = ANM.ytMatchers(next.ytCategories || [], next.ytCustomWords);
    this.blockers = ANM.ytMatchers(next.ytBlockCategories || [], next.ytBlockWords);
    this.epoch++;
    this.hidden = 0;
    this.updateBanner();
    this.schedule();
  },

  redirectShorts() {
    const m = location.pathname.match(/^\/shorts\/([\w-]{6,})/);
    if (m) location.replace(`/watch?v=${m[1]}`);
  },

  injectStyle() {
    const style = document.createElement('style');
    style.id = 'anm-youtube-calm';
    let css = '';
    if (this.settings.ytHideShorts) css += this.SHORTS_CSS;
    css += this.MIXES_CSS;
    document.documentElement.toggleAttribute('data-anm-hide-mixes', !!this.settings.ytHideMixes);
    // Filtered-out recommendations are hidden; "something different" picks get a little tag.
    css += `
      html:not([data-anm-yt-all]) [data-anm-yt="hide"] { display: none !important; }
      [data-anm-yt="surprise"] { position: relative; }
      html:not([data-anm-yt-all]) ytd-rich-item-renderer[data-anm-yt="surprise"]::before {
        content: "✨ something different"; position: absolute; z-index: 5; top: 8px; left: 8px; padding: 3px 9px;
        border-radius: 999px; background: rgba(255,255,255,.92); color: #8a5a73; font: 600 12px/1.3 Roboto, system-ui, sans-serif;
        box-shadow: 0 1px 4px rgba(0,0,0,.2); pointer-events: none;
      }`;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  },

  /* ---------- time tracking reports ---------- */

  mode() {
    const p = location.pathname;
    return p.startsWith('/shorts') ? 'shorts' : p === '/watch' ? 'watch' : 'browse';
  },

  playing() {
    return [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended && v.readyState > 2);
  },

  startReporting() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    const report = () => this.report();
    // Media events don't bubble, but they can be caught on the way down.
    ['play', 'playing', 'pause', 'ended', 'emptied'].forEach((ev) => document.addEventListener(ev, report, true));
    document.addEventListener('visibilitychange', report);
    setInterval(report, 20000);
    report();
  },

  report() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    const mode = this.mode(), playing = this.playing();
    if (this.last && this.last.mode === mode && this.last.playing === playing) return;
    this.last = { mode, playing };
    try { chrome.runtime.sendMessage({ type: 'ytState', mode, playing }).catch(() => {}); } catch (e) {}
  },

  /* ---------- category filter ---------- */

  filter() {
    const s = this.settings;
    const excluded = s.ytExcludedChannels || [];
    const useCats = s.ytFilterOn && this.matchers.length;
    if (!useCats && !excluded.length && !this.blockers.length && !this.epoch) return;
    const selectors = [this.HOME_ITEMS, this.SIDE_ITEMS, this.SEARCH_ITEMS];
    let changed = false;
    for (const item of document.querySelectorAll(selectors.join(','))) {
      // Skip YouTube's own ad tiles and loading placeholders.
      const text = this.textOf(item);
      if (text.length < 8) continue;
      const sig = this.epoch + '|' + text.slice(0, 120);
      if (item.dataset.anmSig === sig) continue; // already decided (YouTube reuses tiles, so re-check if text changed)
      item.dataset.anmSig = sig;
      const home = item.matches(this.HOME_ITEMS), side = !home && item.matches(this.SIDE_ITEMS);
      const cats = useCats && (home || (side && s.ytFilterSidebar));
      let verdict = 'keep';
      const tile = excluded.length ? this.readTile(item) : null;
      if (tile && ANM.ytIsExcluded(excluded, tile.channel)) verdict = 'hide';
      // "Never show" categories: kept off the home page and "Up next" (searches you type are left alone).
      else if ((home || side) && this.blockers.some((m) => m.re.test(text))) verdict = 'hide';
      else if (cats && !this.matchers.find((m) => m.re.test(text))) {
        this.surpriseCount++;
        verdict = s.ytSurprise && this.surpriseCount % s.ytSurprise === 0 ? 'surprise' : 'hide';
      }
      if (item.dataset.anmYt !== verdict) {
        if (verdict === 'hide' && item.dataset.anmYt !== 'hide') this.hidden++;
        item.dataset.anmYt = verdict;
        changed = true;
      }
    }
    if (changed) this.updateBanner();
  },

  // What a recommendation / search tile shows, from YouTube's current tiles (yt-lockup-view-model)
  // and the older ytd-*-renderer ones. Returns null for ads and loading placeholders, and
  // { short: true } for Shorts. Also used by the Focus screen to read the home feed.
  readTile(item) {
    if (item.querySelector('ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-display-ad-renderer, ad-badge-view-model, feed-ad-metadata-view-model')) return null;
    const link = item.querySelector('a[href*="/watch?v="], a[href^="/shorts/"]');
    if (!link) return null;
    const href = link.getAttribute('href');
    if (href.startsWith('/shorts/')) return { short: true };
    let url;
    try { url = new URL(href, location.origin); } catch (e) { return null; }
    const id = url.searchParams.get('v');
    if (!id) return null;
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const titleEl = item.querySelector('h3[title], a#video-title-link[title], #video-title[title], #video-title, h3 a');
    const title = clean(titleEl && (titleEl.getAttribute('title') || titleEl.textContent));
    if (!title) return null;

    // Channel: a link to it (home, search), else the avatar's label, else the first metadata line.
    const channel = {};
    for (const a of item.querySelectorAll('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]')) {
      const h = a.getAttribute('href');
      if (!channel.handle && h.startsWith('/@')) channel.handle = decodeURIComponent(h.slice(1).split(/[/?]/)[0]);
      if (!channel.id && h.startsWith('/channel/')) channel.id = h.slice(9).split(/[/?]/)[0];
      if (!channel.name && clean(a.textContent)) channel.name = clean(a.textContent);
    }
    const avatar = item.querySelector('[aria-label^="Go to channel"]');
    if (!channel.name && avatar) channel.name = clean(avatar.getAttribute('aria-label').replace(/^Go to channel/, ''));
    const rows = [...item.querySelectorAll('.ytContentMetadataViewModelMetadataRow, yt-content-metadata-view-model > div')]
      .map((r) => clean(r.textContent)).filter(Boolean);
    if (!channel.name) {
      const n = item.querySelector('ytd-channel-name #text, #channel-name #text');
      channel.name = clean(n ? n.textContent : rows[0]);
    }
    const metaLine = item.querySelector('#metadata-line');
    const lineParts = metaLine ? [...metaLine.querySelectorAll('span')].filter((sp) => !sp.querySelector('span'))
      .map((sp) => clean(sp.textContent)).filter((t) => t && !/^[•·]$/.test(t))
      .map((t) => (/^[\d.,]+\s?[KMB]?$/i.test(t) ? t + ' views' : t)) : [];
    const meta = rows.length > 1 ? rows.slice(1).join(' · ') : lineParts.join(' · ');
    const img = item.querySelector('a[href*="/watch?v="] img[src^="https://i.ytimg.com/"]');
    const badge = item.querySelector('yt-thumbnail-bottom-overlay-view-model badge-shape, ytd-thumbnail-overlay-time-status-renderer #text, .ytBadgeShapeText');
    return {
      id, title, meta,
      href: url.pathname + url.search,
      list: url.searchParams.get('list') || '',
      mix: !!item.querySelector('yt-collection-thumbnail-view-model, ytd-thumbnail-overlay-bottom-panel-renderer') && /[?&]list=RD/.test(href),
      length: clean(badge && badge.textContent),
      thumb: img ? img.getAttribute('src') : '',
      channel: channel.name || channel.handle ? channel : null
    };
  },

  // The tile's visible words (title, channel…) with a space between each piece of text, so
  // "Explained" + "Finance Daily" doesn't run together into "ExplainedFinance".
  textOf(item) {
    const parts = [];
    let len = 0;
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n && len < 500; n = walker.nextNode()) {
      const t = n.nodeValue.trim();
      if (t) { parts.push(t); len += t.length + 1; }
    }
    return parts.join(' ').replace(/\s+/g, ' ').slice(0, 500);
  },

  // A little note on the home page: what's being shown, and a way to see everything for now.
  updateBanner() {
    const onHome = location.pathname === '/' || location.pathname === '';
    const s = this.settings;
    if (!this.banner) {
      this.banner = document.createElement('anm-yt-banner');
      const root = this.banner.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host{all:initial}
        .b{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:2100;display:flex;gap:10px;align-items:center;
          max-width:min(92vw,760px);padding:8px 10px 8px 14px;border-radius:999px;background:#fff4f8;color:#5b3a4a;
          box-shadow:0 4px 18px rgba(0,0,0,.14);font:600 13px/1.3 ui-rounded,system-ui,sans-serif;border:1.5px solid #f7c9da}
        .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        button{all:unset;cursor:pointer;flex:none;padding:5px 12px;border-radius:999px;background:#f27aa6;color:#fff;font:700 12px/1.2 ui-rounded,system-ui,sans-serif}
        button:focus-visible{outline:2px solid #f27aa6;outline-offset:2px}
        .x{background:transparent;color:#a5808f;padding:5px 8px}
      </style><div class="b" role="status"><span class="t"></span><button class="all"></button><button class="x" aria-label="Hide this note">×</button></div>`;
      root.querySelector('.all').addEventListener('click', () => {
        this.showAll = !this.showAll;
        document.documentElement.toggleAttribute('data-anm-yt-all', this.showAll);
        this.updateBanner();
      });
      root.querySelector('.x').addEventListener('click', () => { this.bannerClosed = true; this.updateBanner(); });
      document.documentElement.appendChild(this.banner);
    }
    const focusUp = document.documentElement.hasAttribute('data-anm-focus');
    const show = onHome && s.ytFilterOn && this.matchers.length && !this.bannerClosed && !focusUp;
    this.banner.style.display = show ? '' : 'none';
    if (!show) return;
    const root = this.banner.shadowRoot;
    const names = this.matchers.map((m) => `${m.emoji} ${m.name}`).join(' · ');
    root.querySelector('.t').textContent = this.showAll
      ? 'Showing everything for now'
      : `🐰 Just: ${names}${this.hidden ? ` · ${this.hidden} others hidden` : ''}`;
    root.querySelector('.all').textContent = this.showAll ? 'Filter again' : 'Show all';
  }
};
