// Quick setups: YouTube Focus set up in one click, instead of going through its settings. Used by the
// settings page, the toolbar menu and the walkthrough (setup/setup.html).
var ANM = globalThis.ANM || (globalThis.ANM = {});

// What a setup decides. Everything else about YouTube stays yours: categories, "never show", channels,
// saved videos and daily limits.
ANM.QUICK_KEYS = ['ytFocusMode', 'ytStrict', 'ytFocusTheme', 'ytPageBg', 'ytCommentInk', 'ytCards', 'ytThumbSize', 'ytTextSize',
  'ytFocusPerSet', 'ytRouletteCount', 'ytRouletteSpins', 'ytBarStay', 'ytFocusCleanPlayer', 'ytFocusEndReturn', 'ytFocusHideWatchRecs',
  'ytFocusComments', 'ytCommentStyle', 'ytCommentSpeed', 'ytCommentSize', 'ytCommentMinimal', 'ytHideShorts', 'ytHideMixes'];

// `set` is what differs from the usual settings, `points` what you'd notice.
ANM.QUICK_SETUPS = {
  minimal: {
    name: 'Minimal', desc: 'White, tidy, and only three videos to choose from.',
    points: ['Opens on three random picks', 'Large text, small tidy cards', 'Comments pass by in one line, without names'],
    set: { ytFocusMode: 'roulette', ytFocusTheme: 'clean', cards: 'tidy', ytTextSize: 'l', ytBarStay: 10,
      ytCommentStyle: 'ticker', ytCommentSpeed: 'f', ytCommentSize: 'l', ytCommentMinimal: true }
  },
  movie: {
    name: 'Movie night', desc: 'Dark, with big pictures and nobody talking.',
    points: ['Search, two big results at a time', 'Near-black screen, film-strip pictures', 'No comments anywhere'],
    set: { ytFocusTheme: 'cleanDark', cards: 'film', ytTextSize: 'l', ytFocusPerSet: 2, ytFocusComments: false }
  },
  one: {
    name: 'One and done', desc: 'For looking something up without staying for an hour.',
    points: ['Search, three results, one video', 'Then YouTube rests for a while', 'Warm paper look, no comments'],
    set: { ytStrict: 'one', ytFocusTheme: 'paper', cards: 'gallery', ytThumbSize: 's', ytBarStay: -1, ytFocusComments: false }
  },
  classic: {
    name: 'Classic', desc: 'The usual YouTube Focus, matched to your theme.',
    points: ['Search, four results at a time', 'Medium pictures and text', 'Comments beside the video, if you open them'],
    set: {}
  }
};

// Just the settings a setup decides, tidied so that two alike are the same.
ANM.takeQuick = function (settings) {
  const out = {};
  for (const k of ANM.QUICK_KEYS) out[k] = settings[k] === undefined ? ANM.DEFAULTS[k] : settings[k];
  const { id, ...cards } = ANM.cardLook(settings);
  return { ...out, ytCards: cards };
};
ANM.quickSettings = function (id) {
  const { cards = 'classic', ...set } = ANM.QUICK_SETUPS[id].set;
  return ANM.takeQuick({ ...ANM.DEFAULTS, ...set, ytCards: ANM.cardLookSettings(cards) });
};

// The setup in use: one of the above, 'mine' (your own mix), or null with YouTube Focus off.
ANM.quickSetup = function (settings) {
  if (!settings.ytFocusOn) return null;
  const now = JSON.stringify(ANM.takeQuick(settings));
  return Object.keys(ANM.QUICK_SETUPS).find((id) => JSON.stringify(ANM.quickSettings(id)) === now) || 'mine';
};

// What to save when one is picked. A mix of your own is kept (ytMySetup), so trying another never loses it.
ANM.pickQuick = function (settings, id) {
  const now = ANM.quickSetup(settings);
  if (id === now) return {};
  const mine = now === 'mine' ? { ytMySetup: ANM.takeQuick(settings) } : {};
  const next = id === 'mine' ? ANM.takeQuick({ ...ANM.DEFAULTS, ...settings.ytMySetup }) : ANM.quickSettings(id);
  return { ...next, ...mine, ytFocusOn: true };
};

// All of them, in order: [{ id, name, desc, points, look (settings, for drawing it), on }]
ANM.quickList = function (settings) {
  const now = ANM.quickSetup(settings);
  const list = Object.entries(ANM.QUICK_SETUPS).map(([id, q]) => ({ id, name: q.name, desc: q.desc, points: q.points, look: ANM.quickSettings(id) }));
  if (now === 'mine' || settings.ytMySetup) {
    list.unshift({ id: 'mine', name: 'Yours', desc: now === 'mine' ? 'Everything the way you have it now.' : 'The way you had it before.',
      points: ['Kept when you try another one'], look: ANM.takeQuick(now === 'mine' ? settings : { ...ANM.DEFAULTS, ...settings.ytMySetup }) });
  }
  return list.map((q) => ({ ...q, look: { theme: settings.theme, ...q.look }, on: q.id === now }));
};

/* ---------- the cards ---------- */

// A small picture of the screen it opens on, drawn with the same CSS as the real one.
ANM.quickPicture = function (look) {
  const art = [['#f2c18f', '#fff3df', '#d98056'], ['#3f4b7c', '#f6e9b8', '#232c52'], ['#a9d3bb', '#fffbe9', '#5f9d7d'], ['#d9b8d6', '#fff4fb', '#a06f9b']];
  const pic = ([a, b, c]) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"><rect width="320" height="180" fill="${a}"/><circle cx="208" cy="66" r="32" fill="${b}"/><path d="M0 180V128q70-52 150-16t170-22v90z" fill="${c}"/></svg>`);
  const roulette = look.ytStrict === 'off' && look.ytFocusMode === 'roulette';
  const n = look.ytStrict === 'one' ? 3 : Math.min(4, roulette ? look.ytRouletteCount : look.ytFocusPerSet);
  const cards = art.slice(0, n).map((a) => `<div class="card"><div class="thumb"><img alt="" src="${pic(a)}"></div><i class="bar"></i><i class="bar short"></i></div>`).join('');
  const line = look.ytFocusComments && look.ytCommentStyle === 'ticker' ? '<div class="tick"><i></i><i></i><i></i></div>' : '';
  return `<span class="top">${roulette ? '<b class="spin">Hit me</b>' : '<b class="find"></b>'}</span><span class="grid" style="--n:${n}">${cards}</span>${line}`;
};

// Draws them as cards to pick from. `extra` adds one more at the end ({ id, name, desc, on }).
ANM.quickCards = function (host, settings, onPick, extra) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const focused = root.activeElement && root.activeElement.dataset.id;
  root.innerHTML = `<style>${ANM.CARD_CSS}
    * { box-sizing: border-box; }
    .setups { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; }
    .setup { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; overflow: hidden; background: var(--surface);
      border: 2px solid var(--border); border-radius: min(18px, var(--radius)); color: var(--ink); font: 14px/1.4 var(--font); }
    .setup:hover { border-color: var(--accent); }
    .setup[aria-checked="true"] { border-color: var(--accent); box-shadow: 0 0 0 3px var(--soft); }
    .setup:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
    .pic { position: relative; height: 138px; overflow: hidden; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 16px 16px 0; background: var(--anm-bg); }
    .top { display: flex; justify-content: center; width: 100%; }
    .find { width: 62%; height: 16px; border-radius: 9px; background: var(--anm-surface); border: 1.5px solid var(--anm-border); }
    .spin { padding: 1px 12px; border-radius: 9px; background: var(--anm-accent); color: var(--anm-accent-ink); font: 700 10px/14px var(--anm-font); }
    .grid { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 24px; width: 100%; zoom: .5; }
    [data-thumb="s"] .grid { width: 80%; }
    .card { min-width: 0; }
    .bar { display: block; height: 9px; border-radius: 5px; margin-top: 12px; background: var(--anm-ink); opacity: .75; }
    .bar.short { width: 55%; margin-top: 8px; opacity: .3; }
    .tick { position: absolute; left: 0; right: 0; bottom: 9px; display: flex; gap: 14px; padding-left: 20px; }
    .tick i { flex: none; width: 74px; height: 4px; border-radius: 3px; background: var(--anm-ink); opacity: .4; }
    .words { padding: 12px 15px 15px; display: flex; flex-direction: column; gap: 3px; border-top: 1px solid var(--border); flex: 1; }
    .words b { font-size: 15.5px; font-weight: 800; }
    .words span { color: var(--muted); }
    .words ul { margin: 7px 0 0; padding: 0; list-style: none; display: grid; gap: 3px; font-size: 13px; }
    .words li { padding-left: 14px; position: relative; } .words li::before { content: ""; position: absolute; left: 2px; top: .55em; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
    .plain .words { border: 0; justify-content: center; }
    @media (max-width: 520px) { .setups { grid-template-columns: 1fr; } }
  </style><div class="setups"></div>`;
  const box = root.firstElementChild.nextElementSibling;
  for (const q of [...ANM.quickList(settings), ...(extra ? [extra] : [])]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'setup' + (q.look ? '' : ' plain');
    b.dataset.id = q.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(!!q.on));
    b.innerHTML = `${q.look ? `<span class="pic" aria-hidden="true">${ANM.quickPicture(q.look)}</span>` : ''}
      <span class="words"><b>${q.name}</b><span>${q.desc}</span>${q.points ? `<ul>${q.points.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}</span>`;
    if (q.look) {
      const pic = b.querySelector('.pic');
      pic.setAttribute('style', ANM.themeVars(ANM.focusTheme(q.look)));
      ANM.applyCardLook(pic, q.look);
    }
    b.addEventListener('click', () => onPick(q.id));
    box.appendChild(b);
  }
  if (focused) root.querySelector(`[data-id="${focused}"]`)?.focus();
};
