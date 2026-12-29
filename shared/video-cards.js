// How videos look on the YouTube Focus screen: ready-made looks, or your own mix of corners, border,
// shape and text (Settings → Look → Video cards). Colours come from the YouTube Focus look. The same
// CSS draws the Focus screen's cards and the preview in settings.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.CARD_OPTIONS = {
  corners: { label: 'Corners', choices: [['theme', 'Match the look'], ['square', 'Square'], ['soft', 'Slightly rounded'], ['round', 'Rounded'], ['extra', 'Very rounded']] },
  frame: { label: 'Border', choices: [['none', 'None'], ['thin', 'Thin line'], ['thick', 'Thick, in your colour'], ['card', 'Card'], ['mat', 'Picture frame'],
    ['polaroid', 'Polaroid'], ['pop', 'Comic'], ['glow', 'Glow'], ['film', 'Film strip']] },
  shape: { label: 'Shape', choices: [['wide', 'Wide'], ['square', 'Square']] },
  font: { label: 'Text', choices: [['theme', 'Match the look'], ['clean', 'Clean'], ['rounded', 'Rounded'], ['serif', 'Serif'], ['mono', 'Typewriter'], ['hand', 'Handwritten'], ['heavy', 'Extra bold']] },
  size: { label: 'Title size', choices: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']] },
  info: { label: 'Under the title', choices: [['all', 'Channel, views and date'], ['channel', 'Just the channel'], ['none', 'Nothing']] }
};

ANM.CARD_LOOKS = {
  classic: { name: 'Classic', corners: 'theme', frame: 'none', shape: 'wide', font: 'theme', size: 'm', info: 'all' },
  tidy: { name: 'Tidy', corners: 'soft', frame: 'none', shape: 'wide', font: 'clean', size: 's', info: 'channel' },
  bubble: { name: 'Bubble', corners: 'extra', frame: 'card', shape: 'wide', font: 'rounded', size: 'm', info: 'all' },
  polaroid: { name: 'Polaroid', corners: 'square', frame: 'polaroid', shape: 'square', font: 'hand', size: 'm', info: 'channel' },
  gallery: { name: 'Gallery', corners: 'square', frame: 'mat', shape: 'wide', font: 'serif', size: 'm', info: 'channel' },
  comic: { name: 'Comic', corners: 'soft', frame: 'pop', shape: 'wide', font: 'heavy', size: 'm', info: 'all' },
  neon: { name: 'Neon', corners: 'round', frame: 'glow', shape: 'wide', font: 'clean', size: 'm', info: 'all' },
  film: { name: 'Film', corners: 'square', frame: 'film', shape: 'wide', font: 'mono', size: 's', info: 'all' }
};

// The look in use, with anything missing or unknown filled in from Classic. `id` is the ready-made
// look it matches, or 'custom'.
ANM.cardLook = function (settings) {
  const saved = settings.ytCards || {}, out = {};
  for (const [key, o] of Object.entries(ANM.CARD_OPTIONS)) out[key] = o.choices.some(([v]) => v === saved[key]) ? saved[key] : ANM.CARD_LOOKS.classic[key];
  const match = Object.keys(ANM.CARD_LOOKS).find((id) => Object.keys(out).every((k) => ANM.CARD_LOOKS[id][k] === out[k]));
  return { ...out, id: match || 'custom' };
};

// What to save for a ready-made look.
ANM.cardLookSettings = function (id) {
  const { name, ...look } = ANM.CARD_LOOKS[id] || ANM.CARD_LOOKS.classic;
  return look;
};

// Ready-made combinations of everything: colours, background, comment text and cards.
ANM.VIDEO_PRESETS = {
  match: { name: 'Match my theme', theme: 'same', cards: 'classic' },
  simple: { name: 'Plain and simple', theme: 'clean', cards: 'tidy' },
  movie: { name: 'Movie night', theme: 'cleanDark', cards: 'film' },
  neon: { name: 'Neon lights', theme: 'midnight', cards: 'neon' },
  gallery: { name: 'Art gallery', theme: 'paper', cards: 'gallery' },
  scrapbook: { name: 'Scrapbook', theme: 'paper', bg: '#e6d8c0', cards: 'polaroid' },
  comic: { name: 'Comic book', theme: 'clean', bg: '#ffe680', cards: 'comic' },
  garden: { name: 'Garden bubbles', theme: 'garden', cards: 'bubble' }
};
ANM.videoPresetSettings = function (id) {
  const p = ANM.VIDEO_PRESETS[id] || ANM.VIDEO_PRESETS.match;
  return { ytFocusTheme: p.theme, ytPageBg: p.bg || '', ytCommentInk: '', ytCards: ANM.cardLookSettings(p.cards) };
};
// The combination in use, or 'custom'.
ANM.videoPreset = function (settings) {
  const cards = ANM.cardLook(settings).id;
  return Object.keys(ANM.VIDEO_PRESETS).find((id) => {
    const p = ANM.VIDEO_PRESETS[id];
    return p.cards === cards && p.theme === (settings.ytFocusTheme || 'same') && (p.bg || '') === (settings.ytPageBg || '') && !settings.ytCommentInk;
  }) || 'custom';
};

// How big the videos are. Separate from the looks, so picking a look keeps your size.
ANM.THUMB_SIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']];
ANM.thumbSize = (settings) => (ANM.THUMB_SIZES.some(([v]) => v === settings.ytThumbSize) ? settings.ytThumbSize : 'm');

// Text sizes in YouTube Focus: [id, name, scale]. Comments have their own.
ANM.TEXT_SIZES = [['m', 'Normal', 1], ['l', 'Large', 1.2], ['xl', 'Extra large', 1.4], ['xxl', 'Huge', 1.65]];
ANM.COMMENT_SIZES = [['m', 'Normal', 1.17], ['l', 'Large', 1.35], ['xl', 'Extra large', 1.55], ['xxl', 'Huge', 1.8]];
// How fast rolling comments go: [id, name, times the normal speed].
ANM.COMMENT_SPEEDS = [['xs', 'Very slow', 0.4], ['s', 'Slow', 0.7], ['m', 'Normal', 1], ['f', 'Fast', 1.6], ['xf', 'Very fast', 2.5]];
ANM.sizeOf = (list, id) => list.find((s) => s[0] === id) || list.find((s) => s[0] === 'm');
ANM.textVars = (settings) => `--tx:${ANM.sizeOf(ANM.TEXT_SIZES, settings.ytTextSize)[2]};--ctx:${ANM.sizeOf(ANM.COMMENT_SIZES, settings.ytCommentSize)[2]};`;

// Puts the look on the element around the cards (data-card-corners="round" and so on).
ANM.applyCardLook = function (el, settings) {
  const look = ANM.cardLook(settings);
  for (const key of Object.keys(ANM.CARD_OPTIONS)) el.setAttribute('data-card-' + key, look[key]);
  el.setAttribute('data-thumb', ANM.thumbSize(settings));
};

ANM.CARD_CSS = `
    .card { --card-r: var(--anm-radius); --card-pad: 0px; --card-font: var(--anm-font); --card-weight: 700; --card-size: 15px;
      --card-ink: var(--anm-ink); --card-muted: var(--anm-muted); }
    .thumb { display: block; position: relative; box-sizing: border-box; aspect-ratio: 16 / 9; border-radius: var(--card-r); overflow: hidden;
      background: var(--anm-soft); box-shadow: 0 4px 16px rgba(0,0,0,.08); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .25s ease; }
    .card:hover .thumb img { transform: scale(1.03); }
    .len { position: absolute; right: 8px; bottom: 8px; padding: 2px 7px; border-radius: min(6px, var(--card-r)); background: rgba(0,0,0,.78);
      color: #fff; font: 650 calc(12px * var(--tx, 1))/1.4 system-ui, sans-serif; }
    .len.live { background: #e02d2d; }
    .title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 10px;
      color: var(--card-ink); text-decoration: none; font: var(--card-weight) calc(var(--card-size) * var(--tx, 1))/1.35 var(--card-font); }
    .title:hover { text-decoration: underline; text-decoration-color: var(--anm-accent); text-underline-offset: 3px; }
    .title:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; border-radius: 4px; }
    .by { margin-top: 4px; color: var(--card-muted); font: 400 calc(13px * var(--tx, 1))/1.35 var(--card-font); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    [data-card-corners="square"] .card { --card-r: 0px; }
    [data-card-corners="soft"] .card { --card-r: 6px; }
    [data-card-corners="round"] .card { --card-r: 16px; }
    [data-card-corners="extra"] .card { --card-r: 30px; }
    [data-card-corners="extra"] .len { right: 14px; bottom: 12px; border-radius: 999px; }
    [data-card-shape="square"] .grid:not(.solo) .thumb { aspect-ratio: 1; }

    [data-card-font="clean"] .card { --card-font: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif; --card-weight: 600; }
    [data-card-font="rounded"] .card { --card-font: ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", system-ui, sans-serif; }
    [data-card-font="serif"] .card { --card-font: ui-serif, "New York", "Iowan Old Style", Georgia, serif; --card-weight: 600; }
    [data-card-font="mono"] .card { --card-font: "SF Mono", ui-monospace, Menlo, Consolas, monospace; --card-weight: 600; }
    [data-card-font="mono"] .by { font-size: calc(12px * var(--tx, 1)); }
    [data-card-font="hand"] .card { --card-font: "Bradley Hand", "Segoe Print", "Chalkboard SE", "Comic Sans MS", cursive; }
    [data-card-font="hand"] .by { font-size: calc(14px * var(--tx, 1)); font-weight: 600; }
    [data-card-font="heavy"] .card { --card-font: "Avenir Next", "Arial Black", system-ui, sans-serif; --card-weight: 900; }
    [data-card-size="s"] .card { --card-size: 13.5px; }
    [data-card-size="l"] .card { --card-size: 18px; }
    .grid.solo .card { --card-size: 19px; }
    [data-card-size="s"] .grid.solo .card { --card-size: 17px; }
    [data-card-size="l"] .grid.solo .card { --card-size: 23px; }
    [data-card-info="channel"] .by .meta, [data-card-info="none"] .by { display: none; }

    [data-card-frame="thin"] .thumb { border: 1.5px solid var(--anm-muted); box-shadow: none; }
    [data-card-frame="thick"] .thumb { border: 5px solid var(--anm-accent); box-shadow: none; }
    [data-card-frame="card"] .card { --card-pad: 10px; box-sizing: border-box; padding: 10px 10px 14px; background: var(--anm-surface); border: 1.5px solid var(--anm-border);
      border-radius: calc(var(--card-r) + 6px); box-shadow: 0 6px 20px rgba(0,0,0,.07); }
    [data-card-frame="card"] :is(.title, .by) { margin-left: 6px; margin-right: 6px; }
    [data-card-frame="card"] .thumb { box-shadow: none; }
    [data-card-frame="mat"] .card { --card-pad: 10px; }
    [data-card-frame="mat"] .thumb { padding: 12px; background: #fffdf8; border: 3px solid #3a322a; box-shadow: 0 8px 20px rgba(0,0,0,.18); }
    [data-card-frame="mat"] .len { right: 18px; bottom: 18px; }
    [data-card-frame="mat"] :is(.title, .by) { text-align: center; }
    [data-card-frame="polaroid"] .card { --card-pad: 12px; --card-ink: #2f2a26; --card-muted: #756c63; box-sizing: border-box; padding: 12px 12px 18px; background: #fffefb;
      border-radius: min(var(--card-r), 14px); box-shadow: 0 8px 22px rgba(0,0,0,.2); rotate: -1.2deg; }
    [data-card-frame="polaroid"] .card:nth-child(even) { rotate: 1deg; }
    [data-card-frame="polaroid"] .thumb { border-radius: min(var(--card-r), 8px); box-shadow: none; }
    [data-card-frame="polaroid"] :is(.title, .by) { text-align: center; }
    [data-card-frame="pop"] .thumb { border: 3px solid var(--anm-ink); box-shadow: 6px 6px 0 var(--anm-accent); }
    [data-card-frame="pop"] .title { margin-top: 16px; }
    [data-card-frame="glow"] .thumb { box-shadow: 0 0 0 2px var(--anm-accent), 0 0 24px color-mix(in srgb, var(--anm-accent) 65%, transparent); }
    [data-card-frame="glow"] .title { margin-top: 14px; }
    [data-card-frame="film"] .card { --card-pad: 14px; }
    [data-card-frame="film"] .thumb { padding: 18px 0; background: #151515; }
    [data-card-frame="film"] .thumb::before, [data-card-frame="film"] .thumb::after { content: ""; position: absolute; z-index: 1; left: 0; right: 0; height: 8px;
      background: repeating-linear-gradient(90deg, transparent 0 7px, #f3efe6 7px 18px, transparent 18px 25px); }
    [data-card-frame="film"] .thumb::before { top: 5px; }
    [data-card-frame="film"] .thumb::after { bottom: 5px; }
    [data-card-frame="film"] .len { bottom: 24px; }
    @media (prefers-reduced-motion: reduce) { .thumb img { transition: none; } .card:hover .thumb img { transform: none; } }`;
