// How pinned apps' icons are drawn, in the dock, popup and settings. Two separate choices:
//   design (settings.appsStyle)
//     original  the site's own logo, trimmed to what's visible and drawn at one size: sites leave
//               different empty margins around theirs, and some add a white outline
//     flat      the same circle for every app, in one solid colour, with a simple symbol on it
//     minimal   a thin line symbol, all of one weight
//   colour (settings.appsLogo): each app's own, or every icon in one (black, pink, your look's, any)
// Flat and minimal use the symbols below for well-known sites. For any other, the site's own logo is
// flattened: one colour for the shape, one for the details in it, no gradients.
// Even in "original", a white logo on a light bar turns black and a black one on a dark bar turns
// white: some sites (ChatGPT) hand out a white icon when your computer is in dark mode.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.ICON_STYLES = [
  { id: 'original', name: 'Original' },
  { id: 'flat', name: 'Flat' },
  { id: 'minimal', name: 'Minimal' }
];

// Minimal (icons or look) leaves out the dot that marks an app as open; the one you're on keeps its mark.
ANM.hideOpenDots = (settings) => settings.appsStyle === 'minimal' || ANM.lookTheme(settings.appsTheme, settings) === ANM.THEMES.minimal;

// (`short` is for the toolbar menu.)
ANM.LOGO_STYLES = [
  { id: 'original', name: 'Own colours', short: 'Own' },
  { id: 'mono', name: 'Black & white', short: 'Mono' },
  { id: 'pink', name: 'Pink' },
  { id: 'theme', name: 'Match the look', short: 'Theme' },
  { id: 'custom', name: 'Pick a colour', short: 'Custom' }
];

// How wide each circle in the dock is, in pixels.
ANM.APP_SIZES = [
  { id: 'small', name: 'Small', px: 26 },
  { id: 'medium', name: 'Medium', px: 32 },
  { id: 'large', name: 'Large', px: 40 }
];
ANM.appSize = (settings) => (ANM.APP_SIZES.find((s) => s.id === settings.appsSize) || ANM.APP_SIZES[1]).px;

// Simple symbols on a 24 × 24 grid, drawn as lines. INK is the line colour, PAPER what's behind it.
// `flat` is the one for the flat circle, where a solid shape reads better than an outline.
ANM.APP_GLYPHS = (() => {
  const solid = 'fill="INK" stroke="none"', cut = 'stroke="PAPER"';
  const envelope = '<rect x="2.8" y="5" width="18.4" height="14" rx="3"/><path d="M3.6 7.2 12 13.2l8.4-6"/>';
  const bubble = 'M12 3C6.9 3 3 6.7 3 11.4c0 2.6 1.2 4.8 3.1 6.3v3.1l2.9-1.6c.95.27 1.95.4 3 .4 5.1 0 9-3.6 9-8.2S17.1 3 12 3Z';
  const page = '<path d="M7 2.8h7.2L19 7.6v11.6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4.8a2 2 0 0 1 2-2Z"/>';
  return [
    { sites: ['youtube.com'], colour: '#f03',
      line: `<rect x="2.2" y="5" width="19.6" height="14" rx="4.4"/><path d="M10.2 9.2v5.6l4.8-2.8Z" fill="INK"/>`,
      flat: `<path d="M7.8 5.2v13.6L19 12Z" fill="INK" stroke-width="2"/>` },
    { sites: ['messenger.com', 'facebook.com/messages'], colour: '#0a7cff',
      line: `<path d="${bubble}"/><path d="m7.6 13.4 3-3.1 2.6 2.1 3.2-2.9"/>`,
      flat: `<path d="${bubble}" fill="INK"/><path d="m7.4 13.6 3.2-3.4 2.7 2.2 3.4-3.1" ${cut} stroke-width="2"/>` },
    { sites: ['whatsapp.com'], colour: '#1fc05b',
      line: `<path d="M3.2 20.8l1.3-4.6A8.9 8.9 0 1 1 8 19.6Z"/><path d="M8.7 7.7c-.9.8-1.1 2.1-.4 3.6a9.6 9.6 0 0 0 4.4 4.4c1.5.7 2.8.5 3.6-.4.5-.6.4-1.2-.1-1.5l-1.7-1c-.4-.2-.8-.1-1.1.2l-.5.6a6.6 6.6 0 0 1-2.5-2.5l.6-.5c.3-.3.4-.7.2-1.1l-1-1.7c-.3-.5-.9-.6-1.5-.1Z" ${solid}/>` },
    { sites: ['messages.google.com'], colour: '#1a73e8',
      line: '<path d="M6.4 4h11.2A3.4 3.4 0 0 1 21 7.4v6.2a3.4 3.4 0 0 1-3.4 3.4H9.2L4.6 20.6c-.6.5-1.6.1-1.6-.8V7.4A3.4 3.4 0 0 1 6.4 4Z"/><path d="M7.6 8.8h8.8M7.6 12.4h5.6"/>',
      flat: `<path d="M6.4 4h11.2A3.4 3.4 0 0 1 21 7.4v6.2a3.4 3.4 0 0 1-3.4 3.4H9.2L4.6 20.6c-.6.5-1.6.1-1.6-.8V7.4A3.4 3.4 0 0 1 6.4 4Z" fill="INK"/><path d="M7.6 8.8h8.8M7.6 12.4h5.6" ${cut}/>` },
    { sites: ['instagram.com'], colour: '#e1306c',
      line: `<rect x="3" y="3" width="18" height="18" rx="5.4"/><circle cx="12" cy="12" r="4.2"/><circle cx="17" cy="7" r="1.15" ${solid}/>` },
    { sites: ['mail.google.com'], colour: '#ea4335', line: envelope },
    { sites: ['outlook.live.com', 'outlook.office.com', 'outlook.office365.com'], colour: '#0f6cbd', line: envelope },
    { sites: ['calendar.google.com'], colour: '#4285f4',
      line: `<rect x="3" y="4.6" width="18" height="16.4" rx="3.6"/><path d="M3.2 9.8h17.6M8 2.8v3.4M16 2.8v3.4"/><rect x="13.2" y="13.2" width="4" height="4" rx="1" ${solid}/>` },
    { sites: ['drive.google.com'], colour: '#1fa463', line: '<path d="M8.6 3.6h6.8L22 15l-3.4 5.6H5.4L2 15Z"/><path d="M8.6 3.6 15.2 15M15.4 3.6 5.4 20.6M8.6 15H22"/>' },
    { sites: ['docs.google.com'], colour: '#4285f4', line: page + '<path d="M8.6 11h6.8M8.6 14h6.8M8.6 17h4"/>' },
    { sites: ['google.com/maps', 'maps.google.com'], colour: '#34a853', line: '<path d="M12 21.4c-3.6-4.2-6.8-7.6-6.8-11.6a6.8 6.8 0 0 1 13.6 0c0 4-3.2 7.4-6.8 11.6Z"/><circle cx="12" cy="9.8" r="2.4"/>' },
    { sites: ['gemini.google.com'], colour: '#4b7bec', line: '<path d="M12 2.6c.9 5.3 4.1 8.5 9.4 9.4-5.3.9-8.5 4.1-9.4 9.4-.9-5.3-4.1-8.5-9.4-9.4 5.3-.9 8.5-4.1 9.4-9.4Z"/>' },
    { sites: ['spotify.com'], colour: '#1db954',
      line: '<circle cx="12" cy="12" r="9.3"/><path d="M7 9.4c3.5-1 7.2-.7 10.2 1M7.5 12.6c2.9-.8 5.9-.5 8.4.9M8 15.6c2.3-.6 4.6-.4 6.5.7"/>',
      flat: '<path d="M4.6 8.2c5-1.5 10.6-1 15 1.4M5.5 12.6c4.3-1.2 8.9-.8 12.7 1.3M6.5 16.9c3.5-.9 7-.6 10 1" stroke-width="2.4"/>' },
    { sites: ['netflix.com'], colour: '#e50914', line: '<path d="M7 20.6V3.4l10 17.2V3.4"/>' },
    { sites: ['x.com', 'twitter.com'], colour: '#111111', line: '<path d="M4 4h4.2L20 20h-4.2ZM19.2 4 13.3 10.7M4.8 20l6-6.9"/>' },
    { sites: ['facebook.com'], colour: '#0866ff',
      line: '<circle cx="12" cy="12" r="9.3"/><path d="M12.2 21v-9.7c0-2 1-3 3-3h.8M9.4 13.4h5.8"/>',
      flat: '<path d="M10.9 21.6V7.8c0-2.9 1.5-4.4 4.3-4.4h1.3M7 12.2h9" stroke-width="3"/>' },
    { sites: ['linkedin.com'], colour: '#0a66c2',
      line: `<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.7 11v5.6M11.4 16.6V11M11.4 13.6c0-3.4 5-3.5 5 0v3"/><circle cx="7.7" cy="7.7" r="1.1" ${solid}/>`,
      flat: `<path d="M5.4 9.8v9.4M11 19.2V9.8M11 14c0-5.4 8-5.6 8 0v5.2" stroke-width="2.8"/><circle cx="5.4" cy="5.2" r="1.8" ${solid}/>` },
    { sites: ['tiktok.com'], colour: '#111111', line: '<path d="M13.2 3v12.5a3.9 3.9 0 1 1-3.9-3.9M13.2 3c.3 3 2.2 4.9 5.2 5.2"/>' },
    { sites: ['telegram.org'], colour: '#2aabee', line: '<path d="M21 4 2.8 11.2l5.7 2.2L18 7l-7 7.6 6.6 5Z"/><path d="M8.5 13.4l.9 5.8 2.6-3.7"/>' },
    { sites: ['slack.com'], colour: '#4a154b', line: '<path d="M9.2 3.4 7.6 20.6M16.4 3.4l-1.6 17.2M4 8.8h16.6M3.4 15.2H20"/>' }
  ].map((g) => ({ ...g, sites: g.sites.map((s) => ANM.parseSitePattern(s)) }));
})();

ANM.appGlyph = (url) => ANM.APP_GLYPHS.find((g) => g.sites.some((s) => ANM.sitePatternMatches(s, url))) || null;

ANM.AppLogos = {
  cache: new Map(),

  // The one colour logos are drawn in, or null for their own.
  tint(settings, theme) {
    switch (settings.appsLogo) {
      case 'mono': return ANM.isDarkTheme(theme) ? '#ffffff' : '#111111';
      case 'pink': return '#ec5a9c';
      case 'theme': return theme.colors.accent;
      case 'custom': return /^#[0-9a-f]{6}$/i.test(settings.appsLogoColor) ? settings.appsLogoColor : '#111111';
      default: return null;
    }
  },

  // Everything that changes how icons are drawn, to tell when they need drawing again.
  look(settings, theme) {
    return [settings.appsStyle || 'original', this.tint(settings, theme), ANM.isDarkTheme(theme)].join('|');
  },

  // Shows an app's icon in `img`: `src` is the site's own, `url` the app's address, `theme` the look
  // of whatever it sits on. True if it was ready.
  paint(img, src, url, settings, theme) {
    const style = settings.appsStyle || 'original', tint = this.tint(settings, theme), dark = ANM.isDarkTheme(theme);
    const glyph = style !== 'original' && ANM.appGlyph(url);
    if (glyph) { img.src = this.symbol(glyph, style, tint, dark); return true; }
    if (!src) return false;
    const key = [style, tint, dark, src].join('|');
    if (this.cache.has(key)) { img.src = this.cache.get(key); return true; }
    const pic = new Image();
    pic.onload = () => {
      let out = src;
      // (An icon from Chrome's cache can't be read by a page's dock; it's shown as it is.)
      try { out = this.draw(pic, style, tint, dark) || src; } catch (e) {}
      if (out === src) this.asIs(img);
      this.cache.set(key, out);
      img.src = out;
    };
    pic.onerror = () => { this.asIs(img); img.src = src; };
    pic.src = src;
    return false;
  },

  // Ours have their margin drawn in; one shown untouched gets a similar one here.
  asIs(img) {
    img.style.boxSizing = 'border-box';
    img.style.padding = '14%';
  },

  /* ---------- colours ---------- */

  rgb(hex) {
    const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  },
  lum([r, g, b]) { return (0.299 * r + 0.587 * g + 0.114 * b) / 255; },
  // What goes on top of a colour: white, or near-black on a pale one.
  on(c) { return this.lum(c) > 0.74 ? [28, 28, 30] : [255, 255, 255]; },
  // A colour that can be seen on the bar: near-black turns white on a dark one, near-white black on a light one.
  seen(c, dark) {
    if (dark && this.lum(c) < 0.2) return [255, 255, 255];
    if (!dark && this.lum(c) > 0.85) return [17, 17, 17];
    return c;
  },

  // Thin lines need a lighter colour than a filled circle does to stand out on a dark bar.
  line(c, dark, filled) {
    const v = this.seen(c, dark);
    return dark && !filled && this.lum(v) < 0.5 ? v.map((x) => Math.round(x + (255 - x) * 0.28)) : v;
  },

  /* ---------- the symbols above ---------- */

  DISC: 0.44, // the flat circle's radius, as a part of the whole picture

  symbol(glyph, style, tint, dark) {
    const flat = style === 'flat';
    const main = this.line(this.rgb(tint || glyph.colour), dark, flat), css = (c) => `rgb(${c.join(',')})`;
    const ink = css(flat ? this.on(main) : main), paper = flat ? css(main) : 'none';
    // The 24 × 24 symbol inside a bigger square: smaller on the flat circle than on its own.
    const box = flat ? 43 : 33.5, off = (box - 24) / 2;
    const body = (flat && glyph.flat || glyph.line).replace(/INK/g, ink).replace(/PAPER/g, paper);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="${-off} ${-off} ${box} ${box}">`
      + (flat ? `<circle cx="12" cy="12" r="${box * this.DISC}" fill="${paper}"/>` : '')
      + `<g fill="none" stroke="${ink}" stroke-width="${flat ? 1.9 : 1.7}" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  },

  /* ---------- a site's own logo ---------- */

  SIZE: 128,

  // Where a w × h logo goes on the SIZE square. Going by area, a circle and a wide logo (YouTube's)
  // look equally big. A filled square looks bigger than a circle as wide, so it's drawn a little smaller.
  // Beside thin symbols (minimal), it's drawn smaller too.
  fit(w, h, tile, minimal) {
    const target = this.SIZE * (minimal ? 0.62 : tile ? 0.66 : 0.72), max = this.SIZE * (minimal ? 0.68 : 0.84);
    return this.centre(w, h, Math.min(target / Math.sqrt(w * h), max / Math.max(w, h)));
  },
  centre(w, h, k) {
    return { w: w * k, h: h * k, x: (this.SIZE - w * k) / 2, y: (this.SIZE - h * k) / 2 };
  },

  WORK: 256,

  // The picture on a canvas big enough to work on, without the white around it, and what's on it:
  // { canvas, x, y, w, h (the visible part), tile (filled to its corners, like an app store icon), round }.
  // Null if it's empty.
  read(pic) {
    const w0 = pic.naturalWidth || this.WORK, h0 = pic.naturalHeight || this.WORK, k = this.WORK / Math.max(w0, h0);
    const canvas = document.createElement('canvas');
    const W = canvas.width = Math.max(1, Math.round(w0 * k)), H = canvas.height = Math.max(1, Math.round(h0 * k));
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H);
    if (this.stripWhite(data.data, W, H)) g.putImageData(data, 0, 0);
    const d = data.data, solid = (x, y) => d[(y * W + x) * 4 + 3] > 60; // (fainter is a shadow or a soft edge)
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!solid(x, y)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, e = 0.08;
    const at = (fx, fy) => solid(Math.round(x0 + (w - 1) * fx), Math.round(y0 + (h - 1) * fy));
    const tile = at(e, e) && at(1 - e, e) && at(e, 1 - e) && at(1 - e, 1 - e) && Math.max(w, h) / Math.min(w, h) < 1.15;
    // round = a filled circle, whatever's inside it. (Measured right at its edge: ChatGPT's knot is
    // nearly round, but wavy there.)
    let rim = 0;
    for (let a = 0; a < 48; a++) if (at(0.5 + 0.485 * Math.cos(a * Math.PI / 24), 0.5 + 0.485 * Math.sin(a * Math.PI / 24))) rim++;
    const round = !tile && rim >= 40 && !at(0.06, 0.06) && !at(0.94, 0.06) && !at(0.94, 0.94) && Math.max(w, h) / Math.min(w, h) < 1.08;
    return { canvas, x: x0, y: y0, w, h, tile, round };
  },

  // Takes away white that surrounds a logo: WhatsApp's sticker outline, or a white square behind it.
  // White inside it (a play button's triangle) stays, and so does a logo that's white all over.
  stripWhite(d, W, H) {
    const white = (i) => Math.min(d[i], d[i + 1], d[i + 2]) / 255;
    const grey = (i) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 24;
    // 0 = not reached, 1 = reached from outside. Clear, faint (a shadow) and white pixels let it through.
    const seen = new Uint8Array(W * H), queue = [];
    const open = (p) => { const i = p * 4; return d[i + 3] < 60 || (grey(i) && (white(i) > 0.9 || d[i + 3] < 200)); };
    const visit = (p) => { if (!seen[p] && open(p)) { seen[p] = 1; queue.push(p); } };
    for (let x = 0; x < W; x++) { visit(x); visit((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { visit(y * W); visit(y * W + W - 1); }
    let taken = 0, left = 0, edge = 0, whiteEdge = 0;
    while (queue.length) {
      const p = queue.pop(), x = p % W;
      if (x) visit(p - 1);
      if (x < W - 1) visit(p + 1);
      if (p >= W) visit(p - W);
      if (p < W * (H - 1)) visit(p + W);
    }
    const near = (p) => { const x = p % W; return [x && p - 1, x < W - 1 && p + 1, p >= W && p - W, p < W * (H - 1) && p + W].filter((q) => q !== false && q !== 0); };
    for (let p = 0; p < W * H; p++) {
      if (d[p * 4 + 3] < 60) continue;
      if (seen[p]) taken++; else left++;
      // Is the logo's outer edge mostly white? (Facebook's f runs off its circle: that's not an outline.)
      if (near(p).length < 4 || near(p).some((q) => d[q * 4 + 3] < 60)) { edge++; if (seen[p]) whiteEdge++; }
    }
    if (!taken || whiteEdge < edge * 0.6 || left < W * H * 0.02) return false;
    // The soft edge was mixed with white: take that back out, or it leaves a pale fringe. (It's a few
    // pixels wide when a small icon was made bigger.)
    let ring = [];
    for (let p = 0; p < W * H; p++) if (seen[p]) { d[p * 4 + 3] = 0; ring.push(p); }
    for (let n = 0; n < 5; n++) {
      const next = [];
      for (const p of ring) for (const q of near(p)) {
        if (seen[q]) continue;
        seen[q] = 1;
        next.push(q);
        d[q * 4 + 3] = Math.round(d[q * 4 + 3] * Math.min(1, (1 - white(q * 4)) * 1.2) ** 2);
      }
      ring = next;
    }
    return true;
  },

  // What's a detail in a logo and what's its shape: for each pixel, 0 (shape) to 1 (detail). Details are
  // white (YouTube's triangle) or, with no white, the rarer of a clearly light and dark pair (Spotify's waves).
  details(d) {
    const n = d.length / 4, out = new Float32Array(n), step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const lum = new Float32Array(n), hist = new Array(64).fill(0);
    let all = 0, whites = 0;
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      lum[p] = this.lum([d[i], d[i + 1], d[i + 2]]);
      if (d[i + 3] < 100) continue;
      all++;
      if (Math.min(d[i], d[i + 1], d[i + 2]) > 235) whites++;
      hist[Math.min(63, Math.floor(lum[p] * 64))]++;
    }
    if (!all || whites > all * 0.97) return out;
    if (whites > all * 0.03) {
      for (let p = 0, i = 0; p < n; p++, i += 4) out[p] = step(0.62, 0.92, Math.min(d[i], d[i + 1], d[i + 2]) / 255);
      return out;
    }
    // The split into light and dark that keeps each side most alike.
    let best = 0, cut = 0, lo = 0, hi = 0, dark = 0;
    const total = hist.reduce((s, c, j) => s + c * j, 0);
    for (let j = 0, c = 0, s = 0; j < 63; j++) {
      c += hist[j]; s += hist[j] * j;
      if (!c || c === all) continue;
      const a = s / c, b = (total - s) / (all - c), v = c * (all - c) * (a - b) ** 2;
      if (v > best) { best = v; cut = (j + 1) / 64; lo = a / 64; hi = b / 64; dark = c; }
    }
    if (hi - lo < 0.35 || Math.min(dark, all - dark) < all * 0.04) return out;
    const flip = dark < all / 2, m = (hi - lo) * 0.15;
    for (let p = 0; p < n; p++) { const t = step(cut - m, cut + m, lum[p]); out[p] = flip ? 1 - t : t; }
    return out;
  },

  // A logo's main colour: the most common strong one, or its average if it's all greys.
  mainColour(d, detail) {
    const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]), grey = [0, 0, 0, 0];
    for (let p = 0, i = 0; i < d.length; p++, i += 4) {
      if (d[i + 3] < 100 || detail[p] > 0.3) continue;
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]], max = Math.max(r, g, b), c = max - Math.min(r, g, b);
      let to = grey;
      if (c > 50) {
        const h = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
        to = bins[Math.round(h * 2) % 12];
      }
      to[0] += r; to[1] += g; to[2] += b; to[3]++;
    }
    const top = bins.reduce((a, b) => (b[3] > a[3] ? b : a)), strong = bins.reduce((s, b) => s + b[3], 0);
    const from = strong > grey[3] * 0.18 ? top : grey;
    return from[3] ? from.slice(0, 3).map((v) => Math.round(v / from[3])) : [17, 17, 17];
  },

  // The logo at the shared size, in the chosen design and colour, as a data: URL (null if empty).
  draw(pic, style, tint, dark) {
    const v = this.read(pic);
    if (!v) return null;
    const c = document.createElement('canvas');
    c.width = c.height = this.SIZE;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';

    const vg = v.canvas.getContext('2d', { willReadFrequently: true });
    const data = vg.getImageData(0, 0, v.canvas.width, v.canvas.height), d = data.data;
    const own = style === 'original' && !tint;
    if (own) {
      const all = this.plain(d);
      if (all && this.seen(all, dark) !== all) this.fill(d, new Float32Array(d.length / 4), this.seen(all, dark), null);
    } else {
      const detail = this.details(d), main = this.line(tint ? this.rgb(tint) : this.mainColour(d, detail), dark, style !== 'minimal');
      if (style === 'flat') {
        // On the circle: a filled square or circle gives way to it and only what's in it is drawn; any
        // other shape is drawn whole, with its details in the circle's colour.
        if (v.round) this.holes(d, detail, v);
        const marks = (v.tile || v.round) && detail.some((t) => t > 0.5);
        const on = this.on(main);
        if (marks) {
          for (let p = 0; p < detail.length; p++) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * detail[p]);
          this.fill(d, new Float32Array(detail.length), on, null);
        } else this.fill(d, detail, on, main);
        vg.putImageData(data, 0, 0);
        const b = marks ? this.bounds(d, v.canvas.width, v.canvas.height) : v;
        g.fillStyle = `rgb(${main.join(',')})`;
        g.beginPath(); g.arc(this.SIZE / 2, this.SIZE / 2, this.SIZE * this.DISC, 0, 7); g.fill();
        const room = this.SIZE * 0.5, f = this.centre(b.w, b.h, Math.min(room / Math.max(b.w, b.h), room * 0.92 / Math.sqrt(b.w * b.h)));
        g.drawImage(v.canvas, b.x, b.y, b.w, b.h, f.x, f.y, f.w, f.h);
        return c.toDataURL('image/png');
      }
      // One colour: details are cut out, so whatever's behind shows through.
      this.fill(d, detail, main, null);
    }
    vg.putImageData(data, 0, 0);
    const f = this.fit(v.w, v.h, v.tile, style === 'minimal');
    if (v.tile) { g.beginPath(); g.roundRect(f.x, f.y, f.w, f.h, f.w * 0.26); g.clip(); }
    g.drawImage(v.canvas, v.x, v.y, v.w, v.h, f.x, f.y, f.w, f.h);
    return c.toDataURL('image/png');
  },

  // In a round logo, gaps cut through it (GitHub's cat) are details too, and nothing outside it is.
  holes(d, detail, v) {
    const W = v.canvas.width, cx = v.x + v.w / 2, cy = v.y + v.h / 2, r = Math.min(v.w, v.h) / 2;
    for (let p = 0; p < detail.length; p++) {
      const inside = Math.min(1, Math.max(0, r * 0.94 - Math.hypot(p % W - cx, Math.floor(p / W) - cy)));
      const gap = 1 - d[p * 4 + 3] / 255;
      detail[p] = inside * Math.max(gap, detail[p]);
      d[p * 4 + 3] = 255;
    }
  },

  // Paints a picture's shape in one colour and its details in another (or cuts them out).
  fill(d, detail, shape, mark) {
    for (let p = 0, i = 0; i < d.length; p++, i += 4) {
      const t = detail[p];
      if (!mark) d[i + 3] = Math.round(d[i + 3] * (1 - t));
      for (let j = 0; j < 3; j++) d[i + j] = mark ? Math.round(shape[j] + (mark[j] - shape[j]) * t) : shape[j];
    }
  },

  // Black or white, if that's all there is in a logo; otherwise null.
  plain(d) {
    let all = 0, white = 0, black = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 100) continue;
      all++;
      if (Math.min(d[i], d[i + 1], d[i + 2]) > 216) white++;
      if (Math.max(d[i], d[i + 1], d[i + 2]) < 51) black++;
    }
    return all && white > all * 0.9 ? [255, 255, 255] : all && black > all * 0.9 ? [17, 17, 17] : null;
  },

  bounds(d, W, H) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] < 100) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x: x0, y: y0, w: Math.max(1, x1 - x0 + 1), h: Math.max(1, y1 - y0 + 1) };
  }
};
