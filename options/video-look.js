// Settings → Look → YouTube Focus: ready-made combinations, and "Customize it yourself", a sample page
// with a dot on each part. Click a dot to see just that part's choices; the sample changes as you pick.
const VideoLook = {
  area: 'picture',
  view: 'browse',
  VIEWS: [['browse', 'Choosing a video'], ['watch', 'Watching a video']],
  AREAS: {
    picture: { view: 'browse', name: 'Picture', cards: ['frame', 'corners', 'shape'] },
    title: { view: 'browse', name: 'Title', cards: ['font', 'size'] },
    details: { view: 'browse', name: 'Under the title', cards: ['info'] },
    page: { view: 'browse', name: 'Colours' },
    bar: { view: 'watch', name: 'Title and buttons' },
    comments: { view: 'watch', name: 'Comments' },
    backdrop: { view: 'watch', name: 'Background' }
  },
  SAMPLES: [
    ['Slow morning: pancakes from scratch', 'Little Kitchen', '182K views', '12:40', '#f2c18f', '#fff3df', '#d98056'],
    ['Night train through the mountains', 'Window Seat', '1.1M views', '1:05:48', '#3f4b7c', '#f6e9b8', '#232c52'],
    ['Learn this dance in ten minutes', 'Studio Nine', '64K views', '10:02', '#a9d3bb', '#fffbe9', '#5f9d7d']
  ],

  art([, , , , a, b, c]) {
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"><rect width="320" height="180" fill="${a}"/><circle cx="196" cy="70" r="34" fill="${b}"/><path d="M0 180V130Q80 80 160 128T320 112V180Z" fill="${c}"/></svg>`);
  },

  card(s, part = '') {
    return `<div class="card"><div class="thumb"${part && ' data-part="picture"'}><img alt="" src="${this.art(s)}"><span class="len">${s[3]}</span></div>
      <div class="title"${part && ' data-part="title"'}>${s[0]}</div><div class="by"${part && ' data-part="details"'}><span class="ch">${s[1]}</span><span class="meta"> · ${s[2]}</span></div></div>`;
  },

  // A copy of the settings with something else picked, for drawing how it would look.
  tryOn(patch) { return { ...settings, ...patch }; },
  cards(patch) { const { id, ...now } = ANM.cardLook(settings); return { ytCards: { ...now, ...patch } }; },

  render() {
    this.presets();
    this.stage();
    this.panel();
  },

  /* ---------- ready-made ---------- */

  presets() {
    const host = $('videoPresets'), now = ANM.videoPreset(settings);
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const list = [...Object.entries(ANM.VIDEO_PRESETS).map(([id, p]) => [id, p.name, this.tryOn(ANM.videoPresetSettings(id))]), ...(now === 'custom' ? [['custom', 'Your own', settings]] : [])];
    this.tiles(root, list.map(([id, name, look]) => ({ key: id, name, look, on: id === now, pick: () => { if (id !== 'custom') save(ANM.videoPresetSettings(id)); } })), 'big');
  },

  // Choices as little pictures of a real video card, drawn with the same CSS as the Focus screen.
  tiles(root, list, size = '') {
    const focused = root.activeElement && root.activeElement.dataset.key;
    root.innerHTML = `<style>${ANM.CARD_CSS}
      * { box-sizing: border-box; }
      .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 10px; }
      .tiles.big { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
      .tile { all: unset; box-sizing: border-box; min-width: 0; cursor: pointer; border-radius: 14px; border: 1.5px solid var(--border); overflow: hidden; display: flex; flex-direction: column; background: var(--surface); }
      .tile:hover { border-color: var(--accent); }
      .tile[aria-checked="true"] { border-color: var(--accent); box-shadow: 0 0 0 3px var(--soft); }
      .tile:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
      .pic { height: 92px; overflow: hidden; background: var(--anm-bg); display: grid; justify-items: center; align-items: start; padding-top: 12px; }
      .big .pic { height: 116px; }
      .grid { width: 190px; zoom: .5; }
      .big .grid { zoom: .6; }
      .card { position: relative; min-width: 0; }
      .words .thumb { display: none; } .words .grid { width: 150px; zoom: .72; } .words .title { margin-top: 0; } .words .pic { height: 74px; }
      .words .card { rotate: none; }
      .name { padding: 7px 10px 8px; font: 650 13px/1.3 var(--font); color: var(--ink); }
    </style><div class="tiles ${size}"></div>`;
    const box = root.querySelector('.tiles');
    for (const t of list) {
      const b = el('button', { type: 'button', class: 'tile', role: 'radio', 'aria-checked': String(!!t.on), 'data-key': t.key },
        `<span class="pic" aria-hidden="true"><span class="grid">${this.card(this.SAMPLES[0])}</span></span><span class="name">${ANM.escapeHTML(t.name)}</span>`);
      const pic = b.querySelector('.pic');
      pic.setAttribute('style', ANM.themeVars(ANM.focusTheme(t.look)));
      ANM.applyCardLook(pic, t.look);
      b.addEventListener('click', t.pick);
      box.appendChild(b);
    }
    if (focused) root.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  },

  /* ---------- the sample page and its dots ---------- */

  stage() {
    const tabs = $('videoViews');
    tabs.innerHTML = '';
    for (const [id, name] of this.VIEWS) {
      const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(id === this.view), 'data-key': 'videoview:' + id }, name);
      b.addEventListener('click', () => {
        this.view = id;
        this.area = id === 'browse' ? 'picture' : 'bar';
        this.stage(); this.panel();
        document.querySelector(`[data-key="videoview:${id}"]`).focus();
      });
      tabs.appendChild(b);
    }
    const host = $('videoStage'), root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const focused = root.activeElement && root.activeElement.dataset.area;
    const theme = ANM.focusTheme(settings), c = { ...theme.colors };
    if (ANM.isHex(settings.ytCommentInk)) { c.ink = settings.ytCommentInk; c.muted = ANM.mixHex(c.ink, c.bg, 0.3); }
    const talk = settings.ytFocusComments, s = this.SAMPLES;
    const how = settings.ytCommentStyle || 'list', said = [['noodle', '2 days ago', 'I made these twice this week.', '1.2K'], ['sunday.sam', '5 months ago', 'The flip at the end!', '860'], ['june', '1 year ago', 'Saving this one for later.', '214']];
    const lines = said.map(([who, when, t, n]) => `<p><i style="color:${c.muted}">${ANM.YTComments.THUMB}${n}</i>${settings.ytCommentMinimal ? `<span style="--tk-muted:${c.muted}">${ANM.YTComments.BUST}</span>` : `<small style="color:${c.muted}"><b>${who}</b> ${when}</small>`}${t}</p>`).join('');
    const page = this.view === 'browse'
      ? `<div class="grid three">${s.map((x, i) => this.card(x, i === 0 ? 'yes' : '')).join('')}</div>`
      : `<div class="watch${how === 'ticker' ? ' under' : ''}"><div class="top${+settings.ytBarStay === 0 ? ' faint' : ''}" data-part="bar" style="color:${c.ink}"><span><b>${s[0][0]}</b><small>${s[0][1]}</small></span><i>☆</i></div>
          <div class="video"><img alt="" src="${this.art(s[0])}"><span class="play"></span></div>
          <div class="talk ${how}" data-part="comments" style="color:${c.ink}">${talk ? `<div class="reel">${lines}${how === 'list' ? '' : lines}</div>` : ''}</div></div>`;
    root.innerHTML = `<style>${ANM.CARD_CSS}
      * { box-sizing: border-box; }
      .page { position: relative; background: var(--anm-bg); padding: 30px 40px 54px; font-family: var(--anm-font); color: var(--anm-ink); }
      .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
      [data-thumb="s"] .three { width: 72%; margin: 0 auto; }
      [data-thumb="l"] .three { grid-template-columns: 1fr 1fr; } [data-thumb="xl"] .three { grid-template-columns: minmax(0, 460px); justify-content: center; }
      [data-thumb="l"] .card:nth-child(n+3), [data-thumb="xl"] .card:nth-child(n+2) { display: none; }
      .card { position: relative; min-width: 0; }
      .watch { display: grid; grid-template-columns: 110px minmax(0, 1fr) 110px; gap: 12px 14px; margin: 0 -26px; }
      .top { grid-column: 2; display: flex; align-items: center; justify-content: space-between; min-height: 38px; font-size: calc(13px * var(--tx, 1)); line-height: 1.35; }
      .top b, .top small { display: block; } .top small { font-size: calc(12px * var(--tx, 1)); } .top i { font-style: normal; font-size: 18px; }
      .top.faint { opacity: .45; }
      .video { grid-column: 2; position: relative; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; }
      .video img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .play { position: absolute; left: 50%; top: 50%; translate: -35% -50%; border: solid transparent; border-width: 15px 0 15px 25px; border-left-color: #fff; }
      .talk { grid-column: 3; grid-row: 2; font-size: calc(10px * var(--ctx, 1)); line-height: 1.4; min-height: 60px; height: 0; min-height: 100%; overflow: hidden; }
      .talk p { margin: 0 0 14px; } .talk small { display: block; font-size: calc(9px * var(--ctx, 1)); }
      .talk p i { float: right; display: flex; align-items: center; gap: 2px; margin-left: 6px; font: 400 calc(9px * var(--ctx, 1))/1.4 var(--anm-font); } .talk svg { width: 11px; height: 11px; }
      .talk .tk-bust { width: .95em; height: .95em; margin-right: .4em; vertical-align: -.1em; fill: var(--tk-muted); }
      .talk.ticker { grid-column: 2; grid-row: 3; height: 30px; min-height: 30px; }
      .ticker .reel { display: flex; width: max-content; } .ticker p { display: flex; gap: 7px; margin: 0 34px 0 0; white-space: nowrap; } .ticker p i { order: 3; margin: 0; }
      .roll .reel { animation: up calc(14s / var(--speed, 1)) linear infinite; } .ticker .reel { animation: along calc(18s / var(--speed, 1)) linear infinite; }
      .talk:hover .reel { animation-play-state: paused; }
      @keyframes up { to { transform: translateY(-50%); } } @keyframes along { to { transform: translateX(-50%); } }
      @media (prefers-reduced-motion: reduce) { .reel { animation: none !important; } }
      .dot { all: unset; position: absolute; z-index: 3; width: 24px; height: 24px; margin: -12px 0 0 -12px; border-radius: 50%; cursor: pointer; display: grid; place-items: center;
        background: var(--accent); border: 3px solid #fff; box-sizing: border-box; box-shadow: 0 2px 8px rgba(0,0,0,.35); transition: scale .15s ease; }
      .dot::after { content: attr(data-name); position: absolute; left: 50%; top: 27px; translate: -50% 0; white-space: nowrap; padding: 2px 8px; border-radius: 999px; background: #1c1c1c; color: #fff;
        font: 650 11.5px/1.5 system-ui, sans-serif; opacity: 0; pointer-events: none; transition: opacity .15s ease; }
      .dot:is(:hover, :focus-visible, [aria-pressed="true"]) { scale: 1.12; z-index: 4; }
      .dot:is(:hover, :focus-visible, [aria-pressed="true"])::after { opacity: 1; }
      .dot[aria-pressed="true"] { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 45%, transparent), 0 2px 8px rgba(0,0,0,.35); }
      .dot:focus-visible { outline: 3px solid #1c1c1c; outline-offset: 3px; }
      .ring { position: absolute; z-index: 2; border: 2px dashed var(--accent); border-radius: 10px; pointer-events: none; }
      @media (max-width: 620px) { :is([data-thumb="s"], [data-thumb="m"]) .three { grid-template-columns: 1fr 1fr; } .card:nth-child(3) { display: none; } .watch { grid-template-columns: 0 minmax(0, 1fr) 96px; } }
      @media (prefers-reduced-motion: reduce) { .dot, .dot::after { transition: none; } }
    </style><div class="page">${page}<div class="ring" hidden></div></div>`;
    const box = root.querySelector('.page');
    box.setAttribute('style', ANM.themeVars(theme) + ANM.textVars(settings) + `--speed:${ANM.sizeOf(ANM.COMMENT_SPEEDS, settings.ytCommentSpeed)[2]};`);
    ANM.applyCardLook(box, settings);
    for (const [id, a] of Object.entries(this.AREAS)) {
      if (a.view !== this.view) continue;
      const d = el('button', { type: 'button', class: 'dot', 'data-area': id, 'data-name': a.name, 'aria-label': 'Change: ' + a.name, 'aria-pressed': String(id === this.area) });
      d.addEventListener('click', () => { this.area = id; this.stage(); this.panel(); });
      box.appendChild(d);
    }
    this.place();
    if (focused) root.querySelector(`[data-area="${focused}"]`)?.focus();
    if (!this.watcher) { this.watcher = new ResizeObserver(() => this.place()); this.watcher.observe(host); }
  },

  // Puts each dot on its part of the sample, and the dashed outline around the part being changed.
  place() {
    const root = $('videoStage').shadowRoot, box = root.querySelector('.page'), o = box.getBoundingClientRect();
    if (!o.width) return;
    const ring = root.querySelector('.ring');
    ring.hidden = true;
    for (const d of root.querySelectorAll('.dot')) {
      const id = d.dataset.area, part = root.querySelector(`[data-part="${id}"]`);
      if (!part) { d.style.left = o.width - 60 + 'px'; d.style.top = o.height - 48 + 'px'; continue; } // the page itself
      const hid = !part.getClientRects().length, r = (hid ? part.previousElementSibling : part).getBoundingClientRect();
      const x = r.left - o.left, y = (hid ? r.bottom + 12 : r.top) - o.top, h = hid ? 0 : r.height;
      const at = id === 'title' ? [x - 20, y + 12] : id === 'details' ? [x + r.width + 4, y + h / 2] : id === 'comments' ? [x + r.width - 12, y - 14] : id === 'bar' ? [x + r.width - 50, y + h / 2] : [x + r.width / 2, y + h / 2];
      d.style.left = Math.max(16, at[0]) + 'px';
      d.style.top = at[1] + 'px';
      if (id === this.area && !hid) { ring.hidden = false; ring.style.cssText = `left:${x - 6}px;top:${y - 6}px;width:${r.width + 12}px;height:${h + 12}px`; }
    }
  },

  /* ---------- the choices for the dot you clicked ---------- */

  panel() {
    const box = $('videoPanel'), a = this.AREAS[this.area];
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    if (box.dataset.area !== this.area) { box.innerHTML = ''; box.dataset.area = this.area; }
    const chips = (label, list, to = box) => {
      const row = el('div', { class: 'focus-looks', role: 'radiogroup', 'aria-label': label });
      for (const c of list) {
        const b = el('button', { type: 'button', role: 'radio', class: 'look' + (c.pic ? '' : ' plain'), 'aria-checked': String(!!c.on), 'data-key': 'video:' + c.key }, `${c.pic || ''}<span>${ANM.escapeHTML(c.name)}</span>`);
        b.addEventListener('click', () => save(c.patch));
        row.appendChild(b);
      }
      to.append(el('b', { class: 'fg-title' }, label), row);
    };
    const textSize = (to) => chips('Text size, everywhere in Focus', ANM.TEXT_SIZES.map(([v, name]) => ({ key: 'text' + v, name, on: ANM.sizeOf(ANM.TEXT_SIZES, settings.ytTextSize)[0] === v, patch: { ytTextSize: v } })), to);
    if (a.cards) {
      const look = ANM.cardLook(settings);
      if (!box.children.length && this.area !== 'details') box.append(el('div', { id: 'videoSize' }));
      if (!box.querySelector('[id^="videoTiles-"]')) for (const key of a.cards) box.append(el('b', { class: 'fg-title' }, ANM.CARD_OPTIONS[key].label), el('div', { id: 'videoTiles-' + key, role: 'radiogroup', 'aria-label': ANM.CARD_OPTIONS[key].label }));
      if (this.area !== 'details') {
        $('videoSize').innerHTML = '';
        if (this.area === 'title') textSize($('videoSize'));
        else chips('Size', ANM.THUMB_SIZES.map(([v, name]) => ({ key: 'thumb' + v, name, on: ANM.thumbSize(settings) === v, patch: { ytThumbSize: v } })), $('videoSize'));
        if (focused) box.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
      }
      for (const key of a.cards) {
        const host = $('videoTiles-' + key), root = host.shadowRoot || host.attachShadow({ mode: 'open' });
        this.tiles(root, ANM.CARD_OPTIONS[key].choices.map(([v, name]) => ({ key: v, name, on: look[key] === v, look: this.tryOn(this.cards({ [key]: v })), pick: () => save(this.cards({ [key]: v })) })), ['font', 'size', 'info'].includes(key) ? 'words' : '');
      }
      return;
    }
    box.innerHTML = '';
    const page = ANM.focusTheme(settings).colors;
    const colour = (label, key, value, reset) => {
      const row = el('div', { class: 'snooze-row' }), l = el('label', {}, label + ' '), i = el('input', { type: 'color', 'data-key': 'video:' + key });
      i.value = value;
      i.addEventListener('change', () => save({ [key]: i.value }));
      l.appendChild(i);
      row.appendChild(l);
      if (settings[key]) {
        const b = el('button', { type: 'button', class: 'link-btn' }, reset);
        b.addEventListener('click', () => save({ [key]: '' }));
        row.appendChild(b);
      }
      box.appendChild(row);
      return row;
    };
    const ink = () => {
      const own = ANM.isHex(settings.ytCommentInk), row = colour('Text colour (title, buttons and comments)', 'ytCommentInk', own ? settings.ytCommentInk : page.ink, 'Pick it for me');
      if (own && ANM.contrast(settings.ytCommentInk, page.bg) < 3) row.appendChild(el('span', { class: 'snooze-note', role: 'status' }, 'That text will be hard to read on this background.'));
    };
    if (this.area === 'page' || this.area === 'backdrop') {
      chips('Colours', ANM.FOCUS_THEME_ORDER.map((id) => {
        const t = ANM.lookTheme(id, settings);
        return { key: id, name: id === 'same' ? 'Same as my theme' : t.name, pic: lookSwatch(t), on: (settings.ytFocusTheme || 'same') === id, patch: { ytFocusTheme: id, ytPageBg: '' } };
      }));
      colour('Or your own background', 'ytPageBg', page.bg, 'Undo');
    } else if (this.area === 'bar') {
      chips('Show the title and buttons', ANM.BAR_STAY.map(([v, name]) => ({ key: 'stay' + v, name, on: +settings.ytBarStay === v, patch: { ytBarStay: v } })));
      textSize();
      ink();
    } else {
      chips('Comments', [[true, 'Show comments'], [false, 'No comments']].map(([v, name]) => ({ key: 'talk' + v, name, on: !!settings.ytFocusComments === v, patch: { ytFocusComments: v } })));
      if (settings.ytFocusComments) {
        chips('Text size', ANM.COMMENT_SIZES.map(([v, name]) => ({ key: 'talksize' + v, name, on: ANM.sizeOf(ANM.COMMENT_SIZES, settings.ytCommentSize)[0] === v, patch: { ytCommentSize: v } })));
        chips('What each one shows', [[false, 'Name, date and comment'], [true, 'Minimal: just the comment']].map(([v, name]) => ({ key: 'minimal' + v, name, on: !!settings.ytCommentMinimal === v, patch: { ytCommentMinimal: v } })));
        chips('How they show', ANM.COMMENT_STYLES.map(([v, name]) => ({ key: 'how' + v, name, on: (settings.ytCommentStyle || 'list') === v, patch: { ytCommentStyle: v } })));
        if (['roll', 'ticker'].includes(settings.ytCommentStyle)) chips('Speed', ANM.COMMENT_SPEEDS.map(([v, name]) => ({ key: 'speed' + v, name, on: ANM.sizeOf(ANM.COMMENT_SPEEDS, settings.ytCommentSpeed)[0] === v, patch: { ytCommentSpeed: v } })));
        ink();
      }
    }
    if (focused) box.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  }
};
