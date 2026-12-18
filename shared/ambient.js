// Seasons ad style: ads vanish completely, and every hidden ad sends one round of petals / leaves /
// snow drifting down; they settle in drifts along the bottom (click a drift to jump into it).
//
// Smoothness: all motion uses CSS / Web Animations on HTML layers, which the browser runs on its
// compositor thread. So it stays smooth while you scroll or while the page itself is busy;
// JavaScript only decides what happens next (a few times a second at most).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

class AmbientLayer {
  constructor({ container = null, tag }) {
    this.container = container;
    this.host = document.createElement(tag);
    this.root = this.host.attachShadow({ mode: 'open' });
    this.host.style.cssText = `all:initial!important;position:${container ? 'absolute' : 'fixed'}!important;inset:0!important;` +
      'pointer-events:none!important;z-index:2147483600!important;overflow:hidden!important;display:block!important;contain:strict!important;';
    this.count = 0;
    this.timers = new Set();
    this.onFullscreen = () => { this.host.style.setProperty('visibility', document.fullscreenElement ? 'hidden' : 'visible', 'important'); };
    document.addEventListener('fullscreenchange', this.onFullscreen);
  }
  mount() {
    if (!this.host.isConnected) (this.container || document.documentElement).appendChild(this.host);
  }
  get width() { return this.container ? this.container.clientWidth : innerWidth; }
  get height() { return this.container ? this.container.clientHeight : innerHeight; }
  later(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
    return id;
  }
  destroy() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.root.getAnimations && this.root.getAnimations().forEach((a) => a.cancel());
    document.removeEventListener('fullscreenchange', this.onFullscreen);
    this.host.remove();
  }
}

/* =========================================================================================
   Seasons: petals, sunflower petals, leaves or snow that fall once and settle in drifts
   ========================================================================================= */

ANM.SEASONS = {
  spring: { name: 'Spring', label: 'Sakura petals', emoji: '🌸', kind: 'petal', perAd: 6, size: [9, 16], fall: [55, 85], sway: [14, 28],
    colors: [['#ffe4ee', '#f7a8c6'], ['#fff0f5', '#f4b6cd'], ['#ffd6e6', '#ef8fb5'], ['#fff5f8', '#f9c3d6'], ['#ffdbe9', '#f29bbd']] },
  summer: { name: 'Summer', label: 'Sunflower petals', emoji: '🌻', kind: 'longpetal', perAd: 6, size: [10, 17], fall: [60, 90], sway: [12, 24],
    colors: [['#ffe680', '#ffbf1f'], ['#fff09a', '#ffcf3d'], ['#ffd54a', '#f5a300'], ['#ffeaa0', '#ffc94a'], ['#ffdd66', '#ff9f1c']] },
  fall: { name: 'Fall', label: 'Autumn leaves', emoji: '🍁', kind: 'leaf', perAd: 5, size: [12, 21], fall: [62, 95], sway: [18, 36],
    colors: [['#f08c3a', '#c8501b'], ['#f4b03e', '#d9822b'], ['#e2583e', '#a83224'], ['#d9a24a', '#a8662a'], ['#ee7b30', '#b8461d'], ['#c96a3a', '#8a3f1f']] },
  winter: { name: 'Winter', label: 'Snowflakes', emoji: '❄️', kind: 'snow', perAd: 9, size: [8, 15], fall: [40, 62], sway: [10, 22],
    colors: [['#ffffff', '#a9c8e8'], ['#ffffff', '#b8d3ee'], ['#f8fbff', '#9fc0e4']] }
};

// Northern-hemisphere seasons by month: Mar-May spring, Jun-Aug summer, Sep-Nov fall, Dec-Feb winter.
ANM.currentSeason = function (setting) {
  if (setting && setting !== 'auto' && ANM.SEASONS[setting]) return setting;
  const m = new Date().getMonth();
  return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'fall' : 'winter';
};

// One particle image, drawn once and reused. Returns a 64x64 canvas.
ANM.seasonSprite = function (kind, [light, deep], variant = 0) {
  const S = 64, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  const s = S * 0.44;
  const grad = g.createLinearGradient(0, s * 0.7, 0, -s * 0.7);
  grad.addColorStop(0, deep);
  grad.addColorStop(0.6, light);
  grad.addColorStop(1, light);
  g.fillStyle = grad;
  g.lineJoin = g.lineCap = 'round';

  if (kind === 'petal') {
    g.beginPath();
    g.moveTo(0, s * 0.62);
    g.bezierCurveTo(-s * 0.74, s * 0.24, -s * 0.66, -s * 0.52, -s * 0.21, -s * 0.64);
    g.quadraticCurveTo(-s * 0.06, -s * 0.53, 0, -s * 0.42);
    g.quadraticCurveTo(s * 0.06, -s * 0.53, s * 0.21, -s * 0.64);
    g.bezierCurveTo(s * 0.66, -s * 0.52, s * 0.74, s * 0.24, 0, s * 0.62);
    g.fill();
    g.strokeStyle = 'rgba(232,120,160,.22)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, s * 0.52); g.quadraticCurveTo(s * 0.05, 0, 0, -s * 0.34); g.stroke();
  } else if (kind === 'longpetal') {
    g.beginPath();
    g.moveTo(0, s * 0.72);
    g.bezierCurveTo(-s * 0.36, s * 0.34, -s * 0.34, -s * 0.48, 0, -s * 0.74);
    g.bezierCurveTo(s * 0.34, -s * 0.48, s * 0.36, s * 0.34, 0, s * 0.72);
    g.fill();
    g.strokeStyle = 'rgba(200,120,0,.25)';
    g.lineWidth = 1.2;
    for (const off of [-0.1, 0, 0.1]) {
      g.beginPath(); g.moveTo(off * s, s * 0.55); g.quadraticCurveTo(off * s * 1.4, 0, off * s * 0.6, -s * 0.55); g.stroke();
    }
  } else if (kind === 'leaf') {
    g.strokeStyle = deep;
    g.lineWidth = 1.6;
    if (variant % 2 === 0) {
      // maple leaf
      const half = [[0, -1], [0.16, -0.6], [0.38, -0.78], [0.33, -0.38], [0.8, -0.5], [0.6, -0.16], [0.76, 0.04], [0.37, 0.1], [0.44, 0.36], [0.1, 0.22], [0.04, 0.32]];
      const pts = half.concat(half.slice().reverse().map(([x, y]) => [-x, y]));
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * s * 0.95, y * s * 0.95) : g.moveTo(x * s * 0.95, y * s * 0.95)));
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(90,40,10,.35)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, s * 0.9); g.lineTo(0, -s * 0.8);
      g.moveTo(0, s * 0.1); g.lineTo(s * 0.6, -s * 0.38);
      g.moveTo(0, s * 0.1); g.lineTo(-s * 0.6, -s * 0.38);
      g.stroke();
    } else {
      // rounder birch-style leaf
      g.beginPath();
      g.moveTo(0, s * 0.62);
      g.bezierCurveTo(-s * 0.62, s * 0.3, -s * 0.5, -s * 0.5, 0, -s * 0.8);
      g.bezierCurveTo(s * 0.5, -s * 0.5, s * 0.62, s * 0.3, 0, s * 0.62);
      g.fill();
      g.strokeStyle = 'rgba(90,40,10,.32)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, s * 0.9); g.lineTo(0, -s * 0.68);
      for (const y of [-0.4, -0.1, 0.2]) {
        g.moveTo(0, y * s); g.lineTo(s * 0.32, (y - 0.18) * s);
        g.moveTo(0, y * s); g.lineTo(-s * 0.32, (y - 0.18) * s);
      }
      g.stroke();
    }
  } else if (kind === 'snow') {
    if (variant % 3 === 2) {
      // soft round flake
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.5);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.6, '#f4f9ff');
      rg.addColorStop(1, 'rgba(170,200,232,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, s * 0.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(150,185,222,.55)';
      g.lineWidth = 1;
      g.beginPath(); g.arc(0, 0, s * 0.3, 0, Math.PI * 2); g.stroke();
    } else {
      // six-armed crystal: a blue under-stroke so it shows on white pages, then white on top
      const arms = (w, color) => {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const ux = Math.sin(a), uy = -Math.cos(a);
          g.moveTo(0, 0); g.lineTo(ux * s * 0.8, uy * s * 0.8);
          for (const t of [0.42, 0.62]) {
            const bx = ux * s * t, by = uy * s * t, len = s * (0.9 - t) * 0.6;
            for (const side of [-1, 1]) {
              const a2 = a + side * 0.7;
              g.moveTo(bx, by); g.lineTo(bx + Math.sin(a2) * len, by - Math.cos(a2) * len);
            }
          }
        }
        g.stroke();
      };
      arms(5.5, deep);
      arms(2.6, light);
      g.fillStyle = light;
      g.beginPath(); g.arc(0, 0, s * 0.12, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
};

const SEASON_CSS = `
canvas{position:absolute;inset:0;width:100%;height:100%}
.air img{position:absolute;left:0;top:0;will-change:transform;pointer-events:none;user-select:none}
.pile{position:absolute;bottom:0;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
`;

ANM.SeasonFall = class extends AmbientLayer {
  constructor({ container = null, season = 'auto', max = 150 } = {}) {
    super({ container, tag: 'anm-season' });
    this.seasonId = ANM.currentSeason(season);
    this.season = ANM.SEASONS[this.seasonId];
    this.snow = this.season.kind === 'snow';
    this.max = this.snow ? Math.round(max * 1.4) : max;
    this.scale = container ? 0.72 : 1;
    this.COL = 4;
    this.landed = [];   // particles resting in the drifts (drawn on the canvas)
    this.flying = new Set();
    this.spawned = 0;
    this.root.innerHTML = `<style>${SEASON_CSS}</style><canvas></canvas><div class="air"></div><div class="hits"></div>`;
    this.canvas = this.root.querySelector('canvas');
    this.g = this.canvas.getContext('2d');
    this.air = this.root.querySelector('.air');
    this.hits = this.root.querySelector('.hits');
    this.sprites = this.season.colors.flatMap((col, i) => [0, 1].map((k) => {
      const cv = ANM.seasonSprite(this.season.kind, col, i + k);
      return { canvas: cv, url: cv.toDataURL() };
    }));
    this.onResize = () => { clearTimeout(this.resizeTimer); this.resizeTimer = setTimeout(() => this.resize(), 200); };
    addEventListener('resize', this.onResize);
  }

  get cap() { return this.container ? 30 : 46; }

  // A random, smooth "where things tend to collect" curve, so drifts form unevenly and
  // naturally (a deep drift here, a thin scatter there) instead of in tidy evenly-spaced piles.
  makeDensity() {
    const W = this.width;
    const waves = Array.from({ length: 4 }, () => ({ k: (Math.PI * 2) / rand(140, 700), p: rand(0, Math.PI * 2), a: rand(0.4, 1) }));
    const base = this.snow ? 0.55 : 0.18;
    this.density = (x) => base + waves.reduce((s, w) => s + w.a * Math.pow(0.5 + 0.5 * Math.sin(w.k * x + w.p), 3), 0);
    this.densityMax = base + waves.reduce((s, w) => s + w.a, 0);
    this.densityW = W;
  }

  sampleX() {
    if (!this.density || this.densityW !== this.width) this.makeDensity();
    const W = this.width;
    for (let i = 0; i < 30; i++) {
      const x = rand(0, W);
      if (Math.random() * this.densityMax < this.density(x)) return x;
    }
    return rand(0, W);
  }

  resize() {
    if (!this.host.isConnected) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    // Re-stack existing drifts for the new size.
    this.heights = new Float32Array(Math.ceil(this.width / this.COL) + 2);
    const old = this.landed;
    this.landed = [];
    for (const p of old) { this.reserve(p, Math.min(p.restX, this.width - 4)); this.landed.push(p); }
    this.redraw();
    this.updateHits();
  }

  setCount(n) {
    this.count = n;
    const target = Math.min(n * this.season.perAd, this.max);
    if (target <= this.spawned) return;
    this.mount();
    if (!this.dpr) this.resize();
    const add = target - this.spawned;
    this.spawned = target;
    for (let i = 0; i < add; i++) {
      const p = this.newParticle();
      this.reserve(p, this.sampleX());
      if (ANM.reducedMotion()) this.land(p);
      else this.fly(p, { x0: p.restX - rand(80, 260) * this.scale + rand(-60, 60), y0: -p.size * 2 - rand(0, 60), delay: rand(0, 4500) });
    }
    this.updateHits();
  }

  newParticle() {
    const s = this.season;
    const sprite = pick(this.sprites);
    return {
      sprite,
      size: rand(...s.size) * this.scale,
      fallSpeed: rand(...s.fall) * this.scale,
      sway: rand(...s.sway) * this.scale,
      swayFreq: rand(0.7, 1.6),
      phase: rand(0, Math.PI * 2),
      rot: rand(0, Math.PI * 2),
      vr: rand(-1.8, 1.8) * (this.snow ? 0.4 : 1),
      flip: rand(0, Math.PI * 2),
      vf: this.snow ? 0 : rand(1.6, 3.4),
      alpha: rand(0.82, 1)
    };
  }

  colAt(x) { return Math.max(0, Math.min(this.heights.length - 1, Math.round(x / this.COL))); }

  // Decide where a particle will come to rest (and claim that spot in the drift right away).
  reserve(p, x) {
    let c = this.colAt(x + rand(-6, 6));
    // A full spot makes it tumble to the lowest spot nearby, so drifts spread instead of spiking.
    if (this.heights[c] >= this.cap * rand(0.75, 1)) {
      let best = c;
      for (let d = -16; d <= 16; d++) {
        const k = c + d;
        if (k >= 0 && k < this.heights.length && this.heights[k] < this.heights[best]) best = k;
      }
      c = best;
    }
    const spread = Math.max(1, Math.ceil((p.size * 0.6) / this.COL));
    const amt = p.size * (this.snow ? 0.85 : 0.32);
    p.restX = c * this.COL + rand(-1.5, 1.5);
    p.restY = this.height - this.heights[c] - p.size * 0.15;
    p.restRot = rand(0, Math.PI * 2);
    p.restFlip = rand(0.35, 0.6); // lying down: seen at a low angle
    p.contrib = [];
    for (let i = -spread; i <= spread; i++) {
      const k = c + i;
      if (k < 0 || k >= this.heights.length) continue;
      const a = amt * (1 - Math.abs(i) / (spread + 1));
      this.heights[k] += a;
      p.contrib.push([k, a]);
    }
  }

  // Work out the whole flight path up front (gentle physics: sway, tumble, a breeze, and for
  // bursts a toss up into the air first) and hand it to the browser as one animation.
  fly(p, { x0, y0, vx0 = 0, vy0 = null, delay = 0 }) {
    const dt = 1 / 30;
    let x = x0, y = y0, vx = vx0, t = 0, rot = p.rot, flip = p.flip;
    let ballistic = vy0 !== null; // tossed out of a drift: arcs up under gravity before floating
    let vy = ballistic ? vy0 : p.fallSpeed * 0.7;
    let topY = y0, xNat = x0, sampleAt = 0.2;
    const wind = rand(10, 26) * this.scale;
    // f = tumble (squash across the leaf), fy = lying-down squash (vertical, only when resting)
    const kf = [{ t: 0, x: x0, y: y0, r: rot, f: this.snow ? 1 : Math.cos(flip), fy: vy0 !== null ? p.restFlip : 1 }];
    while (t < 40) {
      if (ballistic) {
        vy += 760 * this.scale * dt;
        vx *= 1 - 1.4 * dt;
        if (vy >= p.fallSpeed * 0.4) ballistic = false;
      } else {
        vy += (p.fallSpeed - vy) * Math.min(1, 2 * dt);
      }
      const flutter = this.snow || vy <= 0 ? 1 : 0.78 + 0.32 * Math.sin(flip * 0.5);
      y += vy * flutter * dt;
      topY = Math.min(topY, y);
      xNat += (vx + wind + Math.sin(t * p.swayFreq * 2 + p.phase) * p.sway) * dt;
      // On the way down, ease onto the reserved resting spot over the last part of the fall.
      const prog = vy > 0 ? (y - topY) / Math.max(1, p.restY - topY) : 0;
      const w = smooth((prog - 0.45) / 0.55);
      x = xNat * (1 - w) + p.restX * w;
      rot += p.vr * dt;
      flip += p.vf * dt;
      t += dt;
      if (vy > 0 && y >= p.restY) break;
      if (t >= sampleAt) {
        const f = Math.cos(flip) * 0.8 + 0.2 * Math.sign(Math.cos(flip) || 1);
        const endBlend = smooth((prog - 0.82) / 0.18);
        kf.push({ t, x, y, r: rot + (p.restRot - rot) * endBlend, f: this.snow ? 1 : f + (1 - f) * endBlend, fy: 1 + (p.restFlip - 1) * endBlend });
        sampleAt += 0.2;
      }
    }
    kf.push({ t, x: p.restX, y: p.restY, r: p.restRot, f: 1, fy: this.snow ? 1 : p.restFlip });
    const total = Math.max(0.3, t);

    const img = document.createElement('img');
    img.src = p.sprite.url;
    img.alt = '';
    const s = p.size;
    img.style.cssText = `width:${2 * s}px;height:${2 * s}px;margin:${-s}px 0 0 ${-s}px;opacity:${p.alpha}`;
    this.air.appendChild(img);
    this.flying.add(p);
    p.img = img;
    p.anim = img.animate(kf.map((k) => ({
      offset: Math.min(1, k.t / total),
      transform: `translate(${k.x.toFixed(1)}px,${k.y.toFixed(1)}px) scale(1,${k.fy.toFixed(3)}) rotate(${k.r.toFixed(3)}rad) scale(${k.f.toFixed(3)},1)`
    })), { duration: total * 1000, delay, easing: 'linear', fill: 'both' });
    p.anim.onfinish = () => this.land(p);
  }

  land(p) {
    this.flying.delete(p);
    if (p.img) { p.img.remove(); p.img = null; p.anim = null; }
    this.landed.push(p);
    if (this.snow) this.scheduleRedraw();
    else this.drawLanded(p);
  }

  drawLanded(p) {
    const g = this.g, dpr = this.dpr, s = p.size * dpr;
    // Lying down: rotated, then squashed vertically as if seen at a low angle.
    const cos = Math.cos(p.restRot), sin = Math.sin(p.restRot), fy = this.snow ? 1 : p.restFlip;
    g.globalAlpha = p.alpha;
    g.setTransform(cos, sin * fy, -sin, cos * fy, p.restX * dpr, p.restY * dpr);
    g.drawImage(p.sprite.canvas, -s, -s, s * 2, s * 2);
    g.globalAlpha = 1;
  }

  scheduleRedraw() {
    if (this.redrawQueued) return;
    this.redrawQueued = true;
    requestAnimationFrame(() => { this.redrawQueued = false; this.redraw(); });
  }

  redraw() {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.snow) return this.drawSnow();
    for (const p of this.landed) this.drawLanded(p);
  }

  // Snow is drawn as soft rounded drifts built from the landed flakes.
  drawSnow() {
    const g = this.g, dpr = this.dpr, H = this.height, COL = this.COL;
    const raw = new Float32Array(this.heights.length);
    for (const p of this.landed) for (const [k, a] of p.contrib) raw[k] += a;
    const blur = (src) => src.map((_, i) => {
      let sum = 0, n = 0;
      for (let k = -7; k <= 7; k++) {
        const j = i + k;
        if (j < 0 || j >= src.length) continue;
        const w = 8 - Math.abs(k);
        sum += src[j] * w; n += w;
      }
      return sum / n;
    });
    const h = blur(blur(raw));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.beginPath();
    g.moveTo(0, H);
    for (let i = 0; i < h.length; i++) g.lineTo(i * COL, H - h[i]);
    g.lineTo(this.width, H);
    g.closePath();
    const grad = g.createLinearGradient(0, H - this.cap, 0, H);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#e8f1fb');
    g.fillStyle = grad;
    g.shadowColor = 'rgba(120,160,205,.35)';
    g.shadowBlur = 6;
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(150,185,222,.7)';
    g.lineWidth = 1.3;
    g.beginPath();
    let on = false;
    for (let i = 0; i < h.length; i++) {
      if (h[i] < 0.6) { on = false; continue; }
      if (!on) { g.moveTo(i * COL, H - h[i]); on = true; } else g.lineTo(i * COL, H - h[i]);
    }
    g.stroke();
    g.fillStyle = 'rgba(160,195,230,.8)';
    for (let i = 3; i < h.length; i += 11) {
      if (h[i] > 6) { g.beginPath(); g.arc(i * COL + (i % 3), H - h[i] * 0.55, 0.9, 0, Math.PI * 2); g.fill(); }
    }
  }

  // Click a drift: everything near the click is tossed up and floats back down nearby.
  burst(clientX) {
    const x = clientX - this.host.getBoundingClientRect().left;
    const R = 55 * this.scale;
    const tossed = [], keep = [];
    for (const p of this.landed) (Math.abs(p.restX - x) <= R + p.size * 0.3 ? tossed : keep).push(p);
    if (!tossed.length) return;
    this.landed = keep;
    for (const p of tossed) for (const [k, a] of p.contrib) this.heights[k] = Math.max(0, this.heights[k] - a);
    this.redraw();
    for (const p of tossed) {
      const fromX = p.restX, fromY = p.restY, dx = fromX - x;
      p.rot = p.restRot;
      p.flip = rand(0, Math.PI * 2);
      p.vr = rand(-7, 7);
      p.vf = this.snow ? 0 : rand(3, 8);
      this.reserve(p, x + rand(-1, 1) * R * 1.8);
      this.fly(p, {
        x0: fromX, y0: fromY,
        vx0: (dx / R) * 150 + rand(-60, 60),
        vy0: -rand(240, 500) * this.scale * (1 - Math.abs(dx) / (R * 1.7))
      });
    }
    this.updateHits();
  }

  // Invisible click targets over each drift (everything else lets clicks through).
  updateHits() {
    this.hits.innerHTML = '';
    const h = this.heights;
    let start = -1, top = 0;
    const flush = (end) => {
      if (start < 0) return;
      const d = document.createElement('div');
      d.className = 'pile';
      d.title = 'Jump in!';
      d.style.left = (start * this.COL) + 'px';
      d.style.width = ((end - start) * this.COL) + 'px';
      d.style.height = (Math.min(top, this.cap) + 6) + 'px';
      d.addEventListener('click', (e) => { e.stopPropagation(); this.burst(e.clientX); });
      this.hits.appendChild(d);
      start = -1; top = 0;
    };
    for (let i = 0; i < h.length; i++) {
      if (h[i] > 4) { if (start < 0) start = i; top = Math.max(top, h[i]); }
      else if (start >= 0 && !(h[i + 1] > 4 || h[i + 2] > 4)) flush(i);
    }
    flush(h.length);
  }

  destroy() {
    removeEventListener('resize', this.onResize);
    clearTimeout(this.resizeTimer);
    for (const p of this.flying) if (p.anim) p.anim.cancel();
    super.destroy();
  }
};
