// Pinned apps (background): your short list of sites you keep open (YouTube, Messenger, WhatsApp,
// your projects…). Each one:
//  - is kept to one tab (one-tab.js treats every app as a site on its list)
//  - gets a circle in the dock on the right of every page (content/apps-dock.js) and in the toolbar
//    popup; clicking jumps to its tab in whatever window it's in, or opens it if it isn't open
//  - is pinned in Chrome's tab strip (optional), and can open when Chrome starts (optional)
//  - ⌥1–⌥4 (Alt+1–4) jump to your first four apps (change them at chrome://extensions/shortcuts)
//  - "Bring my apps here" (dock and popup) moves app tabs from other windows into the one you're in
// Icons: some sites (WhatsApp, Messenger) swap their tab icon for one with the unread number on it,
// and Chrome's icon cache keeps whichever it saw last. So each app's icon is kept here, taken from
// its tab only while the title shows no unread count, or else the site's standard /favicon.ico.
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

  // What the dock shows, for the tab it's drawn in (`here`).
  state(apps, tabs, here) {
    return apps.map((a) => {
      const mine = tabs.filter((t) => this.matches(a, t.url || t.pendingUrl) && (!here || !!t.incognito === !!here.incognito));
      return {
        id: a.id, name: a.name, url: a.url,
        open: mine.length > 0,
        unread: mine.reduce((n, t) => Math.max(n, this.unread(t.title)), 0),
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
        if (had && had.from === 'tab' && had.url === t.favIconUrl) return;
        const src = await this.toDataURL(t.favIconUrl);
        if (src) await this.setIcon(app.id, { src, url: t.favIconUrl, from: 'tab', appUrl: app.url });
      } catch (e) {}
    }, 1500);
  },

  // Apps with no icon yet: the site's standard one, until a tab of it has been seen without unread.
  async ensureIcons() {
    await this.iconsReady;
    const apps = this.list(await this.settings());
    for (const a of apps) {
      if (ANM.builtInAppIcon(a.url)) continue;
      const had = this.icons[a.id];
      if (had && (!had.appUrl || had.appUrl === a.url)) continue; // (fetched again if you change the app's address)
      try {
        const url = new URL('/favicon.ico', a.url).href;
        const src = await this.toDataURL(url);
        if (src) await this.setIcon(a.id, { src, url, from: 'site', appUrl: a.url });
      } catch (e) {}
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
    return this.state(apps, await chrome.tabs.query({}), here);
  },

  // Tell the dock in each window's front tab that something changed (an app opened or closed, an unread count).
  broadcastSoon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      try {
        const s = await this.settings();
        const apps = this.list(s);
        if (!apps.length) return;
        const tabs = await chrome.tabs.query({});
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
