// Settings shared by the background worker, content scripts, popup and options page.
// Falls back to localStorage when the chrome.storage API is missing (dev preview pages).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.DEFAULTS = {
  enabled: true,
  theme: 'buddy',          // buddy | minimal | midnight | garden | retro
  adStyle: 'placeholder',  // placeholder | calm | collapse | seasons
  season: 'auto',          // auto | spring | summer | fall | winter (for the seasons style)
  popupMode: 'dock',       // dock | block | allow
  dockSide: 'right',       // right | left
  googleMode: 'collapse',  // collapse | bottom | hide | off
  amazonFocus: false,      // Amazon: just a search box, then results without ads, banners and suggestions (content/amazon.js)
  networkBlocking: true,
  videoAds: true,          // fast-forward YouTube ads
  allowlist: [],           // hostnames where Browser Buddy is paused

  // Pinned apps (apps.js, content/apps-dock.js): circles on every page that jump to these sites' tabs.
  appsOn: true,
  apps: [
    { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/' },
    { id: 'messenger', name: 'Messenger', url: 'https://www.messenger.com/' },
    { id: 'whatsapp', name: 'WhatsApp', url: 'https://web.whatsapp.com/' }
  ],
  appsTheme: 'same',       // the dock's own look: same (as Browser Buddy) | clean | cleanDark | paper | any theme
  appsStyle: 'original',   // icon design: original (the site's logo) | flat | minimal (ANM.ICON_STYLES)
  appsSize: 'medium',      // small | medium | large (ANM.APP_SIZES)
  appsLogo: 'original',    // icon colours: original (each app's own) | mono (black, or white on a dark look) | pink | theme | custom
  appsLogoColor: '#7c5cff', // for custom
  appsBadge: 'red',        // unread badge colour: red | theme | quiet (grey). What each app shows is its own `alert` (ANM.APP_ALERTS)
  appsSide: 'right',       // right | left
  appsY: null,             // where along the edge (0 = top, 1 = bottom) after you drag it; null = the middle
  appsTuck: false,         // slide the dock to the edge until you point at it
  appsPin: true,           // pin app tabs in Chrome's tab strip
  appsOpenAtStartup: false,

  // One tab per site: opening one of these when it's already open switches to that tab (one-tab.js).
  // An entry is a site ("messenger.com") or a site and path ("yourname.github.io/my-app").
  oneTabOn: true,
  oneTabSites: ['messenger.com', 'web.whatsapp.com', 'facebook.com', 'instagram.com', 'x.com', 'reddit.com',
    'tiktok.com', 'linkedin.com', 'threads.net', 'discord.com'],

  // Time reminders: during a time window, a full-screen clock checks in so hours don't slip by.
  // [{ id, label, note, start: '23:00', end: '06:00', every: 30 (minutes; 0 = just once), days: [0..6], on }]
  // days = the days a window starts on (0 = Sunday); empty = every day. end <= start means it runs past midnight.
  reminders: [],
  reminderHeadsUp: true,   // small heads-up 10 minutes before a window starts
  reminderChallenge: 'hold', // hold | type | wait | math: what it takes to dismiss
  reminderPhrase: "I'm wrapping up for tonight",
  reminderSnoozeMin: 10,   // first snooze; each one after is half as long
  reminderMaxSnoozes: 2,
  reminderLook: { preset: 'night', clock: '12', font: 'rounded', seconds: false, date: true },

  // Time tracking (stays on this computer) and daily limits.
  trackingOn: true,
  shortsLimit: 15,         // minutes of Shorts per day before a nudge; 0 = no limit
  youtubeLimit: 0,         // minutes of YouTube per day; 0 = no limit
  siteLimits: [],          // [{ host: 'reddit.com', minutes: 30 }]

  // YouTube calm mode
  ytHideShorts: true,      // hide Shorts shelves, tabs and Shorts in feeds
  ytShortsAsVideos: false, // open Shorts links as regular videos (no endless swipe)
  ytBlockCategories: [],   // "never show": categories kept out of roulette and YouTube's recommendations
  ytBlockWords: '',        // …and your own words, comma separated
  ytHideMixes: true,       // no YouTube Mixes (endless auto-made playlists): never picked by Focus, hidden from recommendations
  ytFilterOn: true,        // only recommend videos from the categories below
  ytCategories: ['music', 'cooking', 'informative', 'nature', 'travel'],
  ytCustomWords: '',       // extra keywords, comma separated
  ytSurprise: 5,           // let 1 in N other videos through (0 = none)
  ytFilterSidebar: true,   // also filter "Up next" beside videos

  // YouTube Focus: youtube.com's home page (and search results) become a calm screen instead.
  ytFocusOn: true,
  ytFocusMode: 'search',   // search (a plain search bar, a few results at a time) | roulette (a few random picks) | saved (your starred videos) | later (Watch later)
  ytLaterSource: 'focus',  // the Watch later tab shows: focus (our own list, chrome.storage.local ytLater) | youtube (your account's list)
  ytStrict: 'off',         // Extra focus: off | one (one video, then a rest) | list (only Watch later and Saved) | timed (videos only inside a session)
  ytStrictRest: 30,        // One thing: minutes YouTube rests once you're done
  ytFocusTheme: 'same',    // same (as Browser Buddy) | a Focus-only look (clean, cleanDark, paper) | any Browser Buddy theme
  ytMySetup: null,         // your own mix, kept when you try a quick setup (shared/quick-setups.js)
  ytCards: null,           // how videos look on the Focus screen: { corners, frame, shape, font, size, info } (shared/video-cards.js); null = Classic
  ytThumbSize: 'm',        // how big videos are on the Focus screen: s | m | l | xl
  ytTextSize: 'm',         // YouTube Focus text (titles, channels, buttons): m | l | xl | xxl
  ytCommentSize: 'm',      // comments beside a video: m | l | xl | xxl
  // Search categories (chips under the search bar), in order: [{ id, emoji, label, q, recent }].
  // null until first edited; until then they come from the two older settings below.
  ytFocusCategories: null,
  ytFocusChips: ['focusmusic', 'ambience', 'educational', 'news', 'popculture', 'podcasts'], // (older) built-in chips picked
  ytFocusCustomChips: '',  // (older) your own chips, comma separated
  ytFocusPerSet: 4,        // search: results shown at a time
  ytFocusMaxSets: 5,       // search: "show others" sets per search before it asks for new words
  ytFocusUploaded: 'any',  // search: when videos were uploaded: any | today | week | month | year (also picked on the Focus screen)
  ytRouletteCount: 3,      // roulette: picks on screen (1–6)
  ytRouletteSpins: 5,      // roulette: "Hit me" spins per hour (0 = no limit)
  ytRouletteSource: 'feed', // feed (your YouTube home feed) | topics (searches your calm-mode categories)
  ytOneTab: true,          // while Focus is on, opening YouTube in another tab switches to the YouTube tab you have
  ytBarStay: 0,            // clean player: seconds the top bar shows when a video opens (0 = only when you point at the top, -1 = always)
  ytPageBg: '',            // Focus screen and clean player: your own background colour, '#rrggbb' ('' = the look's)
  ytCommentStyle: 'list',  // comments beside a video: list (scroll them), roll (up the side by themselves), ticker (a moving line under the video)
  ytCommentSpeed: 'm',     // rolling comments: xs | s | m | f | xf
  ytCommentMinimal: false, // comments without names and dates: a little person, the comment, its likes
  ytCommentInk: '',        // around a video (title, buttons, comments): your own text colour ('' = picked to suit the background)
  ytFocusEndReturn: true,  // while Focus is on, when a video ends: a 10-second ring, then back to Focus search
  ytFocusCleanPlayer: true, // while Focus is on, video pages show just the player (no description, Up next; comments on request)
  ytFocusComments: true,   // while Focus is on, comments can be opened beside a video (false = no comments anywhere on YouTube)
  ytFocusHideWatchRecs: true, // while Focus is on, hide "Up next" and end-of-video suggestions on video pages
  // Channels you never want suggested: [{ name, id, handle }]. Applies to Focus and to regular YouTube.
  ytExcludedChannels: []
};

ANM.hasChromeStorage = typeof chrome !== 'undefined' && !!(chrome.storage && chrome.storage.sync);

ANM.loadSettings = async function () {
  if (ANM.hasChromeStorage) {
    const stored = await chrome.storage.sync.get(ANM.DEFAULTS);
    return ANM.migrate({ ...ANM.DEFAULTS, ...stored });
  }
  try {
    return ANM.migrate({ ...ANM.DEFAULTS, ...JSON.parse(localStorage.getItem('anm-settings') || '{}') });
  } catch (e) {
    return { ...ANM.DEFAULTS };
  }
};

// "Sakura drift" became the spring option of "Seasons".
// Reminders used to be single times ({ time }); they're now windows. Keep the start time,
// give it a 3-hour window that checks in every 30 minutes.
ANM.migrate = function (s) {
  // Styles and themes that aren't in Browser Buddy.
  if (!['placeholder', 'calm', 'collapse', 'seasons', 'sakura'].includes(s.adStyle)) s.adStyle = 'placeholder';
  if (s.theme === 'bunny') s.theme = 'buddy';
  if (s.reminderLook && s.reminderLook.preset === 'bunny') s.reminderLook = { ...s.reminderLook, preset: 'pastel' };
  if (s.adStyle === 'sakura') { s.adStyle = 'seasons'; s.season = 'spring'; }
  s.reminders = (s.reminders || []).map((r) => {
    if (r.start) return r;
    const [h, m] = (r.time || '23:00').split(':').map(Number);
    const end = `${String((h + 3) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const { time, ...rest } = r;
    return { ...rest, start: r.time || '23:00', end, every: 30 };
  });
  return s;
};

ANM.saveSettings = async function (patch) {
  if (ANM.hasChromeStorage) return chrome.storage.sync.set(patch);
  const next = { ...(await ANM.loadSettings()), ...patch };
  try { localStorage.setItem('anm-settings', JSON.stringify(next)); } catch (e) {}
  ANM._devListeners.forEach((cb) => cb(next));
};

ANM._devListeners = [];
ANM.onSettingsChanged = function (cb) {
  if (ANM.hasChromeStorage) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') ANM.loadSettings().then(cb).catch(() => {});
    });
  } else {
    ANM._devListeners.push(cb);
  }
};

// True when the host (or a parent domain of it) is on the pause list.
ANM.isPaused = function (settings, host) {
  if (!host) return false;
  return settings.allowlist.some((h) => host === h || host.endsWith('.' + h));
};

// The pause list with `host` paused or not (unpausing also removes a parent domain that covers it).
ANM.pauseList = function (settings, host, paused) {
  const list = settings.allowlist.filter((h) => h !== host && !host.endsWith('.' + h));
  return paused ? [...list, host].sort() : list;
};

ANM.normalizeHost = function (input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s) return '';
  try {
    if (!/^[a-z]+:\/\//.test(s)) s = 'https://' + s;
    s = new URL(s).hostname;
  } catch (e) {
    return '';
  }
  return s.replace(/^www\./, '');
};

// A reminder's window that starts on the given day: { start, end } in ms, or null if it doesn't run that day.
ANM.reminderWindowOn = function (r, day) {
  if (r.days && r.days.length && !r.days.includes(day.getDay())) return null;
  const [sh, sm] = r.start.split(':').map(Number);
  const [eh, em] = r.end.split(':').map(Number);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm).getTime();
  let end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em).getTime();
  if (end <= start) end += 864e5; // runs past midnight
  return { start, end };
};

// The window we're in right now (it may have started yesterday), or null.
ANM.currentReminderWindow = function (r, now = Date.now()) {
  const d = new Date(now);
  for (const back of [0, 1]) {
    const w = ANM.reminderWindowOn(r, new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
    if (w && now >= w.start && now < w.end) return w;
  }
  return null;
};

// The window that's on now, or else the next one to start.
ANM.nextReminderWindow = function (r, now = Date.now()) {
  const cur = ANM.currentReminderWindow(r, now);
  if (cur) return { ...cur, now: true };
  const d = new Date(now);
  for (let add = 0; add < 8; add++) {
    const w = ANM.reminderWindowOn(r, new Date(d.getFullYear(), d.getMonth(), d.getDate() + add));
    if (w && w.start > now) return w;
  }
  return null;
};

// "2h 05m", "18m", "45s"
ANM.formatDuration = function (seconds) {
  const s = Math.round(seconds || 0);
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
};

ANM.dayKey = function (ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

ANM.hostMatches = (host, target) => !!host && (host === target || host.endsWith('.' + target));
ANM.isYouTubeHost = (host) => ANM.hostMatches(host, 'youtube.com');

ANM.clockLabel = function (ms, clock) {
  const t = ANM.formatTime(new Date(ms), clock);
  return t.time + (t.ampm ? ' ' + t.ampm : '');
};

ANM.formatTime = function (date, clock = '12', seconds = false) {
  let h = date.getHours();
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = seconds ? ':' + String(date.getSeconds()).padStart(2, '0') : '';
  if (clock === '24') return { time: `${String(h).padStart(2, '0')}:${mm}${ss}`, ampm: '' };
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return { time: `${h}:${mm}${ss}`, ampm };
};

// Some sites (ChatGPT, Greenhouse's job pages) rebuild the whole page as they load, <html> included,
// which throws away anything we've added. onPageRebuilt runs `fn` whenever there's a new <html>.
ANM.onPageRebuilt = function (fn) {
  let html = document.documentElement;
  new MutationObserver(() => {
    if (!document.documentElement || document.documentElement === html) return;
    html = document.documentElement;
    fn();
  }).observe(document, { childList: true });
};

// Puts `host` back on the page if the site removes it. Each time it waits longer (up to 5 seconds),
// so a site that keeps removing it doesn't end up in a tug of war.
ANM.keepOnPage = function (host) {
  let wait = 50, timer = null;
  const watch = () => {
    seen.disconnect();
    seen.observe(document, { childList: true });
    if (document.documentElement) seen.observe(document.documentElement, { childList: true });
  };
  const seen = new MutationObserver(() => {
    if (host.isConnected || timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (!host.isConnected && document.documentElement) document.documentElement.appendChild(host);
      watch();
    }, wait);
    wait = Math.min(5000, wait * 2);
  });
  watch();
};

// Opens the settings page, at one of its pages if given ("youtube", "apps"…), reusing the tab it's already open in.
ANM.openSettings = async function (page) {
  const url = chrome.runtime.getURL('options/options.html');
  const target = page ? url + '#' + page : url;
  try {
    const open = (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).find((c) => (c.documentUrl || '').split('#')[0] === url);
    if (open) {
      await chrome.tabs.update(open.tabId, page ? { active: true, url: target } : { active: true });
      await chrome.windows.update(open.windowId, { focused: true });
      return;
    }
  } catch (e) {}
  await chrome.tabs.create({ url: target });
};

ANM.assetURL = function (path) {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    return chrome.runtime.getURL(path);
  }
  return (ANM.DEV_BASE || '../') + path;
};

// Pinned apps whose logo is built in. Messenger puts a red alert on its tab icon without always
// putting a number in its title, so an icon taken from its tab can't be trusted to be the plain one.
ANM.MESSENGER_ICON = 'data:image/png;base64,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';
ANM.builtInAppIcon = function (url) {
  return ['messenger.com', 'facebook.com/messages'].some((x) => ANM.sitePatternMatches(ANM.parseSitePattern(x), url)) ? ANM.MESSENGER_ICON : '';
};

// What an app shows when it has something unread (apps[].alert; a number if not set).
ANM.APP_ALERTS = [['count', 'Number'], ['dot', 'Dot only'], ['off', 'Nothing']];
ANM.APP_BADGES = [['red', 'Red'], ['theme', 'Match the look'], ['quiet', 'Quiet grey']];

// The unread badge for an app, or null for none: { text (empty for a dot), label (for screen readers) }.
ANM.appBadge = function (alert, unread) {
  if (!unread || alert === 'off') return null;
  if (alert === 'dot') return { text: '', label: ', something unread' };
  return { text: unread > 99 ? '99+' : String(unread), label: `, ${unread} unread` };
};

// One tab per site: "messenger.com", "www.reddit.com/", "https://yourname.github.io/my-app/" →
// { host, path, key }. Subdomains count as the site (m.facebook.com is facebook.com).
ANM.parseSitePattern = function (input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z]+:\/\//.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, '');
    if (!host.includes('.')) return null;
    const path = u.pathname.replace(/\/+$/, '');
    return { host, path, key: host + path };
  } catch (e) {
    return null;
  }
};

ANM.sitePatternMatches = function (p, url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return false;
    const host = u.hostname.replace(/^www\./, '');
    if (host !== p.host && !host.endsWith('.' + p.host)) return false;
    const path = u.pathname.toLowerCase();
    return !p.path || path === p.path || path.startsWith(p.path + '/');
  } catch (e) {
    return false;
  }
};
