const $ = (id) => document.getElementById(id);
const hasChrome = typeof chrome !== 'undefined' && chrome.tabs;
let settings, tab = null, host = '';

function applyTheme(theme) {
  const c = theme.colors, r = document.documentElement.style;
  const vars = { bg: c.bg, surface: c.surface, ink: c.ink, muted: c.muted, accent: c.accent,
    'accent-ink': c.accentInk, soft: c.soft, border: c.border, font: theme.font, radius: theme.radius };
  for (const [k, v] of Object.entries(vars)) r.setProperty('--' + k, v);
  $('art').innerHTML = ANM.mascotHTML(theme, 'head');
}

function renderSwatches() {
  $('swatches').innerHTML = '';
  for (const id of ANM.THEME_ORDER) {
    const t = ANM.THEMES[id];
    const b = document.createElement('button');
    b.className = 'swatch';
    b.title = t.name;
    b.setAttribute('aria-label', t.name + ' theme');
    b.setAttribute('aria-pressed', String(settings.theme === id));
    b.style.background = t.colors.soft;
    b.style.color = t.colors.accent;
    b.innerHTML = ANM.mascotHTML(t, 'head');
    b.addEventListener('click', async () => {
      settings.theme = id;
      await ANM.saveSettings({ theme: id });
      applyTheme(t);
      renderSwatches();
    });
    $('swatches').appendChild(b);
  }
}

function renderFocusToggle() {
  $('ytFocusOn').checked = settings.ytFocusOn;
  $('focusLabel').textContent = !settings.ytFocusOn ? 'Off'
    : settings.ytFocusMode === 'roulette' ? '🎲 Video roulette' : settings.ytFocusMode === 'saved' ? '⭐ Saved videos' : '🔎 Just a search bar';
}

// Pinned apps: the same circles as the dock on pages, here too (it works on Chrome's own pages,
// where the dock can't be drawn). Click to jump to that tab, or open it.
async function renderApps() {
  if (!hasChrome || !settings.appsOn) return;
  const apps = (settings.apps || []).filter((a) => ANM.parseSitePattern(a.url));
  let state = [];
  try { state = await chrome.runtime.sendMessage({ type: 'appsState', tabId: tab && tab.id }); } catch (e) {}
  const live = new Map((state || []).map((a) => [a.id, a]));
  const row = $('appsRow');
  row.innerHTML = '';
  apps.slice(0, 8).forEach((a, i) => {
    const s = live.get(a.id) || {};
    const here = tab && ANM.sitePatternMatches(ANM.parseSitePattern(a.url), tab.url || '');
    const b = document.createElement('button');
    b.className = 'app' + (s.open ? ' open' : '') + (here ? ' here' : '');
    const mark = ANM.appBadge(a.alert, s.unread);
    b.title = `${a.name}${mark ? mark.label : ''}${s.open ? '' : ' (opens it)'}${i < 4 ? '  ·  ⌥' + (i + 1) : ''}\n⌘-click for a new tab`;
    b.setAttribute('aria-label', b.title);
    const img = document.createElement('img');
    img.alt = '';
    ANM.AppLogos.paint(img, s.icon || chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(a.url) + '&size=32', settings, ANM.getTheme(settings.theme));
    b.appendChild(img);
    if (mark) { const badge = document.createElement('b'); badge.className = `${settings.appsBadge || 'red'}${mark.text ? '' : ' dot'}`; badge.textContent = mark.text; b.appendChild(badge); }
    const go = (fresh) => {
      chrome.runtime.sendMessage(fresh ? { type: 'oneTabOpen', url: a.url } : { type: 'appOpen', id: a.id, windowId: tab && tab.windowId }).catch(() => {});
      window.close();
    };
    b.addEventListener('click', (e) => go(e.metaKey || e.ctrlKey || e.shiftKey));
    b.addEventListener('auxclick', (e) => { if (e.button === 1) go(true); });
    row.appendChild(b);
  });
  row.hidden = !apps.length;
  // Some app tabs are in other windows: bring them all into this one.
  const away = (state || []).filter((a) => a.elsewhere);
  const gather = $('gatherApps');
  gather.hidden = !away.length || !tab;
  if (away.length && tab && !gather.dataset.wired) {
    gather.dataset.wired = '1';
    gather.title = away.map((a) => a.name).join(', ') + (away.length === 1 ? ' is' : ' are') + ' in another window';
    gather.addEventListener('click', async () => {
      gather.disabled = true;
      try { await chrome.runtime.sendMessage({ type: 'appsGather', tabId: tab.id }); } catch (e) {}
      window.close();
    });
  }

  // On a site that isn't one of your apps yet: add it.
  if (!tab || !/^https?:/.test(tab.url || '') || apps.some((a) => ANM.sitePatternMatches(ANM.parseSitePattern(a.url), tab.url))) return;
  const u = new URL(tab.url);
  // Projects on github.io (and similar) live under a path: keep each its own app.
  const first = u.pathname.split('/').filter(Boolean)[0];
  const url = u.origin + (/\.github\.io$/.test(u.hostname) && first ? '/' + first + '/' : '/');
  const name = (tab.title || '').split(/ [-–|·] /)[0].replace(/^\(\d+\)\s*/, '').trim().slice(0, 30) || u.hostname.replace(/^www\./, '');
  $('addApp').hidden = false;
  $('addApp').addEventListener('click', async () => {
    const list = [...(settings.apps || []), { id: 'a' + Math.random().toString(36).slice(2, 8), name, url }];
    await ANM.saveSettings({ apps: list, appsOn: true });
    settings.apps = list;
    $('addApp').hidden = true;
    renderApps();
  });
}

// Sites kept to one tab (and YouTube under Focus): a way to open a second tab of it on purpose.
function renderAnotherTab() {
  if (!hasChrome || !tab || !/^https?:/.test(tab.url || '')) return;
  const isYT = ANM.isYouTubeHost(host) && settings.ytFocusOn && settings.ytOneTab;
  const onList = (settings.oneTabOn && (settings.oneTabSites || []).some((x) => {
    const p = ANM.parseSitePattern(x);
    return p && ANM.sitePatternMatches(p, tab.url);
  })) || (settings.appsOn && (settings.apps || []).some((a) => {
    const p = ANM.parseSitePattern(a.url);
    return p && ANM.sitePatternMatches(p, tab.url);
  }));
  if (!isYT && !onList) return;
  $('anotherTab').hidden = false;
  $('anotherTab').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'oneTabOpen', url: tab.url }).catch(() => {});
    window.close();
  });
}

function renderStatus() {
  const paused = ANM.isPaused(settings, host);
  document.body.classList.toggle('off', !settings.enabled);
  $('enabled').checked = settings.enabled;
  $('siteOn').checked = !paused;
  $('siteOn').disabled = !host || !settings.enabled;
  $('status').textContent = !settings.enabled ? 'Taking a break everywhere'
    : paused ? 'Paused on this site' : 'Keeping things tidy';
}

async function loadPageStats() {
  if (!hasChrome || !tab) return;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'getStats' });
    if (res) {
      $('sAds').textContent = res.stats.ads;
      $('sPopups').textContent = res.stats.popups;
      $('sSponsored').textContent = res.stats.sponsored;
    }
  } catch (e) {
    // No content script here (browser pages, the Web Store, or a tab opened before install).
    $('stats').title = 'Reload the page to see stats for it';
  }
  const { lifetime } = await chrome.storage.local.get({ lifetime: { ads: 0, popups: 0, sponsored: 0 } });
  const total = lifetime.ads + lifetime.popups + lifetime.sponsored;
  if (total) $('lifetime').textContent = `${total.toLocaleString()} things tidied up since you installed`;
}

function renderNextReminder() {
  const clock = settings.reminderLook.clock;
  const upcoming = settings.reminders.filter((r) => r.on)
    .map((r) => ({ r, w: ANM.nextReminderWindow(r) })).filter((x) => x.w).sort((a, b) => a.w.start - b.w.start)[0];
  if (!upcoming) return;
  const { r, w } = upcoming;
  $('nextReminder').textContent = w.now
    ? `⏰ ${r.label} is on until ${ANM.clockLabel(w.end, clock)}`
    : `⏰ Next: ${r.label} from ${ANM.clockLabel(w.start, clock)}`;
  $('nextReminder').hidden = false;
}

async function renderToday() {
  if (!hasChrome || !settings.trackingOn) return;
  const { track } = await chrome.storage.local.get({ track: { days: {} } });
  const d = track.days[ANM.dayKey()];
  const yt = d ? d.yt.shorts + d.yt.watching + d.yt.browsing : 0;
  $('todayTime').textContent = `📊 Today: ${ANM.formatDuration(d ? d.active : 0)} browsing · YouTube ${ANM.formatDuration(yt)}`;
  $('todayTime').hidden = false;
  $('todayTime').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('focus/focus.html') }));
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
  $('host').textContent = host || 'Not a web page';
  applyTheme(ANM.getTheme(settings.theme));
  renderSwatches();
  renderStatus();
  renderFocusToggle();
  renderAnotherTab();
  renderApps();
  renderNextReminder();
  renderToday();
  loadPageStats();

  const showReload = () => { if (tab) $('reload').hidden = false; };

  $('enabled').addEventListener('change', async (e) => {
    settings.enabled = e.target.checked;
    await ANM.saveSettings({ enabled: settings.enabled });
    renderStatus();
    showReload();
  });

  // Open YouTube tabs pick this up straight away.
  $('ytFocusOn').addEventListener('change', async (e) => {
    settings.ytFocusOn = e.target.checked;
    await ANM.saveSettings({ ytFocusOn: settings.ytFocusOn });
    renderFocusToggle();
  });

  $('siteOn').addEventListener('change', async (e) => {
    const list = settings.allowlist.filter((h) => h !== host && !host.endsWith('.' + h));
    if (!e.target.checked) list.push(host);
    settings.allowlist = list;
    await ANM.saveSettings({ allowlist: list });
    renderStatus();
    showReload();
  });

  $('reload').addEventListener('click', () => {
    chrome.tabs.reload(tab.id);
    window.close();
  });

  $('customize').addEventListener('click', () => {
    if (hasChrome) chrome.runtime.openOptionsPage();
    else location.href = '../options/options.html';
  });
}

init();
