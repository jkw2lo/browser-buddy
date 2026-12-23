// Logo styles for pinned apps (Settings → Pinned apps → Logos): the site's own colours, or every logo
// in one colour (black, pink, your theme's, or one you pick). Used by the dock, popup and settings.
// Even in "original", a white logo on a light bar turns black and a black one on a dark bar turns
// white: some sites (ChatGPT) hand out a white icon when your computer is in dark mode.
// Every logo is also trimmed to what's visible and redrawn at one size: sites leave different empty
// margins around theirs, so Messenger's circle came out smaller than WhatsApp's.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.LOGO_STYLES = [
  { id: 'original', name: 'Original colours' },
  { id: 'mono', name: 'Black & white' },
  { id: 'pink', name: 'Pink' },
  { id: 'theme', name: 'Match the look' },
  { id: 'custom', name: 'Pick a colour' }
];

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

  // Shows `src` in `img`, styled. `theme` is the look of whatever it sits on. True if it was ready.
  paint(img, src, settings, theme) {
    if (!src) return false;
    const tint = this.tint(settings, theme), dark = ANM.isDarkTheme(theme);
    const key = [tint, dark, src].join('|');
    if (this.cache.has(key)) { img.src = this.cache.get(key); return true; }
    const pic = new Image();
    pic.onload = () => {
      let out = src;
      // (An icon from Chrome's cache can't be read by a page's dock; it's shown as it is.)
      try { out = this.draw(pic, tint, dark) || src; } catch (e) {}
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
    img.style.padding = '8%';
  },

  SIZE: 128,

  // Where a w × h logo goes on the SIZE square. Going by area, a circle and a wide logo (YouTube's)
  // look equally big; `max` keeps wide ones inside the round button. A filled square looks bigger than
  // a circle as wide, so it's drawn a little smaller.
  fit(w, h, tile) {
    const target = this.SIZE * (tile ? 0.78 : 0.87), max = this.SIZE * 0.93;
    const k = Math.min(target / Math.sqrt(w * h), max / Math.max(w, h));
    return { w: w * k, h: h * k, x: (this.SIZE - w * k) / 2, y: (this.SIZE - h * k) / 2 };
  },

  // The visible part of a picture: { x, y, w, h, tile } on a 256-wide copy, or null if it's empty.
  // A thin white outline (WhatsApp's) doesn't count: it can't be seen on a light bar, and made the logo small.
  // tile = filled to its corners (an app-store style square).
  visible(pic) {
    const n = 256, w = pic.naturalWidth || n, h = pic.naturalHeight || n, k = n / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const solid = (x, y) => d[(y * c.width + x) * 4 + 3] > 60; // (fainter is a shadow or a soft edge)
    const white = (x, y) => { const i = (y * c.width + x) * 4; return Math.min(d[i], d[i + 1], d[i + 2]) > 225; };
    const bounds = (test) => {
      let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (!test(x, y)) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      return x1 < 0 ? null : { x0, y0, bw: x1 - x0 + 1, bh: y1 - y0 + 1 };
    };
    const all = bounds(solid);
    if (!all) return null;
    const ink = bounds((x, y) => solid(x, y) && !white(x, y));
    const { x0, y0, bw, bh } = ink && ink.bw > all.bw * 0.8 && ink.bh > all.bh * 0.8 ? ink : all;
    const inset = 0.08;
    const at = (fx, fy) => solid(Math.round(x0 + (bw - 1) * fx), Math.round(y0 + (bh - 1) * fy));
    const tile = at(inset, inset) && at(1 - inset, inset) && at(inset, 1 - inset) && at(1 - inset, 1 - inset) && Math.max(bw, bh) / Math.min(bw, bh) < 1.15;
    return { canvas: c, x: x0, y: y0, w: bw, h: bh, tile };
  },

  // The logo trimmed, at the shared size and in the right colour, as a data: URL (null if empty).
  draw(pic, tint, dark) {
    const v = this.visible(pic);
    if (!v) return null;
    const f = this.fit(v.w, v.h, v.tile);
    const c = document.createElement('canvas');
    c.width = c.height = this.SIZE;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    if (v.tile) { g.beginPath(); g.roundRect(f.x, f.y, f.w, f.h, f.w * 0.22); g.clip(); }
    // A picture is drawn from the original, not the copy it was measured on, so it stays sharp. An SVG
    // is drawn from the copy (sharp anyway): cutting a piece out of one with no set size misses.
    const from = /^data:image\/svg/i.test(pic.src) ? v.canvas : pic;
    const k = from === pic ? pic.naturalWidth / v.canvas.width : 1, s = f.w / v.w;
    // The whole picture, placed so its visible part lands on f (an outline goes just past it).
    g.drawImage(from, 0, 0, v.canvas.width * k, v.canvas.height * k, f.x - v.x * s, f.y - v.y * s, v.canvas.width * s, v.canvas.height * s);
    this.recolour(g, tint, dark);
    return c.toDataURL('image/png');
  },

  // Recolours what's on the canvas, or leaves it alone if it's fine as it is.
  recolour(g, tint, dark) {
    const size = this.SIZE;
    const data = g.getImageData(0, 0, size, size), d = data.data;
    const light = [], count = { all: 0, white: 0, black: 0 };
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 100) continue;
      const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const grey = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 40;
      light.push(l);
      count.all++;
      if (grey && l > 0.85) count.white++;
      if (grey && l < 0.2) count.black++;
    }
    if (!count.all) return;
    if (!tint) {
      if (!dark && count.white > count.all * 0.9) tint = '#111111';
      else if (dark && count.black > count.all * 0.9) tint = '#ffffff';
      else return;
    }
    // The logo's darkest part takes the colour and white stays white, with shades in between, so
    // details (YouTube's play triangle, Messenger's bolt) survive. An all-white logo is all colour.
    light.sort((a, b) => a - b);
    const low = light[Math.floor(light.length * 0.05)];
    const flat = low > 0.8;
    const ink = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
    const paper = 0.299 * ink[0] + 0.587 * ink[1] + 0.114 * ink[2] > 190 ? [34, 34, 34] : [255, 255, 255];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const t = flat ? 0 : Math.min(1, Math.max(0, (l - low) / (1 - low)));
      for (let j = 0; j < 3; j++) d[i + j] = Math.round(ink[j] + (paper[j] - ink[j]) * t);
    }
    g.putImageData(data, 0, 0);
  }
};
