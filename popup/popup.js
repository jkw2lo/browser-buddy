// The toolbar menu: this site, your pinned apps, and the everyday settings in five tabs.
// Everything saves as you click. What's rarely changed lives on the settings page.
const $ = (id) => document.getElementById(id);
const hasChrome = typeof chrome !== 'undefined' && !!chrome.tabs;
const TABS = {
  ads: 'All ad and pop-up settings', youtube: 'All YouTube settings', apps: 'All pinned app settings',
  time: 'All time settings', look: 'Customize looks in settings'
};
let settings, tab = null, host = '', view = 'ads';
let liveApps = [];     // what's open and unread, from the background
let pageStats;         // what was hidden on this page; null if Browser Buddy isn't running on it

/* ---------- helpers ---------- */

async function save(patch, redraw = true) {
  Object.assign(settings, patch);
  if (redraw) render();
  await ANM.saveSettings(patch);
}

function el(tag, attrs = {}, text = '') {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text) n.textContent = text;
  return n;
}

// One choice out of a few, as a row of buttons.
function radios(id, options, current, onPick) {
  const box = $(id);
  box.innerHTML = '';
  for (const o of options) {
    const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(o.id === current), 'data-key': id + ':' + o.id }, o.short || o.name);
    b.title = o.desc ? `${o.name}. ${o.desc}` : o.name;
    b.addEventListener('click', () => onPick(o.id));
    box.appendChild(b);
  }
}

function fill(id, choices, value) {
  const sel = $(id);
  sel.innerHTML = '';
  for (const [v, label] of choices) sel.appendChild(el('option', { value: v }, label));
  sel.value = String(value);
}

const matches = (pattern, url) => {
  const p = ANM.parseSitePattern(pattern);
  return !!p && ANM.sitePatternMatches(p, url);
};
const onWebPage = () => !!tab && /^https?:/.test(tab.url || '');
const thisApp = () => onWebPage() && (settings.apps || []).find((a) => matches(a.url, tab.url));
const send = (msg) => (hasChrome ? chrome.runtime.sendMessage(msg) : Promise.resolve(null)).catch(() => null);

// The page you're on only picks some changes up when it loads.
const showReload = () => { if (tab && host) $('reload').hidden = false; };

/* ---------- top: status, pinned apps, this site ---------- */

function applyTheme(theme) {
  const c = theme.colors, r = document.documentElement.style;
  const vars = { bg: c.bg, surface: c.surface, ink: c.ink, muted: c.muted, accent: c.accent,
    'accent-ink': c.accentInk, soft: c.soft, border: c.border, font: theme.font, radius: theme.radius };
  for (const [k, v] of Object.entries(vars)) r.setProperty('--' + k, v);
  r.colorScheme = ANM.isDarkTheme(theme) ? 'dark' : 'light';
  $('art').innerHTML = ANM.mascotHTML(theme, 'head');
}

function renderSite() {
  const paused = ANM.isPaused(settings, host);
  document.body.classList.toggle('off', !settings.enabled);
  $('enabled').checked = settings.enabled;
  $('siteOn').checked = !!host && !paused;
  $('siteOn').disabled = !host || !settings.enabled;
  $('status').textContent = !settings.enabled ? 'Taking a break everywhere' : paused ? 'Paused on this site' : 'Keeping things tidy';
  $('host').textContent = host || 'Not a web page';

  const count = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : '');
  const s = pageStats;
  const found = s && [count(s.ads, 'ad', 'ads'), count(s.popups, 'pop-up', 'pop-ups'), count(s.sponsored, 'sponsored result', 'sponsored results')].filter(Boolean);
  $('pageStats').textContent = !host ? "Browser Buddy doesn't run here"
    : !settings.enabled ? 'Off' : paused ? 'Paused here'
    : s === undefined ? '' : !s ? 'Reload the page to start tidying it'
    : found.length ? `Tidied ${found.join(', ')}` : 'Nothing to tidy yet';

  // Sites kept to one tab (and YouTube under Focus): a way to open a second one on purpose.
  $('anotherTab').hidden = !onWebPage() || !((ANM.isYouTubeHost(host) && settings.ytFocusOn && settings.ytOneTab)
    || (settings.oneTabOn && (settings.oneTabSites || []).some((x) => matches(x, tab.url)))
    || (settings.appsOn && thisApp()));
}

// The same circles as the bar on pages, here too (this works on Chrome's own pages, where the bar
// can't be drawn). Click to jump to that tab, or open it.
function renderAppsRow() {
  const apps = (settings.apps || []).filter((a) => ANM.parseSitePattern(a.url));
  const live = new Map(liveApps.map((a) => [a.id, a]));
  const row = $('appsRow'), here = thisApp();
  row.innerHTML = '';
  row.classList.toggle('no-dots', ANM.hideOpenDots(settings));
  apps.slice(0, 7).forEach((a, i) => {
    const s = live.get(a.id) || {};
    const b = el('button', { class: 'app' + (s.open ? ' open' : '') + (a === here ? ' here' : '') });
    const mark = ANM.appBadge(a.alert, s.unread);
    b.title = `${a.name}${mark ? mark.label : ''}${s.open ? '' : ' (opens it)'}${i < 4 ? '  ·  ⌥' + (i + 1) : ''}\n⌘-click for a new tab`;
    b.setAttribute('aria-label', b.title);
    if (hasChrome) {
      const img = el('img', { alt: '' });
      ANM.AppLogos.paint(img, s.icon || chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(a.url) + '&size=32', a.url, settings, ANM.getTheme(settings.theme));
      b.appendChild(img);
    }
    if (mark) b.appendChild(el('b', { class: `${settings.appsBadge || 'red'}${mark.text ? '' : ' dot'}` }, mark.text));
    const go = (fresh) => {
      send(fresh ? { type: 'oneTabOpen', url: a.url } : { type: 'appOpen', id: a.id, windowId: tab && tab.windowId });
      window.close();
    };
    b.addEventListener('click', (e) => go(e.metaKey || e.ctrlKey || e.shiftKey));
    b.addEventListener('auxclick', (e) => { if (e.button === 1) go(true); });
    row.appendChild(b);
  });
  if (onWebPage() && !here) {
    const add = el('button', { class: 'app add', title: `Add ${host} to my pinned apps`, 'aria-label': `Add ${host} to my pinned apps` }, '+');
    add.addEventListener('click', addThisSite);
    row.appendChild(add);
  }
  row.hidden = !settings.appsOn || !row.children.length;

  // Some app tabs are in other windows: bring them all into this one.
  const away = liveApps.filter((a) => a.elsewhere);
  $('gatherApps').hidden = !settings.appsOn || !away.length || !tab;
  $('gatherApps').title = away.map((a) => a.name).join(', ') + (away.length === 1 ? ' is' : ' are') + ' in another window';
}

async function addThisSite() {
  const u = new URL(tab.url);
  // Projects on github.io (and similar) live under a path: keep each its own app.
  const first = u.pathname.split('/').filter(Boolean)[0];
  const url = u.origin + (/\.github\.io$/.test(u.hostname) && first ? '/' + first + '/' : '/');
  const name = (tab.title || '').split(/ [-–|·] /)[0].replace(/^\(\d+\)\s*/, '').trim().slice(0, 30) || host;
  await save({ apps: [...(settings.apps || []), { id: 'a' + Math.random().toString(36).slice(2, 8), name, url }], appsOn: true });
  loadApps();
}

/* ---------- the five tabs ---------- */

function renderAds() {
  radios('adStyle', ANM.AD_STYLES, settings.adStyle, (id) => { save({ adStyle: id }); showReload(); });
  radios('popupMode', ANM.POPUP_MODES, settings.popupMode, (id) => { save({ popupMode: id }); showReload(); });
  radios('googleMode', ANM.GOOGLE_MODES, settings.googleMode, (id) => { save({ googleMode: id }); if (/(^|\.)google\./.test(host)) showReload(); });
}

function renderYouTube() {
  $('ytPaused').hidden = !ANM.isPaused(settings, 'youtube.com');
  $('focusOpts').hidden = !settings.ytFocusOn;
  const quick = ANM.quickSetup(settings);
  fill('quickSetup', [...(quick ? [] : [['', 'Pick one']]), ...ANM.quickList(settings).map((q) => [q.id, q.name])], quick || '');
  $('commentStyleRow').hidden = $('commentMinimalRow').hidden = $('commentSizeRow').hidden = !settings.ytFocusComments;
  fill('ytTextSize', ANM.TEXT_SIZES, ANM.sizeOf(ANM.TEXT_SIZES, settings.ytTextSize)[0]);
  $('commentSpeedRow').hidden = !settings.ytFocusComments || !['roll', 'ticker'].includes(settings.ytCommentStyle);
  fill('ytCommentSpeed', ANM.COMMENT_SPEEDS, ANM.sizeOf(ANM.COMMENT_SPEEDS, settings.ytCommentSpeed)[0]);
  fill('ytCommentStyle', ANM.COMMENT_STYLES, settings.ytCommentStyle || 'list');
  fill('ytCommentSize', ANM.COMMENT_SIZES, ANM.sizeOf(ANM.COMMENT_SIZES, settings.ytCommentSize)[0]);
  radios('ytFocusMode', ANM.FOCUS_MODES, settings.ytFocusMode, (id) => save({ ytFocusMode: id }));
  $('ytFocusMode').hidden = ['one', 'list'].includes(settings.ytStrict); // these open on their own screen
  fill('ytStrict', ANM.STRICT_MODES.map((m) => [m.id, m.name]), settings.ytStrict);
  fill('ytFocusUploaded', ANM.FOCUS_UPLOADED.map((u) => [u.id, u.label]), ANM.focusUploaded(settings.ytFocusUploaded).id);
}

function renderAppsTab() {
  const here = thisApp(), add = $('addApp');
  add.hidden = !onWebPage();
  add.textContent = here ? `Remove ${here.name} from my apps` : `Add ${host}`;
  $('appsOpts').hidden = !settings.appsOn;
  radios('appsSide', [{ id: 'left', name: 'Left' }, { id: 'right', name: 'Right' }], settings.appsSide, (id) => save({ appsSide: id }));
  radios('appsSize', ANM.APP_SIZES, settings.appsSize, (id) => save({ appsSize: id }));
  radios('appsStyle', ANM.ICON_STYLES, settings.appsStyle, (id) => save({ appsStyle: id }));
  radios('appsLogo', ANM.LOGO_STYLES, settings.appsLogo, (id) => save({ appsLogo: id }));
  $('logoColorRow').hidden = settings.appsLogo !== 'custom';
  $('appsLogoColor').value = settings.appsLogoColor;
}

function renderTime() {
  const limit = (id, value) => fill(id, ANM.LIMIT_CHOICES.some(([v]) => v === value) ? ANM.LIMIT_CHOICES : [...ANM.LIMIT_CHOICES, [value, value + ' min']], value);
  limit('youtubeLimit', settings.youtubeLimit);
  limit('shortsLimit', settings.shortsLimit);
  $('siteLimitRow').hidden = !host || ANM.isYouTubeHost(host);
  $('siteLimitName').textContent = host;
  limit('siteLimit', (settings.siteLimits.find((l) => l.host === host) || { minutes: 0 }).minutes);

  const ul = $('reminders'), clock = settings.reminderLook.clock;
  ul.innerHTML = '';
  for (const r of settings.reminders) {
    const update = (patch, redraw) => save({ reminders: settings.reminders.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) }, redraw);
    const li = el('li', { class: 'line' + (r.on ? '' : ' off') });
    const what = el('span', { class: 'what' });
    const w = r.on && ANM.nextReminderWindow(r);
    what.appendChild(el('b', {}, r.label + (w && w.now ? `, on until ${ANM.clockLabel(w.end, clock)}` : '')));
    const times = el('span', { class: 'times' });
    const time = (key, label) => {
      const i = el('input', { type: 'time', 'aria-label': `${r.label}: ${label}`, 'data-key': `r:${r.id}:${key}` });
      i.value = r[key];
      // Not redrawn: that would take you out of the field in the middle of typing.
      i.addEventListener('change', () => { if (i.value) update({ [key]: i.value }, false); });
      return i;
    };
    times.append(time('start', 'from'), 'to', time('end', 'until'));
    what.appendChild(times);
    const sw = el('label', { class: 'switch small' });
    const box = el('input', { type: 'checkbox', 'aria-label': `${r.label} on or off`, 'data-key': `r:${r.id}:on` });
    box.checked = r.on;
    box.addEventListener('change', () => update({ on: box.checked }));
    const track = el('span', { class: 'track' });
    track.appendChild(el('span', { class: 'thumb' }));
    sw.append(box, track);
    li.append(what, sw);
    ul.appendChild(li);
  }
  $('addReminder').textContent = settings.reminders.length ? 'Add a reminder' : 'Add a bedtime reminder, 11 PM to 6 AM';
}

function renderLook() {
  const box = $('swatches');
  box.innerHTML = '';
  for (const id of ANM.THEME_ORDER) {
    const t = ANM.THEMES[id];
    const b = el('button', { type: 'button', class: 'swatch', role: 'radio', 'aria-checked': String(settings.theme === id), 'data-key': 'theme:' + id, title: t.tagline });
    const pic = el('span', { class: 'pic' });
    pic.style.background = t.colors.soft;
    pic.style.color = t.colors.accent;
    pic.innerHTML = ANM.mascotHTML(t, 'head');
    b.append(pic, t.name);
    b.addEventListener('click', () => save({ theme: id }));
    box.appendChild(b);
  }
  const looks = ANM.lookChoices(settings).map(([id, name]) => [id, id === 'same' ? 'Same as theme' : name]);
  fill('appsTheme', looks, settings.appsTheme || 'same');
  $('appsThemeRow').hidden = !settings.appsOn;
  $('videoPresetRow').hidden = !settings.ytFocusOn;
  const look = ANM.videoPreset(settings);
  fill('videoPreset', [...Object.entries(ANM.VIDEO_PRESETS).map(([id, p]) => [id, p.name]), ...(look === 'custom' ? [['custom', 'Your own']] : [])], look);
}

/* ---------- drawing ---------- */

const SWITCHES = ['amazonFocus', 'ytFocusOn', 'ytFocusCleanPlayer', 'ytFocusComments', 'ytCommentMinimal', 'videoAds', 'ytHideShorts', 'ytFilterOn', 'appsOn', 'appsTuck'];

function render() {
  const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
  applyTheme(ANM.getTheme(settings.theme));
  for (const id of SWITCHES) $(id).checked = settings[id];
  renderSite();
  renderAppsRow();
  renderAds();
  renderYouTube();
  renderAppsTab();
  renderTime();
  renderLook();
  if (key) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus();
}

function show(id) {
  view = id;
  for (const t of Object.keys(TABS)) {
    $('tab-' + t).setAttribute('aria-selected', String(t === id));
    $('tab-' + t).tabIndex = t === id ? 0 : -1;
    $('p-' + t).hidden = t !== id;
  }
  $('more').textContent = TABS[id];
}

/* ---------- what's live: this page, open apps, today's time ---------- */

async function loadApps() {
  if (!hasChrome) return;
  liveApps = (await send({ type: 'appsState', tabId: tab && tab.id })) || [];
  renderAppsRow();
}

async function loadPageStats() {
  if (!hasChrome || !tab) return;
  // No answer: a browser page, the Web Store, or a tab opened before Browser Buddy was installed.
  const res = await chrome.tabs.sendMessage(tab.id, { type: 'getStats' }).catch(() => null);
  pageStats = res ? res.stats : null;
  renderSite();
  const { lifetime } = await chrome.storage.local.get({ lifetime: { ads: 0, popups: 0, sponsored: 0 } });
  const total = lifetime.ads + lifetime.popups + lifetime.sponsored;
  $('lifetime').hidden = !total;
  $('lifetime').textContent = `${total.toLocaleString()} things tidied up since you installed`;
}

async function loadToday() {
  if (!hasChrome || !settings.trackingOn) return;
  const { track } = await chrome.storage.local.get({ track: { days: {} } });
  const d = track.days[ANM.dayKey()];
  $('todayText').textContent = `Today ${ANM.formatDuration(d ? d.active : 0)}, YouTube ${ANM.formatDuration(d ? d.yt.shorts + d.yt.watching + d.yt.browsing : 0)}`;
  $('todayTime').hidden = false;
}

/* ---------- wiring ---------- */

function wire() {
  const setPaused = async (h, paused) => { await save({ allowlist: ANM.pauseList(settings, h, paused) }); };

  for (const id of SWITCHES) $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  $('videoAds').addEventListener('change', () => { if (ANM.isYouTubeHost(host)) showReload(); });
  for (const id of ['ytTextSize', 'ytCommentSize', 'ytCommentStyle', 'ytCommentSpeed']) $(id).addEventListener('change', (e) => save({ [id]: e.target.value }));
  $('quickSetup').addEventListener('change', (e) => { if (e.target.value) save(ANM.pickQuick(settings, e.target.value)); });
  $('videoPreset').addEventListener('change', (e) => { if (e.target.value !== 'custom') save(ANM.videoPresetSettings(e.target.value)); });
  for (const id of ['ytFocusUploaded', 'ytStrict', 'appsTheme', 'appsLogoColor']) $(id).addEventListener('change', (e) => save({ [id]: e.target.value }));
  for (const id of ['youtubeLimit', 'shortsLimit']) $(id).addEventListener('change', (e) => save({ [id]: +e.target.value }));

  $('enabled').addEventListener('change', (e) => { save({ enabled: e.target.checked }); showReload(); });
  $('siteOn').addEventListener('change', (e) => { setPaused(host, !e.target.checked); showReload(); });
  $('ytUnpause').addEventListener('click', () => { setPaused('youtube.com', false); if (ANM.isYouTubeHost(host)) showReload(); });
  $('reload').addEventListener('click', () => { chrome.tabs.reload(tab.id); window.close(); });
  $('anotherTab').addEventListener('click', () => { send({ type: 'oneTabOpen', url: tab.url }); window.close(); });
  $('gatherApps').addEventListener('click', async (e) => { e.target.disabled = true; await send({ type: 'appsGather', tabId: tab.id }); window.close(); });
  $('addApp').addEventListener('click', () => {
    const here = thisApp();
    if (here) save({ apps: settings.apps.filter((a) => a !== here) }); else addThisSite();
  });
  $('siteLimit').addEventListener('change', (e) => {
    const rest = settings.siteLimits.filter((l) => l.host !== host), minutes = +e.target.value;
    save({ siteLimits: minutes ? [...rest, { host, minutes }] : rest });
  });
  $('addReminder').addEventListener('click', () => save({ reminders: [...settings.reminders, ANM.newReminder(settings.reminders.length)] }));
  $('todayTime').addEventListener('click', () => { chrome.tabs.create({ url: chrome.runtime.getURL('focus/focus.html') }); window.close(); });

  const openSettings = async (page) => {
    if (!hasChrome) { location.href = '../options/options.html' + (page ? '#' + page : ''); return; }
    await ANM.openSettings(page);
    window.close();
  };
  $('customize').addEventListener('click', () => openSettings());
  $('more').addEventListener('click', () => openSettings(view));

  const ids = Object.keys(TABS);
  const pick = (id) => { show(id); try { localStorage.setItem('anm-popup-tab', id); } catch (e) {} };
  for (const id of ids) $('tab-' + id).addEventListener('click', () => pick(id));
  $('tabs').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    pick(ids[(ids.indexOf(view) + step + ids.length) % ids.length]);
    $('tab-' + view).focus();
  });
}

async function init() {
  settings = await ANM.loadSettings();
  if (hasChrome) {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      const url = new URL(tab.url);
      if (/^https?:$/.test(url.protocol)) host = url.hostname.replace(/^www\./, '');
    } catch (e) {}
  } else {
    host = 'example.com';
  }
  // On YouTube, start with its settings; anywhere else, the tab you used last.
  let last = null;
  try { last = localStorage.getItem('anm-popup-tab'); } catch (e) {}
  show(ANM.isYouTubeHost(host) ? 'youtube' : TABS[last] ? last : 'ads');
  render();
  wire();
  loadApps();
  loadPageStats();
  loadToday();
  checkUpdate();
}

// New code that Chrome hasn't started using yet: offer to finish the update.
async function checkUpdate() {
  if (!hasChrome || !(await ANM.Update.waiting())) return;
  const page = tab && host ? tab.id : undefined;
  $('updateNote').textContent = page === undefined ? 'Pages you have open need a refresh after.' : 'This page refreshes too. Other open pages need a refresh.';
  $('update').hidden = false;
  $('updateNow').addEventListener('click', () => ANM.Update.apply(page));
}

init();
