// The quick setup walkthrough: a look, YouTube, your apps, done. Every choice is saved as you make it,
// and nothing you don't touch is changed. Opens by itself once, when the extension is first added.
const $ = (id) => document.getElementById(id);
const NAME = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().name : document.title;
const STEPS = ['look', 'youtube', 'apps', 'done'];
const APPS = [
  ['youtube', 'YouTube', 'https://www.youtube.com/'], ['messenger', 'Messenger', 'https://www.messenger.com/'],
  ['whatsapp', 'WhatsApp', 'https://web.whatsapp.com/'], ['gmail', 'Gmail', 'https://mail.google.com/'],
  ['calendar', 'Calendar', 'https://calendar.google.com/'], ['spotify', 'Spotify', 'https://open.spotify.com/'],
  ['instagram', 'Instagram', 'https://www.instagram.com/'], ['netflix', 'Netflix', 'https://www.netflix.com/'],
  ['slack', 'Slack', 'https://app.slack.com/'], ['drive', 'Google Drive', 'https://drive.google.com/'],
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/'], ['outlook', 'Outlook', 'https://outlook.live.com/']
];
let settings, step = 0;

function el(tag, attrs = {}, html = '') {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (html) n.innerHTML = html;
  return n;
}

async function save(patch) {
  Object.assign(settings, patch);
  render();
  await ANM.saveSettings(patch);
}

const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; } };
const pinned = (url) => (settings.apps || []).some((a) => siteOf(a.url) === siteOf(url));

function renderLook() {
  const box = $('themes');
  box.innerHTML = '';
  for (const id of ANM.THEME_ORDER) {
    const t = ANM.THEMES[id];
    const b = el('button', { type: 'button', class: 'theme', role: 'radio', 'aria-checked': String(id === settings.theme), 'data-key': 'theme:' + id },
      `<span class="face" style="background:${t.colors.soft};color:${t.colors.accent}">${ANM.mascotHTML(t, 'full')}</span><b>${ANM.escapeHTML(t.name)}</b><small>${ANM.escapeHTML(t.tagline)}</small>`);
    b.addEventListener('click', () => save({ theme: id }));
    box.appendChild(b);
  }
}

function renderYouTube() {
  ANM.quickCards($('setups'), settings, (id) => save(id === 'off' ? { ytFocusOn: false } : ANM.pickQuick(settings, id)),
    { id: 'off', name: 'Leave YouTube alone', desc: 'The normal home page. You can turn YouTube Focus on later.', on: !settings.ytFocusOn });
  $('neverBox').hidden = !settings.ytFocusOn;
  const box = $('never'), no = settings.ytBlockCategories || [];
  box.innerHTML = '';
  for (const id of ANM.YT_CATEGORY_ORDER) {
    const c = ANM.YT_CATEGORIES[id], on = no.includes(id);
    const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), 'data-key': 'never:' + id }, `${c.emoji} ${ANM.escapeHTML(c.name)}`);
    b.addEventListener('click', () => save({ ytBlockCategories: on ? no.filter((x) => x !== id) : [...no, id] }));
    box.appendChild(b);
  }
}

function renderApps() {
  const box = $('apps');
  box.innerHTML = '';
  const known = new Set(APPS.map(([, , url]) => siteOf(url)));
  const others = (settings.apps || []).filter((a) => !known.has(siteOf(a.url))).map((a) => [a.id, a.name, a.url]);
  for (const [id, name, url] of [...others, ...APPS]) {
    const on = settings.appsOn && pinned(url), glyph = ANM.appGlyph(url);
    const icon = glyph ? ANM.AppLogos.symbol(glyph, 'flat', null, false) : '';
    const b = el('button', { type: 'button', class: 'app', 'aria-pressed': String(on), 'data-key': 'app:' + id },
      `${icon ? `<img alt="" src="${icon}">` : `<i>${ANM.escapeHTML((name || '?').charAt(0).toUpperCase())}</i>`}<span>${ANM.escapeHTML(name)}</span>`);
    b.addEventListener('click', () => {
      const list = settings.appsOn ? settings.apps || [] : [];
      if (on) { const left = list.filter((a) => siteOf(a.url) !== siteOf(url)); save({ apps: left }); }
      else save({ apps: [...list, (settings.apps || []).find((a) => siteOf(a.url) === siteOf(url)) || { id, name, url }], appsOn: true });
    });
    box.appendChild(b);
  }
}

function renderDone() {
  const q = ANM.quickSetup(settings), n = settings.appsOn ? (settings.apps || []).length : 0;
  const rows = [
    ['Look', ANM.getTheme(settings.theme).name],
    ['YouTube', q === null ? 'Left as it is' : q === 'mine' ? 'Your own setup' : ANM.QUICK_SETUPS[q].name],
    ['Pinned apps', n ? settings.apps.map((a) => a.name).join(', ') : 'None']
  ];
  $('summary').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${ANM.escapeHTML(v)}</dd>`).join('');
  $('openYouTube').hidden = !settings.ytFocusOn;
}

function render() {
  const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
  const t = ANM.getTheme(settings.theme), c = t.colors, r = document.documentElement.style;
  const vars = { bg: c.bg, surface: c.surface, ink: c.ink, muted: c.muted, accent: c.accent, 'accent-ink': c.accentInk, soft: c.soft, border: c.border, font: t.font, radius: t.radius };
  for (const [k, v] of Object.entries(vars)) r.setProperty('--' + k, v);
  r.colorScheme = ANM.isDarkTheme(t) ? 'dark' : 'light';
  $('mascot').innerHTML = ANM.mascotHTML(t, 'full');
  renderLook(); renderYouTube(); renderApps(); renderDone();
  STEPS.forEach((id, i) => { $('step-' + id).hidden = i !== step; });
  $('dots').innerHTML = STEPS.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('');
  $('count').textContent = `Step ${step + 1} of ${STEPS.length}`;
  $('back').hidden = step === 0;
  $('next').hidden = $('skip').hidden = step === STEPS.length - 1;
  if (key) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

function go(to) {
  step = Math.max(0, Math.min(STEPS.length - 1, to));
  render();
  scrollTo(0, 0);
  $('step-' + STEPS[step]).querySelector('h1').focus({ preventScroll: true });
}

(async () => {
  settings = await ANM.loadSettings();
  document.title = 'Set up ' + NAME;
  document.querySelectorAll('.app-name').forEach((n) => { n.textContent = NAME; });
  $('next').addEventListener('click', () => go(step + 1));
  $('back').addEventListener('click', () => go(step - 1));
  $('skip').addEventListener('click', () => go(STEPS.length - 1));
  render();
  ANM.onSettingsChanged((next) => { if (JSON.stringify(next) !== JSON.stringify(settings)) { settings = next; render(); } });
})();
