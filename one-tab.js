// One tab per site: opening a site you already have open switches you to that tab instead.
//  - Your list (Settings → One tab per site): messenger.com, web.whatsapp.com, social sites, your own
//    projects (a site can include a path, e.g. yourname.github.io/my-app, so each project is its own).
//    You land on the tab you have, and a note there offers "Open a new tab anyway" for when you do
//    want a second one (so does the toolbar popup).
//  - Reddit: a link to a post, subreddit or search opens in the Reddit tab you have (Back returns to
//    what you were reading); only the bare home page just switches to it.
//  - YouTube (part of YouTube Focus): the same, except a link to a particular video, search or channel
//    opens in your YouTube tab, so you keep to one YouTube tab.
// The extra tab closes; if it was a tab you followed a link from, it goes back to that page instead.
// Sign-in pages, pop-up windows and installed-app windows are left alone.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.OneTab = {
  YT_HOSTS: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],

  isYouTube(url) {
    try {
      const u = new URL(url);
      return /^https?:$/.test(u.protocol) && this.YT_HOSTS.includes(u.hostname);
    } catch (e) {
      return false;
    }
  },

  isReddit(url) {
    try {
      return /(^|\.)reddit\.com$/.test(new URL(url).hostname);
    } catch (e) {
      return false;
    }
  },

  // Reddit's link tracker: only passes through on the way to another site, so it isn't a Reddit page.
  isPassThrough(url) {
    try {
      return new URL(url).hostname === 'out.reddit.com';
    } catch (e) {
      return false;
    }
  },

  // YouTube and Reddit: anything more than the bare home page is worth carrying over to the tab you have.
  isSpecific(url) {
    try {
      const u = new URL(url);
      if (u.hostname === 'youtu.be') return u.pathname.length > 1;
      return u.pathname !== '/' || u.searchParams.has('search_query') || u.searchParams.has('v');
    } catch (e) {
      return false;
    }
  },

  // A tab that showed nothing before (new tab page, blank): closing it loses nothing.
  isBlank(url) {
    return !url || /^(about:|chrome:\/\/newtab|chrome-search:|edge:\/\/newtab|chrome:\/\/new-tab-page)/.test(url);
  },

  // Signing in often bounces through these; switching tabs mid-way would break it.
  isSignIn(url) {
    try {
      const u = new URL(url);
      return /(^|[/._-])(login|log-in|signin|sign-in|signup|sign-up|oauth\d?|auth|sso|checkpoint|consent|authorize|two_step|2fa|verify|recover)([/._?-]|$)/i.test(u.pathname)
        || /^(accounts|login|auth|sso)\./.test(u.hostname);
    } catch (e) {
      return false;
    }
  },

  // The groups that get one tab each, from settings.
  groups(s) {
    const out = [];
    if (s.ytFocusOn && s.ytOneTab) out.push({ id: 'youtube', label: 'YouTube', youtube: true, test: (u) => this.isYouTube(u) });
    // Every pinned app is kept to one tab, even with the list below turned off.
    const seen = new Set();
    for (const a of ANM.Apps ? ANM.Apps.list(s) : []) {
      if (seen.has(a.pattern.key) || (a.pattern.host === 'youtube.com' && out.some((g) => g.youtube))) continue;
      seen.add(a.pattern.key);
      out.push({ id: 'site:' + a.pattern.key, label: a.name || a.pattern.key, test: (u) => ANM.sitePatternMatches(a.pattern, u) });
    }
    if (s.oneTabOn) {
      for (const entry of s.oneTabSites || []) {
        const p = ANM.parseSitePattern(entry);
        if (p && !seen.has(p.key)) { seen.add(p.key); out.push({ id: 'site:' + p.key, label: p.key, test: (u) => ANM.sitePatternMatches(p, u) }); }
      }
    }
    return out;
  },

  groupOf(groups, url) {
    if (!url || !/^https?:/.test(url) || this.isPassThrough(url)) return null;
    return groups.find((g) => g.test(url)) || null;
  },

  // What to do when tab `id` arrives at `url` (in `group`), given all open tabs.
  // Returns null (leave it) or { keep, carry, close } where close is 'remove' or 'back'.
  decide({ id, url, incognito, prev, created, group }, tabs) {
    const others = tabs.filter((t) => t.id !== id && !!t.incognito === !!incognito && group.test(t.pendingUrl || t.url || '') && !this.isPassThrough(t.pendingUrl || t.url));
    if (!others.length) return null;
    const keep = others.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
    return {
      keep,
      carry: (group.youtube || (this.isReddit(url) && (keep.pendingUrl || keep.url) !== url)) && this.isSpecific(url) ? url : null,
      close: created || this.isBlank(prev) ? 'remove' : 'back'
    };
  },

  /* ---------- wiring (background service worker only) ---------- */

  start() {
    this.where = new Map();    // tab id → the group it's in now ('' = none)
    this.last = new Map();     // tab id → its last URL
    this.created = new Set();  // tabs opened in the last 30 s
    this.allowed = new Map();  // tab id → group it may stay a second tab of ("Open a new tab anyway")
    this.allowNext = null;     // { url, until }: the tab we're about to open for "Open a new tab anyway"
    this.quietUntil = 0;
    this.ready = this.refresh();
    // Chrome reopening your last session can bring back several tabs of a site at once; leave those be.
    chrome.runtime.onStartup.addListener(() => { this.quietUntil = Date.now() + 15000; });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && (changes.oneTabOn || changes.oneTabSites || changes.ytOneTab || changes.ytFocusOn || changes.apps || changes.appsOn)) this.ready = this.refresh();
    });

    chrome.tabs.onCreated.addListener(async (tab) => {
      await this.ready;
      this.created.add(tab.id);
      setTimeout(() => this.created.delete(tab.id), 30000);
      const u = tab.pendingUrl || tab.url;
      if (u) this.arrive(tab, u);
    });
    chrome.tabs.onUpdated.addListener(async (id, info, tab) => {
      if (!info.url) return;
      await this.ready;
      this.arrive(tab, info.url);
    });
    chrome.tabs.onRemoved.addListener((id) => {
      for (const m of [this.where, this.last, this.allowed]) m.delete(id);
      this.created.delete(id);
    });
  },

  // The service worker can restart any time, and settings change: work out where every open tab is
  // now. Tabs already on a site count as "already there", so moving around inside a site is never
  // mistaken for opening it a second time.
  async refresh() {
    try {
      this.settings = await ANM.loadSettings();
      this.groupList = this.groups(this.settings);
      for (const t of await chrome.tabs.query({})) {
        const u = t.pendingUrl || t.url;
        if (u) this.last.set(t.id, u);
        const g = this.groupOf(this.groupList, u);
        this.where.set(t.id, g ? g.id : '');
      }
    } catch (e) {}
  },

  async arrive(tab, url) {
    const id = tab.id;
    const prev = this.last.get(id);
    this.last.set(id, url);
    const g = this.groupOf(this.groupList || [], url);
    const before = this.where.get(id) || '';
    this.where.set(id, g ? g.id : '');
    if (!g || g.id === before) return; // not one of yours, or moving around inside it
    if (this.allowed.get(id) === g.id) return;
    if (this.allowNext && this.allowNext.url === url && Date.now() < this.allowNext.until) {
      this.allowNext = null;
      this.allowed.set(id, g.id);
      return;
    }
    if (Date.now() < this.quietUntil || this.isSignIn(url)) return;
    try {
      const win = await chrome.windows.get(tab.windowId);
      if (win.type !== 'normal') return; // pop-ups (sign-in windows) and installed-app windows
    } catch (e) {}
    const plan = this.decide({ id, url, incognito: tab.incognito, prev: prev === url ? '' : prev, created: this.created.has(id), group: g },
      await chrome.tabs.query({}));
    if (!plan) return;
    try {
      if (plan.carry) await chrome.tabs.update(plan.keep.id, { url: plan.carry, active: true });
      else await chrome.tabs.update(plan.keep.id, { active: true });
      await chrome.windows.update(plan.keep.windowId, { focused: true });
    } catch (e) {
      return; // the tab we'd switch to is gone: leave the new one alone
    }
    if (!plan.carry) {
      const note = g.youtube
        ? { text: 'YouTube was already open, so here it is.' }
        : { text: `${g.label} was already open, so you're back here.`, url, button: 'Open a new tab anyway' };
      chrome.tabs.sendMessage(plan.keep.id, { type: 'oneTabNote', ...note }).catch(() => {});
    }
    this.where.set(id, '');
    if (plan.close === 'back') await chrome.tabs.goBack(id).catch(() => chrome.tabs.remove(id).catch(() => {}));
    else await chrome.tabs.remove(id).catch(() => {});
  },

  // "Open a new tab anyway" (from the note or the popup): a second tab of that site, left alone.
  openAnyway(url, nextToTab) {
    this.allowNext = { url, until: Date.now() + 10000 };
    return chrome.tabs.create({ url, index: nextToTab ? nextToTab.index + 1 : undefined });
  }
};
