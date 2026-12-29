const $ = (id) => document.getElementById(id);
let settings;

const AMBIENT = { seasons: () => ANM.SeasonFall };

const SEASON_IDS = ['auto', 'spring', 'summer', 'fall', 'winter'];

// Little pictures of a season's petals / leaves / flakes, for the cards and the season picker.
const spriteCache = {};
function seasonSpriteURLs(id) {
  if (!spriteCache[id]) {
    const s = ANM.SEASONS[id];
    spriteCache[id] = s.colors.slice(0, 4).map((c, i) => ANM.seasonSprite(s.kind, c, i).toDataURL());
  }
  return spriteCache[id];
}
const theme = () => ANM.getTheme(settings.theme);

/* ---------- saving ---------- */

let savedTimer;
async function save(patch) {
  Object.assign(settings, patch);
  await ANM.saveSettings(patch);
  render();
  $('saved').classList.add('show');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => $('saved').classList.remove('show'), 1400);
}

/* ---------- helpers ---------- */

function el(tag, attrs = {}, html = '') {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (html) n.innerHTML = html;
  return n;
}

// A group of radio-style cards. `mini(option)` returns a node for the illustration (optional): with
// a picture, only the chosen card's description is shown, under the group.
function choiceCards(container, label, options, current, onPick, mini) {
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', label);
  container.innerHTML = '';
  for (const o of options) {
    const card = el('button', { class: 'card', role: 'radio', 'aria-checked': String(o.id === current), 'data-key': label + ':' + o.id });
    if (mini) card.appendChild(mini(o));
    card.appendChild(el('b', {}, ANM.escapeHTML(o.name)));
    if (mini) card.title = o.desc;
    else card.appendChild(el('small', {}, ANM.escapeHTML(o.desc)));
    card.addEventListener('click', () => onPick(o.id));
    container.appendChild(card);
  }
  const chosen = mini && options.find((o) => o.id === current);
  if (chosen) container.appendChild(el('p', { class: 'chosen' }, ANM.escapeHTML(chosen.desc)));
}

const lines = (n, short = true) =>
  Array.from({ length: n }, (_, i) => `<span class="l${short && i === n - 1 ? ' s' : ''}"></span>`).join('');

/* ---------- mini illustrations ---------- */

function themeMini(t) {
  const sw = el('div', { class: 'theme-swatch' });
  sw.style.background = t.colors.soft;
  sw.style.color = t.colors.accent;
  sw.innerHTML = ANM.mascotHTML(t, 'full') +
    `<span class="dots">${['bg', 'accent', 'ink'].map((k) => `<i style="background:${t.colors[k]}"></i>`).join('')}</span>`;
  return sw;
}

function adMini(o) {
  const m = el('div', { class: 'mini' }, lines(2, false));
  if (o.id === 'seasons') {
    const urls = seasonSpriteURLs(ANM.currentSeason(settings.season));
    const falling = [[14, 8, 20], [46, 30, -30], [76, 12, 60]];
    const pile = [[6, 0, 10], [14, 2, -40], [22, 0, 70], [60, 0, -20], [68, 3, 35], [76, 0, -70], [84, 1, 15], [72, 6, 50]];
    m.insertAdjacentHTML('beforeend', lines(3) +
      falling.map(([x, y, r], i) => `<img class="mini-petal" src="${urls[i % urls.length]}" style="left:${x}%;top:${y}%;transform:rotate(${r}deg)" alt="">`).join('') +
      pile.map(([x, y, r], i) => `<img class="mini-petal" src="${urls[(i + 1) % urls.length]}" style="left:${x}%;bottom:${y - 3}px;transform:rotate(${r}deg) scaleY(.6)" alt="">`).join(''));
  } else if (o.id === 'collapse') {
    m.insertAdjacentHTML('beforeend', lines(3) + '<span class="gone" aria-hidden="true">✨</span>');
  } else {
    m.appendChild(ANM.createSpot(theme(), o.id, 400, 34));
    m.insertAdjacentHTML('beforeend', lines(2));
  }
  return m;
}

function popupMini(o) {
  const m = el('div', { class: 'mini' }, lines(6));
  if (o.id === 'dock') m.insertAdjacentHTML('beforeend', `<span class="side-tab ${settings.dockSide}"></span>`);
  if (o.id === 'allow') m.insertAdjacentHTML('beforeend', '<span class="shade"></span><span class="modal">SUBSCRIBE!</span>');
  if (o.id === 'block') m.insertAdjacentHTML('beforeend', '<span class="gone" aria-hidden="true">🙅</span>');
  return m;
}

function googleMini(o) {
  const ad = '<span class="tag">SPONSORED</span><span class="l ad-real" style="height:8px"></span>';
  const organic = lines(4);
  const html = {
    off: ad + organic,
    bottom: organic + `<div class="rule">Sponsored · moved down</div><span class="l ad-real" style="height:8px"></span>`,
    collapse: organic + `<div class="rule">▸ 2 sponsored, folded</div>`,
    hide: organic + lines(1)
  }[o.id];
  return el('div', { class: 'mini' }, html);
}

/* ---------- live preview ---------- */

let previewDock = null;
let previewAmbient = null, previewAmbientStyle = null, previewAds = 4;

function renderAmbientPreview() {
  const style = settings.enabled && AMBIENT[settings.adStyle] ? settings.adStyle : null;
  $('adSim').hidden = !style;
  $('simCount').textContent = previewAds;
  $('simLabel').textContent = 'Hidden ads (more ads, deeper drifts; click one!)';
  const key = style === 'seasons' ? 'seasons:' + ANM.currentSeason(settings.season) : style;
  if (key !== previewAmbientStyle || (previewAmbient && previewAmbient.count > previewAds)) {
    if (previewAmbient) previewAmbient.destroy();
    previewAmbient = style ? new (AMBIENT[style]())({ container: $('sitePage'), max: 110, season: settings.season }) : null;
    previewAmbientStyle = key;
  }
  if (previewAmbient) previewAmbient.setCount(previewAds);
}

function renderSitePreview() {
  const t = theme();
  const page = $('sitePage');
  page.querySelectorAll('.fake-shade, .blocked-chip').forEach((n) => n.remove());
  const wasOpen = previewDock && previewDock.dock.classList.contains('open');
  if (previewDock) previewDock.host.remove();
  previewDock = null;

  const slot = $('adSlot');
  slot.innerHTML = '';
  if (!settings.enabled) {
    slot.innerHTML = '<div class="real-ad">BUY 3 GET 1 FREE!!!<small>Advertisement</small></div>';
  } else if (ANM.leavesSpot(settings.adStyle)) {
    slot.appendChild(ANM.createSpot(t, settings.adStyle, 360, 96));
  }
  renderAmbientPreview();

  const mode = settings.enabled ? settings.popupMode : 'allow';
  let caption;
  if (mode === 'allow') {
    page.insertAdjacentHTML('beforeend', `<div class="fake-shade"><div class="fake-modal">
      <b>Wait! Before you go…</b><p>Get 10% off your first salad box. Join 40,000 leafy readers.</p>
      <div class="fake-input"></div><div class="fake-btn">Subscribe</div></div></div>`);
    caption = settings.enabled ? 'Pop-ups are allowed, so this newsletter box covers the article.' : 'Browser Buddy is off, so here is the web as it normally looks.';
  } else if (mode === 'dock') {
    previewDock = new ANM.Dock({ theme: t, side: settings.dockSide, container: page, startOpen: wasOpen });
    previewDock.mount();
    previewDock.add({ kind: 'Cookie banner', title: 'We value your privacy', actions: [{ label: 'Show', primary: true, run: () => false }] });
    previewDock.add({ kind: 'Newsletter pop-up', title: 'Wait! Before you go… get 10% off your first salad box', actions: [{ label: 'Show', primary: true, run: () => false }] });
    caption = `Pop-ups are tucked into ${t.dockName}. Click the tab on the ${settings.dockSide} to try it.`;
  } else {
    page.insertAdjacentHTML('beforeend', '<span class="blocked-chip">2 pop-ups blocked quietly</span>');
    caption = 'Pop-ups are removed with no trace. (The note above is just for this preview.)';
  }
  $('siteCaption').textContent = caption;
}

function renderGooglePreview() {
  const t = theme();
  const sponsored = [
    { site: 'shoeshack.com', title: 'Running Shoes 50% Off Today Only. Shop Now' },
    { site: 'buyfeet.co', title: 'Best Deals on Sneakers. Free Shipping' }
  ];
  const organic = [
    { site: 'runnersworld.com', title: 'The Best Running Shoes of 2026, Tested by Runners' },
    { site: 'reddit.com', title: 'r/running: What shoes do you swear by?' },
    { site: 'wikipedia.org', title: 'Running shoe, Wikipedia' }
  ];
  const result = (r, isAd) => `<div class="result">
      ${isAd ? '<div class="sp-label">Sponsored</div>' : ''}
      <div class="site"><b>${r.site}</b></div><div class="title">${r.title}</div></div>`;
  const mode = settings.enabled ? settings.googleMode : 'off';
  const head = (tag, text) =>
    `<${tag} class="moved-head">${ANM.mascotHTML(t, 'head')}<span>${ANM.escapeHTML(text)}</span></${tag}>`;

  let html = '<div class="search">running shoes</div>';
  if (mode === 'off') html += sponsored.map((r) => result(r, true)).join('') + organic.map((r) => result(r)).join('');
  else html += organic.map((r) => result(r)).join('');
  if (mode === 'bottom') {
    html += `<div class="moved">${head('div', `${t.sponsoredName} (2) · moved below the real results`)}${sponsored.map((r) => result(r, true)).join('')}</div>`;
  } else if (mode === 'collapse') {
    html += `<details class="moved">${head('summary', `${t.sponsoredName} (2) · click to peek`)}${sponsored.map((r) => result(r, true)).join('')}</details>`;
  } else if (mode === 'hide') {
    html += '<div class="note">2 sponsored results hidden</div>';
  }
  $('serp').innerHTML = html;
  $('googleCaption').textContent = {
    off: settings.enabled ? 'Google’s usual order: ads first.' : 'Browser Buddy is off.',
    bottom: 'Real results first. Sponsored ones wait at the bottom.',
    collapse: 'Real results first. Sponsored ones are folded up at the bottom. Click to peek.',
    hide: 'Only real results.'
  }[mode];
}

// The previews only show beside the settings they're about (and need to be on screen to measure themselves).
function renderPreviews() {
  const on = PREVIEW_PAGES.includes(page);
  $('preview').hidden = !on;
  document.body.classList.toggle('with-preview', on);
  if (on) {
    renderSitePreview();
    renderGooglePreview();
  } else if (previewAmbient) {
    previewAmbient.destroy();
    previewAmbient = previewAmbientStyle = null;
  }
}

/* ---------- time reminders ---------- */

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
let previewReminder = null;

function updateReminder(id, patch) {
  return save({ reminders: settings.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

function dayWord(ms) {
  const d = new Date(ms), now = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  return days === 0 ? (d.getHours() >= 17 ? 'Tonight' : 'Today') : days === 1 ? 'Tomorrow' : DAY_NAMES[d.getDay()];
}

function windowLabel(r) {
  const w = r.on ? ANM.nextReminderWindow(r) : null;
  if (!w) return 'Off';
  const clock = settings.reminderLook.clock;
  if (w.now) return `On now, until ${ANM.clockLabel(w.end, clock)}`;
  return `Next: ${dayWord(w.start)} ${ANM.clockLabel(w.start, clock)} – ${ANM.clockLabel(w.end, clock)}`;
}

const EVERY = [[0, 'just once'], [15, 'every 15 min'], [20, 'every 20 min'], [30, 'every 30 min'], [45, 'every 45 min'], [60, 'every hour'], [90, 'every 1½ hours']];

function renderReminderList() {
  const ul = $('reminderList');
  ul.innerHTML = '';
  if (!settings.reminders.length) {
    ul.appendChild(el('li', { class: 'empty' }, 'No reminders yet. Try a bedtime window, or one for breaks during the workday.'));
    return;
  }
  for (const r of settings.reminders) {
    const li = el('li', { class: r.on ? '' : 'off' });

    const span = el('div', { class: 'span' });
    const from = el('input', { type: 'time', value: r.start, 'aria-label': 'From', 'data-key': 'rstart:' + r.id });
    from.addEventListener('change', () => from.value && updateReminder(r.id, { start: from.value }));
    const to = el('input', { type: 'time', value: r.end, 'aria-label': 'Until', 'data-key': 'rend:' + r.id });
    to.addEventListener('change', () => to.value && updateReminder(r.id, { end: to.value }));
    span.append(from, el('span', { class: 'dash' }, 'to'), to);

    const label = el('input', { type: 'text', value: r.label, placeholder: 'Label, e.g. Bedtime', 'aria-label': 'Reminder label', 'data-key': 'rlabel:' + r.id });
    label.addEventListener('change', () => updateReminder(r.id, { label: label.value.trim() || 'Reminder' }));
    const sw = el('label', { class: 'switch', title: r.on ? 'On' : 'Off' },
      `<input type="checkbox" ${r.on ? 'checked' : ''} aria-label="Reminder on" data-key="ron:${r.id}"><span class="track"><span class="thumb"></span></span>`);
    sw.querySelector('input').addEventListener('change', (e) => updateReminder(r.id, { on: e.target.checked }));
    const del = el('button', { class: 'del', 'aria-label': `Delete ${r.label} reminder`, title: 'Delete' }, '×');
    del.addEventListener('click', () => save({ reminders: settings.reminders.filter((x) => x.id !== r.id) }));

    const days = el('div', { class: 'days', role: 'group', 'aria-label': 'Days' });
    const on = r.days && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
    DAY_LETTERS.forEach((letter, d) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(on.includes(d)), 'aria-label': DAY_NAMES[d], title: DAY_NAMES[d], 'data-key': `rday:${r.id}:${d}` }, letter);
      b.addEventListener('click', () => {
        let next = on.includes(d) ? on.filter((x) => x !== d) : [...on, d].sort();
        if (!next.length) return; // keep at least one day
        if (next.length === 7) next = [];
        updateReminder(r.id, { days: next });
      });
      days.appendChild(b);
    });
    const every = el('select', { class: 'every', 'aria-label': 'How often to check in', 'data-key': 'revery:' + r.id },
      EVERY.map(([v, t]) => `<option value="${v}" ${+r.every === v ? 'selected' : ''}>Check in ${t}</option>`).join(''));
    every.addEventListener('change', () => updateReminder(r.id, { every: +every.value }));
    days.append(every, el('span', { class: 'next' }, ANM.escapeHTML(windowLabel(r))));

    const note = el('input', { type: 'text', class: 'note', value: r.note || '', placeholder: 'Message on the screen (optional), e.g. Brush your teeth and go to bed', 'aria-label': 'Message', 'data-key': 'rnote:' + r.id });
    note.addEventListener('change', () => updateReminder(r.id, { note: note.value.trim() }));
    li.append(span, label, sw, del, days, note);
    ul.appendChild(li);
  }
}

function reminderSample() {
  const r = settings.reminders[0] || { label: 'Bedtime', note: '', end: '06:00', every: 30 };
  const [eh, em] = (r.end || '06:00').split(':').map(Number);
  const end = new Date(); end.setHours(eh, em, 0, 0);
  return {
    label: r.label, note: r.note, until: ANM.clockLabel(end.getTime(), settings.reminderLook.clock), every: r.every, snoozesLeft: settings.reminderMaxSnoozes, snoozeMin: settings.reminderSnoozeMin,
    challenge: settings.reminderChallenge, phrase: settings.reminderPhrase, look: settings.reminderLook
  };
}

function renderReminders() {
  renderReminderList();
  $('reminderHeadsUp').checked = settings.reminderHeadsUp;
  choiceCards($('challengeCards'), 'Dismiss challenge',
    Object.entries(ANM.REMINDER_CHALLENGES).map(([id, c]) => ({ id, name: c.name, desc: c.desc })),
    settings.reminderChallenge, (id) => save({ reminderChallenge: id }));
  const snoozes = settings.reminderMaxSnoozes;
  $('sumDismiss').textContent = `${ANM.REMINDER_CHALLENGES[settings.reminderChallenge].name}, ${snoozes ? snoozes + (snoozes === 1 ? ' snooze' : ' snoozes') : 'no snoozes'}`;
  $('sumReminderLook').textContent = ANM.REMINDER_LOOKS[settings.reminderLook.preset].name;
  $('phraseRow').hidden = settings.reminderChallenge !== 'type';
  if (document.activeElement !== $('reminderPhrase')) $('reminderPhrase').value = settings.reminderPhrase;
  $('snoozeMin').value = String(settings.reminderSnoozeMin);
  $('maxSnoozes').value = String(settings.reminderMaxSnoozes);

  const look = settings.reminderLook;
  const setLook = (patch) => save({ reminderLook: { ...look, ...patch } });
  const cards = $('lookCards');
  cards.innerHTML = '';
  for (const id of ANM.REMINDER_ORDER) {
    const L = ANM.REMINDER_LOOKS[id];
    const b = el('button', { class: 'look-card', role: 'radio', 'aria-checked': String(look.preset === id), 'data-key': 'look:' + id },
      `<div class="sw" style="background:${L.bg};color:${L.ink}">11:00</div><b>${ANM.escapeHTML(L.name)}</b>`);
    b.addEventListener('click', () => setLook({ preset: id }));
    cards.appendChild(b);
  }
  const seg = (box, options, current, key) => {
    box.innerHTML = '';
    for (const [id, label] of options) {
      const b = el('button', { role: 'radio', 'aria-checked': String(current === id), 'data-key': key + ':' + id }, ANM.escapeHTML(label));
      b.addEventListener('click', () => setLook({ [key]: id }));
      box.appendChild(b);
    }
  };
  seg($('lookClock'), [['12', '12-hour'], ['24', '24-hour']], look.clock, 'clock');
  seg($('lookFont'), Object.entries(ANM.REMINDER_FONTS).map(([id, f]) => [id, f.name]), look.font, 'font');
  $('lookSeconds').checked = look.seconds;
  $('lookDate').checked = look.date;

  if (previewReminder) previewReminder.hide();
  previewReminder = new ANM.ReminderScreen(reminderSample(), { container: $('lookPreview') });
  previewReminder.show();
}

/* ---------- your time & YouTube ---------- */

const fillSelect = (sel, choices, value) => {
  sel.innerHTML = choices.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  sel.value = String(value);
};

function renderFocus() {
  $('trackingOn').checked = settings.trackingOn;
  fillSelect($('shortsLimit'), ANM.LIMIT_CHOICES, settings.shortsLimit);
  fillSelect($('youtubeLimit'), ANM.LIMIT_CHOICES, settings.youtubeLimit);
  if (!$('limitMinutes').options.length) fillSelect($('limitMinutes'), ANM.LIMIT_CHOICES.slice(1), 30);

  const ul = $('siteLimits');
  ul.innerHTML = '';
  for (const l of settings.siteLimits) {
    const li = el('li');
    li.appendChild(document.createTextNode(`${l.host} · ${ANM.LIMIT_CHOICES.find(([v]) => v === l.minutes)?.[1] || l.minutes + ' min'} a day`));
    const x = el('button', { 'aria-label': `Remove limit for ${l.host}`, title: 'Remove' }, '×');
    x.addEventListener('click', () => save({ siteLimits: settings.siteLimits.filter((y) => y.host !== l.host) }));
    li.appendChild(x);
    ul.appendChild(li);
  }

  renderYTFocus();

  $('ytHideShorts').checked = settings.ytHideShorts;
  $('ytShortsAsVideos').checked = settings.ytShortsAsVideos;
  $('ytHideMixes').checked = settings.ytHideMixes;
  $('ytFilterOn').checked = settings.ytFilterOn;
  $('ytFilterBox').hidden = !settings.ytFilterOn;
  const box = $('ytCategories');
  box.innerHTML = '';
  for (const id of ANM.YT_CATEGORY_ORDER) {
    const c = ANM.YT_CATEGORIES[id];
    const on = settings.ytCategories.includes(id);
    const b = el('button', { type: 'button', 'aria-pressed': String(on), 'data-key': 'ytcat:' + id }, ANM.escapeHTML(`${c.emoji} ${c.name}`));
    b.addEventListener('click', () => save({ ytCategories: on ? settings.ytCategories.filter((x) => x !== id) : [...settings.ytCategories, id] }));
    box.appendChild(b);
  }
  if (document.activeElement !== $('ytCustomWords')) $('ytCustomWords').value = settings.ytCustomWords;
  $('ytSurprise').value = String(settings.ytSurprise);
  $('ytFilterSidebar').checked = settings.ytFilterSidebar;
}

// A tiny picture of a look: its background, a card and its accent.
function lookSwatch(t) {
  const c = t.colors;
  return `<span class="look-sw" aria-hidden="true" style="background:${c.bg};border-color:${c.border}"><i style="background:${c.surface};border-color:${c.border}"></i><b style="background:${c.accent}"></b></span>`;
}

// What YouTube Focus won't suggest again: roulette's past picks (ytRoulette.seen), and videos you've
// watched or skipped (ytPast). In chrome.storage.local, or localStorage on dev pages.
async function readPast() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return (await chrome.storage.local.get({ ytPast: [] })).ytPast || [];
  try { return JSON.parse(localStorage.getItem('anm-ytPast') || '[]'); } catch (e) { return []; }
}
async function clearPast() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return chrome.storage.local.remove('ytPast');
  localStorage.removeItem('anm-ytPast');
}
async function readRoulette() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return (await chrome.storage.local.get({ ytRoulette: {} })).ytRoulette || {};
  try { return JSON.parse(localStorage.getItem('anm-ytRoulette') || '{}'); } catch (e) { return {}; }
}
async function writeRoulette(st) {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return chrome.storage.local.set({ ytRoulette: st });
  localStorage.setItem('anm-ytRoulette', JSON.stringify(st));
}
async function renderRouletteHistory() {
  const n = new Set([...((await readRoulette()).seen || []), ...await readPast()]).size;
  $('rouletteHistory').textContent = n
    ? `${n.toLocaleString()} ${n === 1 ? "video you've" : "videos you've"} watched, skipped or been shown won't come up again in roulette or your categories.`
    : "Videos you've watched, skipped or been shown won't come up again in roulette or your categories.";
  $('clearRouletteHistory').hidden = !n;
}

// Three made-up videos (drawn here, so nothing is loaded), in the look the Focus screen will use.
const CARD_SAMPLES = [
  ['Slow morning: pancakes from scratch', 'Little Kitchen', '182K views · 2 days ago', '12:40', '#f6b98a', '#fff1dc', '#e0784f'],
  ['Night train through the mountains, no talking', 'Window Seat', '1.1M views · 3 weeks ago', '1:05:48', '#3b4a7a', '#f3e6b3', '#1f2a4d'],
  ['Learn this dance in ten minutes', 'Studio Nine', '64K views · 5 hours ago', '10:02', '#9ed2b8', '#fffbe8', '#4c9a78']
];

function renderVideoCards() {
  const look = ANM.cardLook(settings), box = $('ytCardLooks');
  box.innerHTML = '';
  for (const [id, l] of Object.entries(ANM.CARD_LOOKS)) {
    const b = el('button', { type: 'button', role: 'radio', class: 'look', 'aria-checked': String(look.id === id), 'data-key': 'cardlook:' + id }, `<span>${ANM.escapeHTML(l.name)}</span>`);
    b.addEventListener('click', () => save({ ytCards: ANM.cardLookSettings(id) }));
    box.appendChild(b);
  }
  // Changing one part of a look makes it your own.
  if (look.id === 'custom') box.appendChild(el('button', { type: 'button', role: 'radio', class: 'look', 'aria-checked': 'true', 'data-key': 'cardlook:custom' }, '<span>Your own</span>'));

  const opts = $('ytCardOptions');
  if (!opts.children.length) {
    for (const [key, o] of Object.entries(ANM.CARD_OPTIONS)) {
      const label = el('label', {}, ANM.escapeHTML(o.label) + ' ');
      const sel = el('select', { id: 'ytCard-' + key });
      sel.addEventListener('change', () => { const { id, ...now } = ANM.cardLook(settings); save({ ytCards: { ...now, [key]: sel.value } }); });
      label.appendChild(sel);
      opts.appendChild(label);
    }
  }
  for (const [key, o] of Object.entries(ANM.CARD_OPTIONS)) fillSelect($('ytCard-' + key), o.choices, look[key]);

  const host = $('ytCardPreview');
  if (!host.shadowRoot) {
    const art = (a, b, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="${a}"/><circle cx="196" cy="70" r="34" fill="${b}"/><path d="M0 180V130Q80 80 160 128T320 112V180Z" fill="${c}"/></svg>`);
    host.attachShadow({ mode: 'open' }).innerHTML = `<style>
      :host { background: var(--anm-bg); }
      .wrap { padding: 24px; }
      .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
      .card { position: relative; min-width: 0; }
      ${ANM.CARD_CSS}
      @media (max-width: 620px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .card:nth-child(3) { display: none; } }
    </style><div class="wrap"><div class="grid">${CARD_SAMPLES.map(([t, ch, meta, len, a, b, c]) => `<div class="card"><div class="thumb"><img alt="" src="${art(a, b, c)}"><span class="len">${len}</span></div>
      <div class="title">${t}</div><div class="by"><span class="ch">${ch}</span><span class="meta"> · ${meta}</span></div></div>`).join('')}</div></div>`;
  }
  host.setAttribute('style', ANM.themeVars(ANM.focusTheme(settings)));
  ANM.applyCardLook(host.shadowRoot.querySelector('.wrap'), settings);
}

function renderYTFocus() {
  $('ytFocusOn').checked = settings.ytFocusOn;
  $('ytFocusBox').hidden = !settings.ytFocusOn;
  const modes = $('ytFocusModes');
  modes.innerHTML = '';
  for (const m of ANM.FOCUS_MODES) {
    const b = el('button', { type: 'button', role: 'radio', class: 'focus-mode', 'aria-checked': String(settings.ytFocusMode === m.id), 'data-key': 'focusmode:' + m.id },
      `<span class="fm-icon" aria-hidden="true">${m.icon}</span><span><b>${ANM.escapeHTML(m.name)}</b><small>${ANM.escapeHTML(m.desc)}</small></span>`);
    b.addEventListener('click', () => save({ ytFocusMode: m.id }));
    modes.appendChild(b);
  }
  const strict = $('ytStrictModes');
  strict.innerHTML = '';
  for (const m of ANM.STRICT_MODES) {
    const b = el('button', { type: 'button', role: 'radio', class: 'focus-mode', 'aria-checked': String(settings.ytStrict === m.id), 'data-key': 'strict:' + m.id },
      `<span class="fm-icon" aria-hidden="true">${m.icon}</span><span><b>${ANM.escapeHTML(m.name)}</b><small>${ANM.escapeHTML(m.desc)}</small></span>`);
    b.addEventListener('click', () => save({ ytStrict: m.id }));
    strict.appendChild(b);
  }
  $('ytStrictRestRow').hidden = settings.ytStrict !== 'one';
  fillSelect($('ytStrictRest'), [[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours']], settings.ytStrictRest);
  $('ytOpensNote').hidden = !['one', 'list'].includes(settings.ytStrict);
  $('ytOpensNote').textContent = settings.ytStrict === 'one' ? 'One thing is on, so Focus opens on search.' : 'My list only is on, so Focus opens on your lists.';
  const looks = $('ytFocusLooks');
  looks.innerHTML = '';
  for (const id of ANM.FOCUS_THEME_ORDER) {
    const t = id === 'same' ? ANM.getTheme(settings.theme) : ANM.FOCUS_THEMES[id] || ANM.THEMES[id];
    const name = id === 'same' ? `Same as Browser Buddy (${t.name})` : t.name;
    const b = el('button', { type: 'button', role: 'radio', class: 'look', 'aria-checked': String((settings.ytFocusTheme || 'same') === id), 'data-key': 'focuslook:' + id, title: t.tagline || '' },
      `${lookSwatch(t)}<span>${ANM.escapeHTML(name)}</span>`);
    b.addEventListener('click', () => save({ ytFocusTheme: id }));
    looks.appendChild(b);
  }
  const page = ANM.focusTheme(settings).colors, ownInk = ANM.isHex(settings.ytCommentInk);
  $('ytPageBg').value = page.bg;
  $('ytPageBgReset').hidden = !settings.ytPageBg;
  $('ytCommentInk').value = ownInk ? settings.ytCommentInk : page.ink;
  $('ytCommentInkReset').hidden = !ownInk;
  $('ytInkNote').hidden = !ownInk || ANM.contrast(settings.ytCommentInk, page.bg) >= 3;
  renderVideoCards();
  renderCategories();
  fillSelect($('ytFocusPerSet'), [2, 3, 4, 6, 8].map((n) => [n, String(n)]), settings.ytFocusPerSet);
  fillSelect($('ytFocusMaxSets'), [[1, '1 (no "show others")'], [2, '2'], [3, '3'], [5, '5'], [10, '10']], settings.ytFocusMaxSets);
  fillSelect($('ytFocusUploaded'), ANM.FOCUS_UPLOADED.map((u) => [u.id, u.label]), ANM.focusUploaded(settings.ytFocusUploaded).id);
  fillSelect($('ytRouletteCount'), [1, 2, 3, 4, 5, 6].map((n) => [n, String(n)]), settings.ytRouletteCount);
  fillSelect($('ytRouletteSpins'), [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [10, '10'], [0, 'No limit']], settings.ytRouletteSpins);
  $('ytRouletteSource').value = settings.ytRouletteSource;
  const block = $('ytBlockCategories');
  block.innerHTML = '';
  for (const id of ANM.YT_CATEGORY_ORDER) {
    const c = ANM.YT_CATEGORIES[id];
    const on = (settings.ytBlockCategories || []).includes(id);
    const b = el('button', { type: 'button', 'aria-pressed': String(on), 'data-key': 'ytblock:' + id, title: on ? `Showing no ${c.name}` : `Never show ${c.name}` },
      ANM.escapeHTML(`${on ? '🚫' : c.emoji} ${c.name}`));
    b.addEventListener('click', () => save({ ytBlockCategories: on ? settings.ytBlockCategories.filter((x) => x !== id) : [...(settings.ytBlockCategories || []), id] }));
    block.appendChild(b);
  }
  if (document.activeElement !== $('ytBlockWords')) $('ytBlockWords').value = settings.ytBlockWords || '';
  renderRouletteHistory();
  $('ytPausedNote').hidden = !ANM.isPaused(settings, 'youtube.com');
  $('sumSearch').textContent = `${settings.ytFocusPerSet} at a time, ${ANM.focusUploaded(settings.ytFocusUploaded).label.toLowerCase()}`;
  $('sumRoulette').textContent = `${settings.ytRouletteCount} at a time, ${settings.ytRouletteSpins ? settings.ytRouletteSpins + ' spins an hour' : 'no spin limit'}`;
  $('sumWatch').textContent = settings.ytFocusCleanPlayer ? 'Just the video' : "YouTube's own page";
  $('ytFocusCleanPlayer').checked = settings.ytFocusCleanPlayer;
  $('ytFocusEndReturn').checked = settings.ytFocusEndReturn;
  fillSelect($('ytBarStay'), [[0, 'only when I point at the top'], [10, 'for 10 seconds'], [60, 'for 1 minute'], [600, 'for 10 minutes'], [-1, 'always']], settings.ytBarStay);
  $('ytOneTab').checked = settings.ytOneTab;
  $('ytFocusComments').checked = settings.ytFocusComments;
  $('ytFocusHideWatchRecs').checked = settings.ytFocusHideWatchRecs;
  $('ytHideRecsRow').hidden = settings.ytFocusCleanPlayer; // the clean player already hides them

  const ul = $('ytExcluded');
  ul.innerHTML = '';
  const list = settings.ytExcludedChannels || [];
  if (!list.length) ul.appendChild(el('li', { class: 'empty' }, 'No channels yet.'));
  for (const c of list) {
    const li = el('li');
    li.appendChild(document.createTextNode(c.name));
    if (c.handle && ANM.ytChannelKey(c.handle) !== ANM.ytChannelKey(c.name)) li.appendChild(el('span', { class: 'handle' }, ANM.escapeHTML(c.handle)));
    const x = el('button', { 'aria-label': `Stop excluding ${c.name}`, title: 'Remove' }, '×');
    x.addEventListener('click', () => save({ ytExcludedChannels: list.filter((y) => y !== c) }));
    li.appendChild(x);
    ul.appendChild(li);
  }
}

/* ---------- YouTube Focus: search categories ---------- */

const categories = () => ANM.focusCategories(settings).map((c) => ({ ...c }));
const saveCategories = (list) => save({ ytFocusCategories: list });

function renderCategories() {
  const ol = $('ytCatList');
  ol.innerHTML = '';
  const list = categories();
  if (!list.length) ol.appendChild(el('li', { class: 'empty' }, 'No categories. Add one below, or pick a ready-made one.'));
  list.forEach((c, i) => {
    const li = el('li', { class: 'cat' });
    li.innerHTML = `
      <input class="c-emoji" type="text" maxlength="4" aria-label="Emoji" data-key="cat:${i}:emoji" placeholder="·">
      <input class="c-name" type="text" aria-label="Name" data-key="cat:${i}:label" placeholder="Name">
      <input class="c-q" type="text" aria-label="Searches for" data-key="cat:${i}:q" placeholder="Searches for">
      <label class="mini-toggle c-recent" title="Only videos from this week"><input type="checkbox" data-key="cat:${i}:recent"> This week</label>
      <span class="c-btns">
        <button type="button" class="c-up" aria-label="Move ${ANM.escapeHTML(c.label)} up" title="Move up" data-key="cat:${i}:up">↑</button>
        <button type="button" class="c-down" aria-label="Move ${ANM.escapeHTML(c.label)} down" title="Move down" data-key="cat:${i}:down">↓</button>
        <button type="button" class="c-x" aria-label="Remove ${ANM.escapeHTML(c.label)}" title="Remove">×</button>
      </span>`;
    const [emoji, name, q] = li.querySelectorAll('input[type="text"]');
    const recent = li.querySelector('input[type="checkbox"]');
    emoji.value = c.emoji || '';
    name.value = c.label || '';
    q.value = c.q || '';
    recent.checked = !!c.recent;
    const update = (patch) => { const next = categories(); next[i] = { ...next[i], ...patch }; saveCategories(next); };
    emoji.addEventListener('change', () => update({ emoji: emoji.value.trim() }));
    name.addEventListener('change', () => update({ label: name.value.trim() || q.value.trim() }));
    q.addEventListener('change', () => update({ q: q.value.trim() || name.value.trim() }));
    recent.addEventListener('change', () => update({ recent: recent.checked }));
    const move = (d) => { const next = categories(); const [x] = next.splice(i, 1); next.splice(i + d, 0, x); saveCategories(next); };
    const up = li.querySelector('.c-up'), down = li.querySelector('.c-down');
    up.disabled = i === 0;
    down.disabled = i === list.length - 1;
    up.addEventListener('click', () => move(-1));
    down.addEventListener('click', () => move(1));
    li.querySelector('.c-x').addEventListener('click', () => saveCategories(categories().filter((_, j) => j !== i)));
    ol.appendChild(li);
  });
  // Ready-made ones you don't have yet.
  const box = $('ytCatSuggest');
  box.innerHTML = '';
  const have = new Set(list.map((c) => c.id));
  const missing = ANM.FOCUS_CHIP_ORDER.filter((id) => !have.has(id));
  if (missing.length) box.appendChild(el('span', { class: 'cat-suggest-label' }, 'Ready-made:'));
  for (const id of missing) {
    const c = ANM.FOCUS_CHIPS[id];
    const b = el('button', { type: 'button', 'data-key': 'catadd:' + id, title: `Searches “${c.q}”` }, ANM.escapeHTML(`+ ${c.emoji} ${c.label}`));
    b.addEventListener('click', () => saveCategories([...categories(), { id, emoji: c.emoji, label: c.label, q: c.q, recent: !!c.params }]));
    box.appendChild(b);
  }
}

function wireCategories() {
  $('ytCatAdd').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = $('catName').value.trim(), q = $('catQuery').value.trim();
    if (!label && !q) { $('catName').focus(); return; }
    const item = { id: 'c' + Math.random().toString(36).slice(2, 8), emoji: $('catEmoji').value.trim(), label: label || q, q: q || label, recent: $('catRecent').checked };
    ['catEmoji', 'catName', 'catQuery'].forEach((id) => { $(id).value = ''; });
    $('catRecent').checked = false;
    saveCategories([...categories(), item]);
    $('catName').focus();
  });
}

/* ---------- pinned apps ---------- */

const favicon = (url, size = 32) => (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
  ? chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(url) + '&size=' + size : '';

// "yourname.github.io/my-app" → "https://yourname.github.io/my-app/"
function appUrl(input) {
  const p = ANM.parseSitePattern(input);
  if (!p) return '';
  const raw = String(input).trim();
  const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw);
  return u.origin + (p.path ? p.path + '/' : '/');
}

let appIcons = {};
if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
  chrome.storage.local.get({ appIcons: {} }).then((r) => { appIcons = r.appIcons || {}; if (settings) renderApps(); }).catch(() => {});
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.appIcons) { appIcons = c.appIcons.newValue || {}; if (settings) renderApps(); } });
}

function renderApps() {
  $('appsOn').checked = settings.appsOn;
  $('appsBox').hidden = !settings.appsOn;
  const ol = $('appList');
  ol.innerHTML = '';
  const list = settings.apps || [];
  if (!list.length) ol.appendChild(el('li', { class: 'empty' }, 'No apps yet. Add one below.'));
  list.forEach((a, i) => {
    const li = el('li', { class: 'app-row' });
    const logo = ANM.builtInAppIcon(a.url) || (appIcons[a.id] && appIcons[a.id].src) || favicon(a.url);
    li.innerHTML = `
      <span class="app-ic">${logo ? '<img alt="">' : ''}<i>${ANM.escapeHTML((a.name || '?').charAt(0).toUpperCase())}</i></span>
      <input class="a-name" type="text" aria-label="Name" data-key="app:${i}:name">
      <input class="a-url" type="text" aria-label="Address" data-key="app:${i}:url">
      <select class="a-alert" title="When something's unread" aria-label="${ANM.escapeHTML(a.name)}: when something's unread, show" data-key="app:${i}:alert"></select>
      <span class="a-key">${i < 4 ? '⌥' + (i + 1) : ''}</span>
      <span class="c-btns">
        <button type="button" class="c-up" title="Move up" aria-label="Move ${ANM.escapeHTML(a.name)} up" data-key="app:${i}:up">↑</button>
        <button type="button" class="c-down" title="Move down" aria-label="Move ${ANM.escapeHTML(a.name)} down" data-key="app:${i}:down">↓</button>
        <button type="button" class="c-x" title="Remove" aria-label="Remove ${ANM.escapeHTML(a.name)}">×</button>
      </span>`;
    const ic = li.querySelector('.app-ic img');
    if (ic) {
      ic.addEventListener('error', () => ic.remove());
      ANM.AppLogos.paint(ic, logo, a.url, settings, ANM.getTheme(settings.theme));
    }
    const [name, url] = li.querySelectorAll('input');
    name.value = a.name || '';
    url.value = (a.url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
    const update = (patch) => { const next = (settings.apps || []).map((x) => ({ ...x })); next[i] = { ...next[i], ...patch }; save({ apps: next }); };
    name.addEventListener('change', () => update({ name: name.value.trim() || a.name }));
    url.addEventListener('change', () => { const u = appUrl(url.value); if (u) update({ url: u }); else url.value = a.url; });
    const alert = li.querySelector('.a-alert');
    fillSelect(alert, ANM.APP_ALERTS.map(([v, t]) => [v, 'Unread: ' + t.toLowerCase()]), a.alert || 'count');
    alert.addEventListener('change', () => update({ alert: alert.value }));
    const move = (d) => { const next = [...(settings.apps || [])]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x); save({ apps: next }); };
    const up = li.querySelector('.c-up'), down = li.querySelector('.c-down');
    up.disabled = i === 0;
    down.disabled = i === list.length - 1;
    up.addEventListener('click', () => move(-1));
    down.addEventListener('click', () => move(1));
    li.querySelector('.c-x').addEventListener('click', () => save({ apps: (settings.apps || []).filter((_, j) => j !== i) }));
    ol.appendChild(li);
  });

  const looks = $('appsLooks');
  looks.innerHTML = '';
  for (const id of ANM.FOCUS_THEME_ORDER) {
    const t = ANM.lookTheme(id, settings);
    const label = id === 'same' ? `Same as Browser Buddy (${t.name})` : t.name;
    const b = el('button', { type: 'button', role: 'radio', class: 'look', 'aria-checked': String((settings.appsTheme || 'same') === id), 'data-key': 'appslook:' + id, title: t.tagline || '' },
      `${lookSwatch(t)}<span>${ANM.escapeHTML(label)}</span>`);
    b.addEventListener('click', () => save({ appsTheme: id }));
    looks.appendChild(b);
  }
  const pick = (id, list) => {
    const box = $(id);
    box.innerHTML = '';
    for (const o of list) {
      const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(settings[id] === o.id), 'data-key': id + ':' + o.id }, o.name);
      b.addEventListener('click', () => save({ [id]: o.id }));
      box.appendChild(b);
    }
  };
  pick('appsStyle', ANM.ICON_STYLES);
  pick('appsSize', ANM.APP_SIZES);
  $('appsStyleNote').textContent = {
    original: "Each site's own logo.",
    flat: 'The same circle for every app, in one solid colour. No gradients.',
    minimal: 'Thin line symbols, all the same weight.'
  }[settings.appsStyle] || '';
  const logos = $('appsLogos');
  logos.innerHTML = '';
  for (const { id, name } of ANM.LOGO_STYLES) {
    const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String((settings.appsLogo || 'original') === id), 'data-key': 'appslogo:' + id }, ANM.escapeHTML(name));
    b.addEventListener('click', () => save({ appsLogo: id }));
    logos.appendChild(b);
  }
  $('appsLogoColor').hidden = settings.appsLogo !== 'custom';
  $('appsLogoColor').value = settings.appsLogoColor;
  const badge = $('appsBadge');
  badge.innerHTML = '';
  for (const [id, name] of ANM.APP_BADGES) {
    const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String((settings.appsBadge || 'red') === id), 'data-key': 'appsbadge:' + id }, name);
    b.addEventListener('click', () => save({ appsBadge: id }));
    badge.appendChild(b);
  }
  const side = $('appsSide');
  side.innerHTML = '';
  for (const id of ['left', 'right']) {
    const b = el('button', { role: 'radio', 'aria-checked': String((settings.appsSide || 'right') === id), 'data-key': 'appsside:' + id }, id === 'left' ? 'Left' : 'Right');
    b.addEventListener('click', () => save({ appsSide: id }));
    side.appendChild(b);
  }
  $('appsTuck').checked = settings.appsTuck;
  $('appsResetPos').hidden = typeof settings.appsY !== 'number';
  $('appsPin').checked = settings.appsPin;
  $('appsOpenAtStartup').checked = settings.appsOpenAtStartup;
}

function wireApps() {
  for (const id of ['appsOn', 'appsTuck', 'appsPin', 'appsOpenAtStartup']) $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  $('appsLogoColor').addEventListener('change', (e) => save({ appsLogoColor: e.target.value }));
  $('appsResetPos').addEventListener('click', () => save({ appsY: null }));
  $('appAdd').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = appUrl($('appUrl').value);
    if (!url) { $('appUrl').focus(); return; }
    const name = $('appName').value.trim() || ANM.parseSitePattern(url).host.split('.')[0].replace(/^./, (c) => c.toUpperCase());
    $('appName').value = ''; $('appUrl').value = '';
    save({ apps: [...(settings.apps || []), { id: 'a' + Math.random().toString(36).slice(2, 8), name, url }] });
  });
  $('appsShortcuts').addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.tabs) chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
}

function renderOneTab() {
  $('oneTabOn').checked = settings.oneTabOn;
  const ul = $('oneTabSites');
  ul.innerHTML = '';
  const list = settings.oneTabSites || [];
  if (!list.length) ul.appendChild(el('li', { class: 'empty' }, 'No sites yet.'));
  for (const site of list) {
    const li = el('li');
    li.appendChild(document.createTextNode(site));
    const x = el('button', { 'aria-label': `Stop keeping ${site} to one tab`, title: 'Remove' }, '×');
    x.addEventListener('click', () => save({ oneTabSites: list.filter((y) => y !== site) }));
    li.appendChild(x);
    ul.appendChild(li);
  }
}

function wireOneTab() {
  $('oneTabOn').addEventListener('change', (e) => save({ oneTabOn: e.target.checked }));
  $('addOneTab').addEventListener('submit', (e) => {
    e.preventDefault();
    const keys = $('oneTabInput').value.split(/[,\n]+/).map((x) => ANM.parseSitePattern(x)).filter(Boolean).map((p) => p.key);
    if (!keys.length) { $('oneTabInput').focus(); return; }
    $('oneTabInput').value = '';
    const list = settings.oneTabSites || [];
    save({ oneTabSites: [...list, ...keys.filter((k, i) => !list.includes(k) && keys.indexOf(k) === i)] });
  });
}

function wireFocus() {
  wireOneTab();
  wireApps();
  $('ytBarStay').addEventListener('change', (e) => save({ ytBarStay: +e.target.value }));
  for (const id of ['ytPageBg', 'ytCommentInk']) {
    $(id).addEventListener('change', (e) => save({ [id]: e.target.value }));
    $(id + 'Reset').addEventListener('click', () => save({ [id]: '' }));
  }
  $('ytFocusOn').addEventListener('change', (e) => save({ ytFocusOn: e.target.checked }));
  $('ytFocusHideWatchRecs').addEventListener('change', (e) => save({ ytFocusHideWatchRecs: e.target.checked }));
  $('ytFocusComments').addEventListener('change', (e) => save({ ytFocusComments: e.target.checked }));
  $('ytFocusCleanPlayer').addEventListener('change', (e) => save({ ytFocusCleanPlayer: e.target.checked }));
  $('ytFocusEndReturn').addEventListener('change', (e) => save({ ytFocusEndReturn: e.target.checked }));
  $('ytOneTab').addEventListener('change', (e) => save({ ytOneTab: e.target.checked }));
  for (const id of ['ytFocusPerSet', 'ytFocusMaxSets', 'ytRouletteCount', 'ytRouletteSpins', 'ytStrictRest']) {
    $(id).addEventListener('change', (e) => save({ [id]: +e.target.value }));
  }
  $('ytFocusUploaded').addEventListener('change', (e) => save({ ytFocusUploaded: e.target.value }));
  $('ytRouletteSource').addEventListener('change', (e) => save({ ytRouletteSource: e.target.value }));
  $('ytBlockWords').addEventListener('change', (e) => save({ ytBlockWords: e.target.value }));
  $('clearRouletteHistory').addEventListener('click', async () => {
    const st = await readRoulette();
    await writeRoulette({ ...st, seen: (st.current || []).map((v) => v.id) }); // keep what's on screen
    await clearPast();
    renderRouletteHistory();
  });
  wireCategories();
  $('addExcluded').addEventListener('submit', (e) => {
    e.preventDefault();
    const ch = ANM.ytChannelFromInput($('excludeInput').value);
    if (!ch) { $('excludeInput').focus(); return; }
    $('excludeInput').value = '';
    const list = settings.ytExcludedChannels || [];
    if (!ANM.ytIsExcluded(list, ch)) save({ ytExcludedChannels: [...list, ch] });
  });

  const bool = (id) => $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  ['trackingOn', 'ytHideShorts', 'ytShortsAsVideos', 'ytHideMixes', 'ytFilterOn', 'ytFilterSidebar'].forEach(bool);
  $('shortsLimit').addEventListener('change', (e) => save({ shortsLimit: +e.target.value }));
  $('youtubeLimit').addEventListener('change', (e) => save({ youtubeLimit: +e.target.value }));
  $('ytSurprise').addEventListener('change', (e) => save({ ytSurprise: +e.target.value }));
  $('ytCustomWords').addEventListener('change', (e) => save({ ytCustomWords: e.target.value }));
  $('addLimit').addEventListener('submit', (e) => {
    e.preventDefault();
    const host = ANM.normalizeHost($('limitHost').value);
    if (!host) { $('limitHost').focus(); return; }
    $('limitHost').value = '';
    const minutes = +$('limitMinutes').value;
    save({ siteLimits: [...settings.siteLimits.filter((l) => l.host !== host), { host, minutes }] });
  });
  // In the extension the dashboard opens as its own tab.
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) $('openDashboard').href = chrome.runtime.getURL('focus/focus.html');
}

/* ---------- page ---------- */

function applyTheme(t) {
  const c = t.colors, r = document.documentElement.style;
  const vars = { bg: c.bg, surface: c.surface, ink: c.ink, muted: c.muted, accent: c.accent,
    'accent-ink': c.accentInk, soft: c.soft, border: c.border, font: t.font, radius: t.radius };
  for (const [k, v] of Object.entries(vars)) r.setProperty('--' + k, v);
  document.documentElement.style.colorScheme = settings.theme === 'midnight' || settings.theme === 'retro' ? 'dark' : 'light';
  $('heroArt').innerHTML = ANM.mascotHTML(t, 'full');
}

function renderAllowlist() {
  const ul = $('allowlist');
  ul.innerHTML = '';
  $('pausedCount').hidden = !settings.allowlist.length;
  $('pausedCount').textContent = settings.allowlist.length;
  if (!settings.allowlist.length) {
    ul.appendChild(el('li', { class: 'empty' }, 'No paused sites. Browser Buddy runs everywhere.'));
    return;
  }
  for (const host of settings.allowlist) {
    const li = el('li');
    li.appendChild(document.createTextNode(host));
    const x = el('button', { 'aria-label': `Unpause ${host}`, title: 'Unpause' }, '×');
    x.addEventListener('click', () => save({ allowlist: settings.allowlist.filter((h) => h !== host) }));
    li.appendChild(x);
    ul.appendChild(li);
  }
}

function render() {
  const focusedKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
  const scrollY = window.scrollY;
  const t = theme();
  applyTheme(t);
  document.body.classList.toggle('off', !settings.enabled);
  $('enabled').checked = settings.enabled;
  $('enabledLabel').textContent = settings.enabled ? 'On' : 'Off everywhere';
  $('networkBlocking').checked = settings.networkBlocking;
  $('videoAds').checked = settings.videoAds;

  const themeOptions = ANM.THEME_ORDER.map((id) => ({ id, name: ANM.THEMES[id].name, desc: ANM.THEMES[id].tagline }));
  choiceCards($('themeCards'), 'Theme', themeOptions, settings.theme, (id) => save({ theme: id }), (o) => themeMini(ANM.THEMES[o.id]));
  choiceCards($('adStyleCards'), 'Hidden ad style', ANM.AD_STYLES, settings.adStyle, (id) => save({ adStyle: id }), adMini);
  choiceCards($('popupCards'), 'Pop-up handling', ANM.POPUP_MODES, settings.popupMode, (id) => save({ popupMode: id }), popupMini);
  choiceCards($('googleCards'), 'Google sponsored results', ANM.GOOGLE_MODES, settings.googleMode, (id) => save({ googleMode: id }), googleMini);

  $('seasonRow').hidden = settings.adStyle !== 'seasons';
  const seasonSeg = $('season');
  seasonSeg.innerHTML = '';
  for (const id of SEASON_IDS) {
    const now = ANM.currentSeason('auto');
    const label = id === 'auto' ? `Auto (${ANM.SEASONS[now].name})` : ANM.SEASONS[id].name;
    const icon = seasonSpriteURLs(id === 'auto' ? now : id)[0];
    const b = el('button', { role: 'radio', 'aria-checked': String(settings.season === id), 'data-key': 'season:' + id },
      `<img src="${icon}" alt="">${ANM.escapeHTML(label)}`);
    b.addEventListener('click', () => save({ season: id }));
    seasonSeg.appendChild(b);
  }

  $('dockSideRow').hidden = settings.popupMode !== 'dock';
  const seg = $('dockSide');
  seg.innerHTML = '';
  for (const side of ['left', 'right']) {
    const b = el('button', { role: 'radio', 'aria-checked': String(settings.dockSide === side), 'data-key': 'side:' + side },
      side === 'left' ? 'Left' : 'Right');
    b.addEventListener('click', () => save({ dockSide: side }));
    seg.appendChild(b);
  }

  renderAllowlist();
  renderOneTab();
  renderApps();
  renderReminders();
  renderFocus();
  renderPreviews();

  if (focusedKey) {
    const again = document.querySelector(`[data-key="${CSS.escape(focusedKey)}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  // Redrawing replaces bits of the page; make sure that never moves you.
  if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
}

// One page of settings at a time, picked in the sidebar. The page is in the address (options.html#youtube),
// so the toolbar menu can link straight to one; without one you get the page you were on last.
const PAGES = ['look', 'ads', 'youtube', 'apps', 'time', 'paused'];
const PREVIEW_PAGES = ['look', 'ads'];
let page = null;

function showPage() {
  let last = null;
  try { last = localStorage.getItem('anm-settings-page'); } catch (e) {}
  const next = [location.hash.slice(1), last].find((id) => PAGES.includes(id)) || 'look';
  if (next === page) return;
  page = next;
  try { localStorage.setItem('anm-settings-page', page); } catch (e) {}
  for (const id of PAGES) {
    $('page-' + id).hidden = id !== page;
    if (id === page) $('nav-' + id).setAttribute('aria-current', 'page');
    else $('nav-' + id).removeAttribute('aria-current');
  }
  render();
  window.scrollTo(0, 0);
}

async function init() {
  settings = await ANM.loadSettings();
  showPage();
  window.addEventListener('hashchange', showPage);
  $('ytUnpause').addEventListener('click', () => save({ allowlist: ANM.pauseList(settings, 'youtube.com', false) }));
  // Drawn again once it's open: the clock preview fits itself to its box.
  $('foldReminderLook').addEventListener('toggle', renderReminders);

  $('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
  $('networkBlocking').addEventListener('change', (e) => save({ networkBlocking: e.target.checked }));
  wireFocus();
  $('addReminder').addEventListener('click', () => {
    save({ reminders: [...settings.reminders, ANM.newReminder(settings.reminders.length)] });
  });
  $('reminderHeadsUp').addEventListener('change', (e) => save({ reminderHeadsUp: e.target.checked }));
  $('reminderPhrase').addEventListener('change', (e) => save({ reminderPhrase: e.target.value.trim() || ANM.DEFAULTS.reminderPhrase }));
  $('snoozeMin').addEventListener('change', (e) => save({ reminderSnoozeMin: +e.target.value }));
  $('maxSnoozes').addEventListener('change', (e) => save({ reminderMaxSnoozes: +e.target.value }));
  for (const [id, key] of [['lookSeconds', 'seconds'], ['lookDate', 'date']]) {
    $(id).addEventListener('change', (e) => save({ reminderLook: { ...settings.reminderLook, [key]: e.target.checked } }));
  }
  $('tryReminder').addEventListener('click', () => {
    const s = new ANM.ReminderScreen(reminderSample(), {});
    s.show();
  });
  $('simLess').addEventListener('click', () => { previewAds = Math.max(1, previewAds - 1); renderAmbientPreview(); });
  $('simMore').addEventListener('click', () => { previewAds = Math.min(20, previewAds + 1); renderAmbientPreview(); });
  $('videoAds').addEventListener('change', (e) => save({ videoAds: e.target.checked }));
  $('addSite').addEventListener('submit', (e) => {
    e.preventDefault();
    const host = ANM.normalizeHost($('siteInput').value);
    if (!host) { $('siteInput').focus(); return; }
    $('siteInput').value = '';
    if (!settings.allowlist.includes(host)) save({ allowlist: [...settings.allowlist, host].sort() });
  });

  // Keep in sync if settings change from the toolbar popup while this page is open.
  ANM.onSettingsChanged((next) => {
    if (JSON.stringify(next) !== JSON.stringify(settings)) { settings = next; render(); }
  });
}

init();
