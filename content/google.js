// Google Search: pulls sponsored results out of the top of the page and puts them in a
// section below the organic results (or folds them away / hides them, per settings).
// Ads are found by their "Sponsored" label and Google's ad containers rather than by
// generated class names, which change often.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Google = {
  LABEL: /^(sponsored|sponsored results?|sponsored products?|sponsored product listings?|ads?)$/i,
  STOP_IDS: new Set(['rso', 'center_col', 'taw', 'search', 'rcnt', 'botstuff', 'res', 'main']),

  isSearchPage() {
    if (ANM.DEV_FORCE_GOOGLE) return true; // dev/google-test.html
    return /(^|\.)google\.[a-z.]+$/.test(location.hostname) && location.pathname === '/search';
  },

  start(ctx) {
    this.ctx = ctx;
    this.moved = new WeakSet();
    this.count = 0;
    const run = () => this.apply();
    run();
    let timer = null;
    new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; run(); }, 200);
    }).observe(document.documentElement, { childList: true, subtree: true });
  },

  // The block to move: the ancestor of `el` that sits directly inside one of Google's result columns.
  blockOf(el) {
    if (!el || el.closest('#rhs, #anm-sponsored')) return null;
    for (let n = el; n && n.parentElement; n = n.parentElement) {
      if (n.parentElement.id && this.STOP_IDS.has(n.parentElement.id)) {
        return this.STOP_IDS.has(n.id) ? null : n;
      }
    }
    return null;
  },

  findSponsored(col) {
    const found = new Set();
    col.querySelectorAll('#tads, #tadsb, #bottomads').forEach((el) => found.add(el));
    col.querySelectorAll('[data-text-ad]').forEach((el) => found.add(this.blockOf(el)));
    const walker = document.createTreeWalker(col, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => this.LABEL.test(n.nodeValue.trim()) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) found.add(this.blockOf(n.parentElement));
    return [...found].filter((b) => b && !b.closest('#anm-sponsored') && b.innerText.trim() &&
      // Guard against grabbing a wrapper that holds a whole page of organic results.
      b.innerText.length < 8000 &&
      ![...found].some((other) => other && other !== b && other.contains(b)));
  },

  apply() {
    const mode = this.ctx.settings.googleMode;
    if (mode === 'off') return;
    const col = document.getElementById('center_col') || document.getElementById('rcnt');
    if (!col) return;
    const blocks = this.findSponsored(col);
    if (!blocks.length) return;

    const section = this.section(col);
    const body = section.querySelector('.anm-body');
    for (const b of blocks) {
      body.appendChild(b);
      if (!this.moved.has(b)) {
        this.moved.add(b);
        // #tads holds several ads; count each one.
        const n = Math.max(1, b.querySelectorAll('[data-text-ad]').length);
        this.count += n;
        for (let i = 0; i < n; i++) this.ctx.bump('sponsored');
      }
    }
    this.updateLabel();
  },

  section(col) {
    let section = document.getElementById('anm-sponsored');
    if (section && section.isConnected) return section;
    const mode = this.ctx.settings.googleMode;
    section = document.createElement(mode === 'collapse' ? 'details' : 'div');
    section.id = 'anm-sponsored';
    section.innerHTML = mode === 'collapse'
      ? '<summary class="anm-head"></summary><div class="anm-body"></div>'
      : '<div class="anm-head"></div><div class="anm-body"></div>';
    if (mode === 'hide') section.style.display = 'none';
    // Put it after the organic results, just above the page numbers.
    const bot = document.getElementById('botstuff');
    if (bot && bot.parentElement) bot.parentElement.insertBefore(section, bot);
    else col.appendChild(section);
    this.injectStyle();
    return section;
  },

  updateLabel() {
    const head = document.querySelector('#anm-sponsored .anm-head');
    if (!head) return;
    const theme = this.ctx.theme;
    const n = this.count;
    const text = this.ctx.settings.googleMode === 'collapse'
      ? `${theme.sponsoredName} (${n}) · click to peek`
      : `${theme.sponsoredName} (${n}) · moved below the real results`;
    head.innerHTML = `<span class="anm-art">${ANM.mascotHTML(theme, 'head')}</span><span></span>`;
    head.lastChild.textContent = text;
  },

  injectStyle() {
    let style = document.getElementById('anm-google-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'anm-google-style';
      document.head.appendChild(style);
    }
    const c = this.ctx.theme.colors;
    // Colors only for our header + border; result text keeps Google's own (works in light & dark).
    style.textContent = `
      #anm-sponsored{margin:28px 0 20px;padding-top:14px;border-top:2px dashed ${c.accent};max-width:652px}
      #anm-sponsored .anm-head{display:flex;align-items:center;gap:10px;cursor:pointer;list-style:none;
        font:600 14px/1.3 ${this.ctx.theme.font};color:${c.accent};margin-bottom:12px}
      #anm-sponsored .anm-head::-webkit-details-marker{display:none}
      #anm-sponsored summary.anm-head::after{content:"▾";margin-left:2px;transition:transform .2s}
      #anm-sponsored:not([open]) summary.anm-head::after{transform:rotate(-90deg)}
      #anm-sponsored .anm-art{display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center}
      #anm-sponsored .anm-art img{height:28px;width:auto}
      #anm-sponsored .anm-art svg{width:22px;height:22px}
      #anm-sponsored .anm-body{opacity:.85}
    `;
  },

  retheme() {
    if (!document.getElementById('anm-sponsored')) return;
    this.injectStyle();
    this.updateLabel();
  }
};
