// Pinned apps (background): your short list of sites you keep open (YouTube, Messenger, WhatsApp,
// your projects…). Each one:
//  - is kept to one tab (one-tab.js treats every app as a site on its list)
//  - gets a circle in the dock on the right of every page (content/apps-dock.js) and in the toolbar
//    popup; clicking jumps to its tab in whatever window it's in, or opens it if it isn't open
//  - is pinned in Chrome's tab strip (optional), and can open when Chrome starts (optional)
//  - ⌥1–⌥4 (Alt+1–4) jump to your first four apps (change them at chrome://extensions/shortcuts)
//  - "Bring my apps here" (dock and popup) moves app tabs from other windows into the one you're in
// Icons: some sites (WhatsApp, Messenger) swap their tab icon for one with the unread number on it,
// and Chrome's icon cache keeps whichever it saw last. So each app's icon is kept here: its
// standard /favicon.ico if that's sharp, or else the best its own page lists (YouTube's favicon.ico is
// only 16×16, its page has a 144×144). Only if those are small, the one on its tab, taken while the
// title shows no unread count.
// The unread number is shown by the dock's own badge instead. Messenger's logo is built in
// (ANM.builtInAppIcon): its tab icon can carry an alert while its title shows no number.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Apps = {
  list(s) {
    if (!s.appsOn) return [];
    return (s.apps || []).map((a) => ({ ...a, pattern: ANM.parseSitePattern(a.url) })).filter((a) => a.pattern);
  },

  matches(app, url) {
    return !!url && ANM.sitePatternMatches(app.pattern, url);
  },

  // "(3) Messenger", "Inbox (12) - me@example.com - Gmail": the number a site puts in its tab title.
  // Only in those two places: elsewhere it's part of a name ("Book club (2024)", "Song (2019) - YouTube").
  unread(title) {
    const t = String(title || '');
    const m = t.match(/^\s*\((\d{1,4})\+?\)/) || t.match(/^[^()]*\(([\d,]{1,7})\+?\) - \S+@\S+/);
    return m ? +m[1].replace(/,/g, '') : 0;
  },

  // Sites flash their tab title while something's unread: "(1) Messenger", "Jane messaged you",
  // "(1) Messenger"… Read as is, the badge would flash too. So a count that goes missing is kept:
  //  - not at all if you're looking at the tab (you've seen it), or the tab is gone
  //  - 3 seconds if the title is the same but for the number ("Messenger"): it's been read elsewhere
  //  - 75 seconds otherwise, or if this title has flashed that way before. (Chrome lets a tab in the
  //    background change its title only once a minute, so the number can take that long to return.)
  // held: { [tabId]: { n, base, gone (when it went missing), same, blinks } }
  HOLD: { read: 3000, flashing: 75000 },

  steady(held, id, title, looking, now) {
    const n = this.unread(title), was = held[id];
    const plain = (t) => String(t || '').replace(/\(\d[\d,]*\+?\)/, '').replace(/\s+/g, ' ').trim();
    if (n) {
      held[id] = { n, base: plain(title), blinks: !!was && (was.blinks || !!(was.gone && was.same)) };
      return n;
    }
    if (!was) return 0;
    if (looking) { delete held[id]; return 0; }
    was.same = plain(title) === was.base;
    if (!was.gone) was.gone = now;
    if (now - was.gone >= this.holdFor(was)) { delete held[id]; return 0; }
    return was.n;
  },

  holdFor(h) { return h.same && !h.blinks ? this.HOLD.read : this.HOLD.flashing; },

  // Every tab, with its steadied count as `unread`.
  async tabs(apps) {
    await this.heldReady;
    const [tabs, win] = await Promise.all([chrome.tabs.query({}), chrome.windows.getLastFocused().catch(() => null)]);
    const now = Date.now(), before = JSON.stringify(this.held), mine = new Set();
    for (const t of tabs) {
      if (!apps.some((a) => this.matches(a, t.url || t.pendingUrl))) continue;
      mine.add(String(t.id));
      t.unread = this.steady(this.held, t.id, t.title, !!(t.active && win && win.focused && win.id === t.windowId), now);
    }
    for (const id of Object.keys(this.held)) if (!mine.has(id)) delete this.held[id];
    // Kept for when Chrome puts this worker to sleep between two flashes.
    if (JSON.stringify(this.held) !== before) chrome.storage.session.set({ appsHeld: this.held }).catch(() => {});
    // Look again when the next one runs out. (The worker may be asleep by then, so an alarm for long waits.)
    const ends = Object.values(this.held).filter((h) => h.gone).map((h) => h.gone + this.holdFor(h));
    if (ends.length) {
      const wait = Math.max(50, Math.min(...ends) - now + 50);
      clearTimeout(this.holdTimer);
      if (wait < 20000) this.holdTimer = setTimeout(() => this.broadcastSoon(), wait);
      else chrome.alarms.create('appsUnread', { when: now + wait });
    }
    return tabs;
  },

  // What the dock shows, for the tab it's drawn in (`here`).
  state(apps, tabs, here) {
    return apps.map((a) => {
      const mine = tabs.filter((t) => this.matches(a, t.url || t.pendingUrl) && (!here || !!t.incognito === !!here.incognito));
      return {
        id: a.id, name: a.name, url: a.url,
        open: mine.length > 0,
        unread: mine.reduce((n, t) => Math.max(n, t.unread || 0), 0),
        here: !!(here && mine.some((t) => t.id === here.id)),
        elsewhere: !!(here && mine.some((t) => t.windowId !== here.windowId)),
        icon: ANM.builtInAppIcon(a.url) || (this.icons && this.icons[a.id] && this.icons[a.id].src) || ''
      };
    });
  },

  /* ---------- wiring (background service worker only) ---------- */

  // Tab titles change often (unread counts); keep settings cached until they change.
  settings() {
    if (!this.cached) this.cached = ANM.loadSettings();
    return this.cached;
  },

  start() {
    this.pinnedByUs = new Set();
    this.icons = {};
    this.held = {};
    this.heldReady = chrome.storage.session.get({ appsHeld: {} }).then(({ appsHeld }) => { this.held = appsHeld || {}; }).catch(() => {});
    chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === 'appsUnread') this.broadcastSoon(); });
    this.iconsReady = chrome.storage.local.get({ appIcons: {} }).then(({ appIcons }) => { this.icons = appIcons || {}; this.ensureIcons(); }).catch(() => {});
    chrome.tabs.onUpdated.addListener((id, info, tab) => {
      if (info.url || info.title || info.status === 'complete') { this.maybePin(tab); this.broadcastSoon(); }
      if (info.favIconUrl || info.title || info.status === 'complete') this.captureIconSoon(tab);
    });
    chrome.tabs.onCreated.addListener(() => this.broadcastSoon());
    chrome.tabs.onRemoved.addListener((id) => { this.pinnedByUs.delete(id); this.broadcastSoon(); });
    chrome.tabs.onActivated.addListener(() => this.broadcastSoon());
    chrome.windows.onFocusChanged.addListener(() => this.broadcastSoon());
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') this.cached = null;
      if (area === 'sync' && (changes.apps || changes.appsOn || changes.appsPin)) { this.pinAll(); this.ensureIcons(); this.broadcastSoon(); }
    });
    if (chrome.commands) {
      chrome.commands.onCommand.addListener(async (command, tab) => {
        const m = command.match(/^app-(\d+)$/);
        if (!m) return;
        const apps = this.list(await this.settings());
        const app = apps[+m[1] - 1];
        if (app) this.jump(app.id, tab);
      });
    }
    chrome.runtime.onStartup.addListener(() => setTimeout(() => this.openAtStartup(), 4000));
  },

  // Move every app tab that's in another window into `target`'s window, in your app order, as they
  // are (no reload; a video keeps playing). Pinned ones stay pinned. Chrome closes a window left empty.
  async gather(target) {
    if (!target || !target.windowId) return 0;
    try {
      const win = await chrome.windows.get(target.windowId);
      if (win.type !== 'normal') return 0;
    } catch (e) { return 0; }
    const s = await this.settings();
    const tabs = await chrome.tabs.query({});
    const normal = new Map();
    let moved = 0;
    for (const app of this.list(s)) {
      const away = tabs.filter((t) => this.matches(app, t.url || t.pendingUrl) && t.windowId !== target.windowId && !!t.incognito === !!target.incognito);
      for (const t of away) {
        if (!normal.has(t.windowId)) {
          try { normal.set(t.windowId, (await chrome.windows.get(t.windowId)).type === 'normal'); } catch (e) { normal.set(t.windowId, false); }
        }
        if (!normal.get(t.windowId)) continue; // pop-ups and installed-app windows stay where they are
        try {
          const pin = t.pinned || s.appsPin;
          // Chrome won't move a pinned tab into another window's unpinned area: unpin, move, pin again.
          if (t.pinned) await chrome.tabs.update(t.id, { pinned: false });
          await chrome.tabs.move(t.id, { windowId: target.windowId, index: -1 });
          if (pin) {
            await chrome.tabs.update(t.id, { pinned: true });
            if (!t.pinned) this.pinnedByUs.add(t.id);
          }
          moved++;
        } catch (e) {}
      }
    }
    this.broadcastSoon();
    return moved;
  },

  /* ---------- clean icons ---------- */

  // A tab's icon becomes the app's icon only if, a moment later, the title still shows no unread
  // count and the icon hasn't changed (sites update the two separately).
  captureIconSoon(tab) {
    if (!tab || !tab.favIconUrl || this.unread(tab.title)) return;
    clearTimeout((this.iconTimers || (this.iconTimers = {}))[tab.id]);
    this.iconTimers[tab.id] = setTimeout(async () => {
      try {
        const t = await chrome.tabs.get(tab.id);
        if (!t.favIconUrl || t.favIconUrl !== tab.favIconUrl || this.unread(t.title)) return;
        const app = this.list(await this.settings()).find((a) => this.matches(a, t.url));
        if (!app || ANM.builtInAppIcon(app.url)) return;
        await this.iconsReady;
        const had = this.icons[app.id];
        if (this.held[t.id]) return; // its title is between two flashes: the icon may carry an alert
        if (had && had.v === this.ICON_V && (had.px >= this.SHARP || had.url === t.favIconUrl)) return;
        const icon = await this.loadIcon(t.favIconUrl);
        // (An icon kept from its tab is replaced by a newer one of the same size, if the site changes it.)
        if (icon && !(had && had.v === this.ICON_V && had.px > icon.px)) await this.setIcon(app.id, { ...icon, from: 'tab', appUrl: app.url });
      } catch (e) {}
    }, 1500);
  },

  ICON_V: 2,   // icons kept by older versions (v1: often 16×16) are looked up again
  SHARP: 64,   // pixels; the logo is about 26 wide, twice that on a sharp screen

  // Apps with no icon yet, or a small one from before: the best the site has. If that fails (offline),
  // what's there stays, and it's tried again a day later.
  async ensureIcons() {
    await this.iconsReady;
    const apps = this.list(await this.settings());
    for (const a of apps) {
      if (ANM.builtInAppIcon(a.url)) continue;
      const had = this.icons[a.id];
      const same = had && (!had.appUrl || had.appUrl === a.url); // (fetched again if you change the app's address)
      if (same && (had.v === this.ICON_V || Date.now() - (had.tried || 0) < 864e5)) continue;
      const icon = await this.siteIcon(a.url).catch(() => null);
      const now = this.icons[a.id]; // its tab may have given one meanwhile
      if (icon && !(now && now.v === this.ICON_V && now.appUrl === a.url && now.px >= icon.px)) await this.setIcon(a.id, { ...icon, from: 'site', appUrl: a.url });
      else if (!icon && now && now.v !== this.ICON_V) await this.setIcon(a.id, { ...now, tried: Date.now() });
    }
    // Forget icons of apps you've removed.
    const ids = new Set(apps.map((a) => a.id));
    let changed = false;
    for (const id of Object.keys(this.icons)) if (!ids.has(id)) { delete this.icons[id]; changed = true; }
    if (changed) chrome.storage.local.set({ appIcons: this.icons }).catch(() => {});
  },

  async setIcon(id, icon) {
    this.icons = { ...this.icons, [id]: { ...icon, at: Date.now() } };
    await chrome.storage.local.set({ appIcons: this.icons });
    this.broadcastSoon();
  },

  // The icons a page lists in its <head>, likely best first, then the standard /favicon.ico.
  iconLinks(html, base) {
    const out = [];
    for (const [tag] of String(html).matchAll(/<link\b[^>]*>/gi)) {
      const attr = (n) => { const m = tag.match(new RegExp('\\s' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[1] || m[2] || m[3] || '') : ''; };
      const rel = attr('rel').toLowerCase().split(/\s+/);
      const touch = rel.some((r) => r.startsWith('apple-touch-icon'));
      if (!touch && !rel.includes('icon')) continue; // (not mask-icon: that's a one-colour shape)
      let url;
      try { url = new URL(attr('href').replace(/&amp;/g, '&'), base).href; } catch (e) { continue; }
      const svg = /svg/i.test(attr('type')) || /\.svg(\?|$)|^data:image\/svg/i.test(url);
      const px = Math.max(0, ...attr('sizes').split(/\s+/).map((s) => parseInt(s, 10) || 0));
      // The tab icon's own shape, if it's sharp; then the home screen one (a filled square); then small ones.
      out.push({ url, rank: svg ? 3000 : touch ? 1000 + px : px >= this.SHARP ? 2000 + Math.min(px, 256) : px });
    }
    out.push({ url: new URL('/favicon.ico', base).href, rank: 500 });
    return out.sort((a, b) => b.rank - a.rank).map((x) => x.url).filter((u, i, all) => all.indexOf(u) === i);
  },

  // The first sharp icon a site offers, or else its biggest. The standard /favicon.ico goes first if
  // it's sharp: it's the logo people know, where a page's larger ones are often a small mark on a white
  // plate for phones (WhatsApp). Not for an app that's one part of a site (a github.io project).
  async siteIcon(appUrl) {
    let html = '', base = appUrl;
    if (new URL(appUrl).pathname === '/') {
      const icon = await this.loadIcon(new URL('/favicon.ico', appUrl).href).catch(() => null);
      if (icon && icon.px >= this.SHARP) return icon;
    }
    try {
      const res = await fetch(appUrl, { credentials: 'omit' });
      // Sent to another site to log in (Gmail → Google accounts)? That page's icon isn't this app's.
      if (res.ok && new URL(res.url).hostname.replace(/^www\./, '') === new URL(appUrl).hostname.replace(/^www\./, '')) { html = await res.text(); base = res.url; }
    } catch (e) {}
    let best = null;
    for (const url of this.iconLinks(html, base).slice(0, 6)) {
      const icon = await this.loadIcon(url).catch(() => null);
      if (icon && (!best || icon.px > best.px)) best = icon;
      if (best && best.px >= this.SHARP) break;
    }
    return best;
  },

  // { src, url, px (its width; an SVG is sharp at any size), v }
  async loadIcon(url) {
    const src = await this.toDataURL(url);
    if (!src) return null;
    let px = 0;
    if (/^data:image\/svg/i.test(src)) px = 4096;
    else {
      try { const pic = await createImageBitmap(await (await fetch(src)).blob()); px = pic.width; pic.close(); } catch (e) { return null; }
    }
    return { src, url, px, v: this.ICON_V };
  },

  // Icons are kept as data: URLs, so pages showing the dock never ask the site for them.
  async toDataURL(url) {
    if (/^data:image\//.test(url)) return url.length < 150000 ? url : '';
    if (!/^https?:/.test(url)) return '';
    const res = await fetch(url, { credentials: 'omit' });
    const type = (res.headers.get('content-type') || '').split(';')[0].trim() || 'image/x-icon';
    if (!res.ok || !/^image\//.test(type)) return '';
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > 100000) return '';
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(bin)}`;
  },

  async stateFor(here) {
    await this.iconsReady;
    const apps = this.list(await this.settings());
    return this.state(apps, await this.tabs(apps), here);
  },

  // Tell the dock in each window's front tab that something changed (an app opened or closed, an unread count).
  broadcastSoon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      try {
        const s = await this.settings();
        const apps = this.list(s);
        if (!apps.length) return;
        const tabs = await this.tabs(apps);
        for (const t of tabs.filter((x) => x.active)) {
          chrome.tabs.sendMessage(t.id, { type: 'appsState', apps: this.state(apps, tabs, t) }).catch(() => {});
        }
      } catch (e) {}
    }, 250);
  },

  // Jump to an app's tab (the one used most recently, in any window), or open it next to `from`.
  async jump(id, from, windowId) {
    const s = await this.settings();
    const app = this.list(s).find((a) => a.id === id);
    if (!app) return;
    const incognito = from ? !!from.incognito : false;
    const tabs = (await chrome.tabs.query({})).filter((t) => this.matches(app, t.url || t.pendingUrl) && !!t.incognito === incognito);
    if (tabs.length) {
      const t = tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      await chrome.tabs.update(t.id, { active: true });
      await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
      return;
    }
    const win = (from && from.windowId) || windowId;
    const tab = await chrome.tabs.create({ url: app.url, ...(win ? { windowId: win } : {}), pinned: !!s.appsPin, active: true });
    if (s.appsPin) this.pinnedByUs.add(tab.id);
  },

  // Pin an app's tab in the tab strip (once per app per window), and unpin ones we pinned that left it.
  async maybePin(tab) {
    if (!tab || !tab.url) return;
    const s = await this.settings();
    const app = this.list(s).find((a) => this.matches(a, tab.url));
    if (!app) {
      if (this.pinnedByUs.has(tab.id) && tab.pinned) { this.pinnedByUs.delete(tab.id); chrome.tabs.update(tab.id, { pinned: false }).catch(() => {}); }
      return;
    }
    if (!s.appsPin || tab.pinned) return;
    try {
      const win = await chrome.windows.get(tab.windowId);
      if (win.type !== 'normal') return;
      const others = await chrome.tabs.query({ windowId: tab.windowId, pinned: true });
      if (others.some((t) => t.id !== tab.id && this.matches(app, t.url))) return;
      await chrome.tabs.update(tab.id, { pinned: true });
      this.pinnedByUs.add(tab.id);
    } catch (e) {}
  },

  async pinAll() {
    for (const t of await chrome.tabs.query({})) await this.maybePin(t);
  },

  // "Open my apps when Chrome starts": any app not already open, pinned, in the background.
  async openAtStartup() {
    const s = await this.settings();
    if (!s.appsOpenAtStartup) return;
    const tabs = await chrome.tabs.query({});
    let win;
    try { win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch (e) { return; }
    for (const app of this.list(s)) {
      if (tabs.some((t) => this.matches(app, t.url || t.pendingUrl))) continue;
      const t = await chrome.tabs.create({ url: app.url, windowId: win.id, pinned: !!s.appsPin, active: false }).catch(() => null);
      if (t && s.appsPin) this.pinnedByUs.add(t.id);
    }
  }
};
