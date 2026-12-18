// "Your time" dashboard: reads the totals tracking.js keeps in chrome.storage.local.
const $ = (id) => document.getElementById(id);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
const fmt = ANM.formatDuration;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const YT_PARTS = [
  { key: 'watching', name: 'Watching', note: 'a video playing in front of you', color: 'var(--series-1)' },
  { key: 'shorts', name: 'Shorts', note: 'scrolling Shorts', color: 'var(--series-2)' },
  { key: 'browsing', name: 'Browsing for videos', note: 'home, search, channels', color: 'var(--series-3)' },
  { key: 'background', name: 'In the background', note: 'playing while you did something else', color: 'var(--series-4)' }
];

let settings, track = { days: {} }, period = 'today';

const emptyDay = () => ({ active: 0, sites: {}, yt: { shorts: 0, watching: 0, browsing: 0, background: 0 } });
const dayAt = (offset) => ANM.dayKey(Date.now() - offset * 864e5);
const getDay = (key) => track.days[key] || emptyDay();

// Totals for a set of days.
function sum(keys) {
  const out = emptyDay();
  for (const k of keys) {
    const d = getDay(k);
    out.active += d.active;
    for (const [h, v] of Object.entries(d.sites)) out.sites[h] = (out.sites[h] || 0) + v;
    for (const p of Object.keys(out.yt)) out.yt[p] += d.yt[p] || 0;
  }
  return out;
}

function periodKeys(p) {
  if (p === 'today') return { cur: [dayAt(0)], prev: [dayAt(1)], vs: 'yesterday' };
  if (p === 'yesterday') return { cur: [dayAt(1)], prev: [dayAt(2)], vs: 'the day before' };
  return { cur: [0, 1, 2, 3, 4, 5, 6].map(dayAt), prev: [7, 8, 9, 10, 11, 12, 13].map(dayAt), vs: 'the 7 days before' };
}

const ytForeground = (d) => d.yt.shorts + d.yt.watching + d.yt.browsing;

function delta(cur, prev, vs) {
  if (!prev) return cur ? 'New' : '';
  const diff = cur - prev;
  if (Math.abs(diff) < 60) return `About the same as ${vs}`;
  return `${diff > 0 ? '▲' : '▼'} ${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${vs}`;
}

/* ---------- tooltip ---------- */

const tip = $('tip');
function tipOn(el, html) {
  el.addEventListener('mousemove', (e) => {
    tip.innerHTML = html;
    tip.hidden = false;
    const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px';
    tip.style.top = (e.clientY + 14) + 'px';
  });
  el.addEventListener('mouseleave', () => { tip.hidden = true; });
}

/* ---------- render ---------- */

function renderTiles(cur, prev, vs) {
  const shortsLimit = settings.shortsLimit;
  const tiles = [
    { k: 'Active browsing', v: fmt(cur.active), d: delta(cur.active, prev.active, vs) },
    { k: 'YouTube', v: fmt(ytForeground(cur)), d: delta(ytForeground(cur), ytForeground(prev), vs) },
    { k: 'Shorts', v: fmt(cur.yt.shorts), d: period !== 'week' && shortsLimit ? `Limit ${shortsLimit} min a day` : delta(cur.yt.shorts, prev.yt.shorts, vs) },
    { k: 'Sites visited', v: String(Object.keys(cur.sites).length), d: Object.keys(cur.sites).length ? `Most: ${Object.entries(cur.sites).sort((a, b) => b[1] - a[1])[0][0]}` : '' }
  ];
  $('tiles').innerHTML = tiles.map((t) => `<div class="tile"><div class="k">${esc(t.k)}</div><div class="v">${esc(t.v)}</div><div class="d">${esc(t.d)}</div></div>`).join('');
}

function renderYouTube(cur) {
  const total = YT_PARTS.reduce((a, p) => a + cur.yt[p.key], 0);
  $('ytSub').textContent = total ? `${fmt(total)} in total` : 'No YouTube time yet';
  const stack = $('ytStack');
  stack.innerHTML = '';
  stack.setAttribute('aria-label', YT_PARTS.map((p) => `${p.name} ${fmt(cur.yt[p.key])}`).join(', '));
  for (const p of YT_PARTS) {
    const v = cur.yt[p.key];
    if (!v) continue;
    const seg = document.createElement('div');
    seg.className = 'seg';
    seg.style.flex = String(v);
    seg.style.background = p.color;
    tipOn(seg, `${esc(p.name)}<br><b>${fmt(v)}</b> · ${Math.round((v / total) * 100)}%`);
    stack.appendChild(seg);
  }
  $('ytLegend').innerHTML = YT_PARTS.map((p) => {
    const v = cur.yt[p.key];
    return `<li><i style="background:${p.color}"></i><span>${esc(p.name)}<small>${esc(p.note)}</small></span>
      <span class="val">${fmt(v)}</span><span class="pct">${total ? Math.round((v / total) * 100) + '%' : ''}</span></li>`;
  }).join('');
}

function renderLimits() {
  const today = getDay(dayAt(0));
  const rows = [];
  if (settings.shortsLimit) rows.push({ name: 'Shorts', used: today.yt.shorts, min: settings.shortsLimit });
  if (settings.youtubeLimit) rows.push({ name: 'YouTube', used: ytForeground(today), min: settings.youtubeLimit });
  for (const l of settings.siteLimits || []) {
    const used = Object.entries(today.sites).filter(([h]) => ANM.hostMatches(h, l.host)).reduce((a, [, v]) => a + v, 0);
    rows.push({ name: l.host, used, min: l.minutes });
  }
  if (!rows.length) {
    $('limits').innerHTML = `<p class="empty">No daily limits set. <a href="../options/options.html">Add one in settings</a>.</p>`;
    return;
  }
  $('limits').innerHTML = rows.map((r) => {
    const over = r.used >= r.min * 60;
    const pct = Math.min(100, (r.used / (r.min * 60)) * 100);
    return `<div class="limit"><div class="row"><span>${esc(r.name)}</span>
      <span class="${over ? 'over' : ''}">${over ? '⚠ Over · ' : ''}${fmt(r.used)} of ${r.min} min</span></div>
      <div class="meter${over ? ' over' : ''}" role="meter" aria-valuemin="0" aria-valuemax="${r.min * 60}" aria-valuenow="${Math.round(r.used)}" aria-label="${esc(r.name)}"><b style="width:${pct}%"></b></div></div>`;
  }).join('');
}

function renderWeek() {
  const days = [6, 5, 4, 3, 2, 1, 0].map((off) => ({ off, key: dayAt(off), d: getDay(dayAt(off)) }));
  const max = Math.max(3600, ...days.map((x) => x.d.active));
  // A tidy gridline every hour (or every 2 hours on long days).
  const stepH = max > 6 * 3600 ? 2 : 1;
  const lines = [];
  for (let h = stepH; h * 3600 <= max; h += stepH) lines.push(h);
  const week = $('week');
  const plotH = 210 - 26;
  week.innerHTML = lines.map((h) => `<div class="gl" style="bottom:${26 + (h * 3600 / max) * plotH}px"><span>${h}h</span></div>`).join('');
  const peak = days.reduce((a, b) => (b.d.active > a.d.active ? b : a), days[0]);
  for (const x of days) {
    const date = new Date(Date.now() - x.off * 864e5);
    const label = x.off === 0 ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' });
    const col = document.createElement('div');
    col.className = 'col' + (x.off === 0 ? ' today' : '');
    const showVal = x.off === 0 || (x === peak && x.d.active > 0);
    col.innerHTML = `<div class="bar" style="height:${(x.d.active / max) * 100}%">${showVal ? `<span class="top-val">${fmt(x.d.active)}</span>` : ''}</div><span class="lbl">${esc(label)}</span>`;
    col.setAttribute('aria-label', `${label}: ${fmt(x.d.active)} active, ${fmt(ytForeground(x.d))} YouTube`);
    tipOn(col, `<b>${esc(date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }))}</b><br>
      Active ${fmt(x.d.active)}<br>YouTube ${fmt(ytForeground(x.d))} (Shorts ${fmt(x.d.yt.shorts)})`);
    week.appendChild(col);
  }
}

function renderSites(cur) {
  const list = Object.entries(cur.sites).sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (!list.length) {
    $('sites').innerHTML = '<li class="empty">Nothing yet. Browse a bit and check back.</li>';
    return;
  }
  const max = list[0][1];
  $('sites').innerHTML = list.map(([h, v]) => `<li><span class="av" aria-hidden="true">${esc(h[0])}</span>
    <span class="host" title="${esc(h)}">${esc(h)}</span><span class="track"><b style="width:${(v / max) * 100}%"></b></span>
    <span class="t">${fmt(v)}</span></li>`).join('');
}

function render() {
  const { cur, prev, vs } = periodKeys(period);
  const c = sum(cur), p = sum(prev);
  $('subtitle').textContent = period === 'week' ? 'The last 7 days' : new Date(Date.now() - (period === 'yesterday' ? 864e5 : 0))
    .toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  $('offNote').hidden = settings.trackingOn;
  renderTiles(c, p, vs);
  renderYouTube(c);
  renderLimits();
  renderWeek();
  renderSites(c);
  document.querySelectorAll('#period button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.p === period)));
}

function applyTheme() {
  const t = ANM.getTheme(settings.theme), c = t.colors, r = document.documentElement.style;
  const vars = { bg: c.bg, surface: c.surface, ink: c.ink, muted: c.muted, accent: c.accent, 'accent-ink': c.accentInk, soft: c.soft, border: c.border, font: t.font, radius: t.radius };
  for (const [k, v] of Object.entries(vars)) r.setProperty('--' + k, v);
  document.documentElement.classList.toggle('dark', ['midnight', 'retro'].includes(settings.theme));
  $('art').innerHTML = ANM.mascotHTML(t, 'full');
}

// Preview data when this page is opened outside the extension (for design work).
function sampleData() {
  const days = {};
  const sites = ['youtube.com', 'docs.google.com', 'github.com', 'thewoksoflife.com', 'mail.google.com', 'reddit.com', 'wikipedia.org', 'claude.ai'];
  for (let i = 0; i < 9; i++) {
    const d = emptyDay();
    sites.forEach((s, j) => { d.sites[s] = Math.round(Math.random() * 3000 / (j + 1)) + (j < 3 ? 600 : 0); });
    d.active = Object.values(d.sites).reduce((a, b) => a + b, 0);
    d.yt = { shorts: 300 + Math.random() * 1200, watching: 600 + Math.random() * 2400, browsing: 200 + Math.random() * 900, background: Math.random() * 1500 };
    days[dayAt(i)] = d;
  }
  return { days };
}

async function init() {
  settings = await ANM.loadSettings();
  track = hasChrome ? (await chrome.storage.local.get({ track: { days: {} } })).track : sampleData();
  applyTheme();
  render();
  document.querySelectorAll('#period button').forEach((b) => b.addEventListener('click', () => { period = b.dataset.p; render(); }));
  $('clear').addEventListener('click', async () => {
    if (!confirm('Clear all of your tracked browsing time? This can\'t be undone.')) return;
    track = { days: {} };
    if (hasChrome) await chrome.storage.local.set({ track });
    render();
  });
  if (hasChrome) {
    // Refresh as new time comes in (the tracker writes about once a minute).
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.track) { track = changes.track.newValue || { days: {} }; render(); }
      if (area === 'sync') ANM.loadSettings().then((s) => { settings = s; applyTheme(); render(); });
    });
  }
}

init();
