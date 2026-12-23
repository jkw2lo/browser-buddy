// Logo styles for pinned apps (Settings → Pinned apps → Logos): the site's own colours, or every logo
// in one colour (black, pink, your theme's, or one you pick). Used by the dock, popup and settings.
// Even in "original", a white logo on a light bar turns black and a black one on a dark bar turns
// white: some sites (ChatGPT) hand out a white icon when your computer is in dark mode.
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

  // Shows `src` in `img`, styled. `theme` is the look of whatever it sits on.
  paint(img, src, settings, theme) {
    if (!src) return;
    const tint = this.tint(settings, theme), dark = ANM.isDarkTheme(theme);
    const key = [tint, dark, src].join('|');
    if (this.cache.has(key)) { img.src = this.cache.get(key); return; }
    const pic = new Image();
    pic.onload = () => {
      let out = src;
      // (An icon from Chrome's cache can't be read by a page's dock; it's shown as it is.)
      try { out = this.recolour(pic, tint, dark) || src; } catch (e) {}
      this.cache.set(key, out);
      img.src = out;
    };
    pic.onerror = () => { img.src = src; };
    pic.src = src;
  },

  // A recoloured copy as a data: URL, or null to leave it alone.
  recolour(pic, tint, dark) {
    const size = 96;
    const w = pic.naturalWidth || size, h = pic.naturalHeight || size, k = size / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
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
    if (!count.all) return null;
    if (!tint) {
      if (!dark && count.white > count.all * 0.9) tint = '#111111';
      else if (dark && count.black > count.all * 0.9) tint = '#ffffff';
      else return null;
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
    return c.toDataURL('image/png');
  }
};
