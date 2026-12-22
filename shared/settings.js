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
  ytFocusMode: 'search',   // search (a plain search bar, a few results at a time) | roulette (a few random picks) | saved (your starred videos)
  ytFocusTheme: 'same',    // same (as Browser Buddy) | a Focus-only look (clean, cleanDark, paper) | any Browser Buddy theme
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
  ytFocusBarHide: 600,     // clean player: seconds before the top bar tucks away like a dock (0 = never)
  ytFocusEndReturn: true,  // while Focus is on, when a video ends: a 10-second ring, then back to Focus search
  ytFocusCleanPlayer: true, // while Focus is on, video pages show just the player (no comments, description, Up next)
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

ANM.assetURL = function (path) {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    return chrome.runtime.getURL(path);
  }
  return (ANM.DEV_BASE || '../') + path;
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
