// Pop-up handling: spots overlays that cover the page (newsletter modals, cookie walls,
// "turn off your ad blocker" nags, app banners), hides them and lists them in the side dock
// so you can bring one back if you actually wanted it. Also undoes the scroll lock they add.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Popups = {
  // Text that suggests an overlay is promotional / naggy rather than part of the site.
  NAG_TEXT: /subscribe|newsletter|sign up|sign in to (continue|read)|join (us|now|free)|cookie|consent|privacy (choices|settings)|we value your privacy|notifications|download (our|the) app|get the app|open in app|ad ?block|turn off|whitelist|allowlist|disable your|% off|discount|don.t miss|before you go|create (a )?(free )?account|register (now|for free)|limited time/i,
  // Class/id/role hints that an element is a dialog or overlay.
  VIDEO_FRAME: /youtube|vimeo|dailymotion|jwplayer|jwplatform|brightcove|connatix|primis|anyclip|aniview|vidazoo|ex\.co|player/i,
  DIALOG_HINT: /modal|popup|pop-up|overlay|dialog|lightbox|interstitial|paywall|newsletter|subscribe|cookie|consent|gdpr|backdrop|takeover/i,

  lastUserInput: 0,
  lastHideAt: 0,
  handled: new WeakSet(),     // overlays we've already dealt with
  userAllowed: new WeakSet(), // overlays the user opened or brought back
  hiddenNow: [],              // overlays currently hidden by us (for scroll unlocking)
  scrollFix: null,

  start(ctx) {
    this.ctx = ctx;
    const markInput = (e) => { if (e.isTrusted) this.lastUserInput = Date.now(); };
    addEventListener('pointerdown', markInput, true);
    addEventListener('keydown', markInput, true);

    // window.open calls cancelled by page-guard.js
    addEventListener('message', (e) => {
      if (e.source !== window || !e.data || e.data.__anm !== 'blocked-open') return;
      this.onBlockedWindow(e.data.url);
    });

    const run = () => ANM.whenIdle(() => this.scan());
    run();
    let timer = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; run(); }, 400);
    };
    // Pop-ups are almost always added near the top of the page (often straight onto <body>) or
    // shown by changing a class/style on such an element. Ignore the constant churn deeper down.
    const html = document.documentElement;
    const shallow = (n) => n === html || n === document.body || n.parentElement === document.body ||
      (n.parentElement && n.parentElement.parentElement === document.body);
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'childList' ? [...r.addedNodes].some((n) => n.nodeType === 1) : shallow(r.target)) return schedule();
      }
    }).observe(html, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
    // Safety net for overlays revealed some other way, and a check as soon as a background tab is shown.
    setInterval(run, 3000);
    document.addEventListener('visibilitychange', run);
  },

  candidates() {
    const found = new Set();
    const vw = innerWidth, vh = innerHeight;
    const points = [[vw / 2, vh / 2], [vw / 2, vh - 12], [16, vh - 12], [vw - 16, vh - 12],
      [vw - 40, vh / 2], [40, vh / 2], [vw / 2, vh / 4]];
    for (const [x, y] of points) {
      for (const el of document.elementsFromPoint(x, y)) {
        const fixed = this.fixedAncestor(el);
        if (fixed) found.add(fixed);
      }
    }
    if (document.body) {
      for (const el of document.body.children) {
        if (getComputedStyle(el).position === 'fixed') found.add(el);
      }
    }
    return found;
  },

  fixedAncestor(el) {
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (getComputedStyle(n).position === 'fixed') return n;
    }
    return null;
  },

  classify(el) {
    if (this.handled.has(el) || this.userAllowed.has(el)) return null;
    if (el.closest('anm-dock, anm-spot') || document.fullscreenElement) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
    const r = el.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    const area = (Math.min(r.right, vw) - Math.max(r.left, 0)) * (Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (r.width <= 0 || r.height <= 0 || area <= 0) return null;
    const ratio = area / (vw * vh);

    // Leave site navigation and anything that looks like the main app shell alone.
    if (el.matches('header, nav, [role="navigation"], [role="banner"]') || el.querySelector('nav, [role="navigation"], main, [role="main"]')) return null;
    if (el.getElementsByTagName('*').length > 1500) return null;

    const text = (el.innerText || '').slice(0, 3000);
    const hints = (n) => `${n.id} ${typeof n.className === 'string' ? n.className : ''} ${n.getAttribute('role') || ''}` +
      (n.getAttribute('aria-modal') === 'true' ? ' dialog' : '');
    const hintSource = [el, ...[...el.querySelectorAll('[class],[id],[role]')].slice(0, 12)].map(hints).join(' ');
    const looksLikeDialog = this.DIALOG_HINT.test(hintSource);
    const looksNaggy = this.NAG_TEXT.test(text);

    // A big, (nearly) empty, see-through layer: the dimmed backdrop behind a modal.
    if (ratio > 0.85 && text.trim().length < 3 && !el.querySelector('img, video, iframe, canvas, svg')) {
      const bg = cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
      const alpha = bg ? parseFloat(bg[1].split(',')[3] ?? '1') : 0;
      if (looksLikeDialog || (alpha > 0.05 && alpha < 0.98)) return 'backdrop';
      return null;
    }
    if (ratio >= 0.2) return looksLikeDialog || looksNaggy ? 'modal' : null;
    if (r.bottom >= vh - 4 && r.width >= vw * 0.5 && looksNaggy) return 'banner';
    if (ratio >= 0.02 && looksNaggy) return 'slidein';
    // Auto-playing video players that pin themselves to a corner while you scroll.
    const nearEdge = r.left < 40 || r.right > vw - 40;
    if (ratio >= 0.02 && ratio < 0.2 && r.bottom > vh * 0.5 && nearEdge &&
        (el.querySelector('video') || [...el.querySelectorAll('iframe')].some((f) => this.VIDEO_FRAME.test(f.src)))) {
      return 'video';
    }
    return null;
  },

  scan() {
    // Sites often re-apply their scroll lock a moment after showing the overlay.
    if (this.hiddenNow.length && Date.now() - this.lastHideAt < 8000) this.unlockScroll();
    const recentInput = Date.now() - this.lastUserInput < 1500;
    const batch = [];
    for (const el of this.candidates()) {
      const kind = this.classify(el);
      if (!kind) continue;
      // Overlays that show up right after a click are probably something you asked for.
      if (recentInput && kind !== 'backdrop') { this.userAllowed.add(el); continue; }
      batch.push({ el, kind });
    }
    if (!batch.some((b) => b.kind !== 'backdrop')) return; // never hide a lone backdrop

    const backdrops = batch.filter((b) => b.kind === 'backdrop').map((b) => b.el);
    backdrops.forEach((el) => this.hide(el));
    for (const { el, kind } of batch) {
      if (kind === 'backdrop') continue;
      this.hide(el);
      this.ctx.bump('popups');
      if (this.ctx.settings.popupMode === 'dock') {
        this.ctx.dock().add({
          kind: kind === 'video' ? 'Floating video' : this.label(el),
          title: this.titleOf(el) || (kind === 'video' ? 'Auto-playing video in the corner' : ''),
          actions: [{ label: 'Show', primary: true, run: () => this.restore(el, backdrops) }]
        });
      }
    }
    this.unlockScroll();
  },

  hide(el) {
    this.handled.add(el);
    this.lastHideAt = Date.now();
    el._anmPrevDisplay = [el.style.getPropertyValue('display'), el.style.getPropertyPriority('display')];
    el.setAttribute('data-anm-docked', '');
    el.querySelectorAll('video').forEach((v) => v.pause());
    el.style.setProperty('display', 'none', 'important');
    this.hiddenNow.push(el);
  },

  restore(el, backdrops) {
    for (const n of [el, ...backdrops]) {
      const [value, priority] = n._anmPrevDisplay || ['', ''];
      if (value) n.style.setProperty('display', value, priority);
      else n.style.removeProperty('display');
      n.removeAttribute('data-anm-docked');
      this.userAllowed.add(n);
      this.hiddenNow = this.hiddenNow.filter((x) => x !== n);
    }
    if (!this.hiddenNow.length) this.relockScroll();
  },

  // Overlays usually freeze scrolling via overflow:hidden (or position:fixed) on <html>/<body>.
  unlockScroll() {
    const html = document.documentElement, body = document.body;
    if (!body) return;
    const fix = this.scrollFix || { overflow: false, fixedTop: null };
    for (const n of [html, body]) {
      const cs = getComputedStyle(n);
      if (cs.overflowY === 'hidden' || cs.overflow === 'hidden') {
        n.style.setProperty('overflow', 'auto', 'important');
        fix.overflow = true;
      }
    }
    if (getComputedStyle(body).position === 'fixed') {
      const top = parseInt(body.style.top || '0', 10) || 0;
      body.style.setProperty('position', 'static', 'important');
      fix.fixedTop = top;
      window.scrollTo(0, -top);
    }
    this.scrollFix = fix;
  },

  relockScroll() {
    if (!this.scrollFix) return;
    for (const n of [document.documentElement, document.body]) {
      if (n.style.getPropertyPriority('overflow') === 'important') n.style.removeProperty('overflow');
    }
    if (this.scrollFix.fixedTop !== null) document.body.style.removeProperty('position');
    this.scrollFix = null;
  },

  label(el) {
    const t = (el.innerText || '').slice(0, 3000);
    if (/cookie|consent|gdpr|privacy/i.test(t)) return 'Cookie banner';
    if (/ad ?block|whitelist|allowlist|disable your/i.test(t)) return 'Ad-block nag';
    if (/newsletter|subscribe|sign up|inbox/i.test(t)) return 'Newsletter pop-up';
    if (/notification/i.test(t)) return 'Notification prompt';
    if (/\bapp\b/i.test(t)) return 'App promo';
    if (/% off|discount|deal|sale/i.test(t)) return 'Promo pop-up';
    return 'Pop-up';
  },

  titleOf(el) {
    const heading = el.querySelector('h1, h2, h3, h4, [role="heading"]');
    let t = (heading && heading.innerText) || el.getAttribute('aria-label') || el.innerText || '';
    t = t.split('\n').map((s) => s.trim()).find(Boolean) || '';
    return t.length > 90 ? t.slice(0, 88) + '…' : t;
  },

  onBlockedWindow(url) {
    this.ctx.bump('popups');
    if (this.ctx.settings.popupMode !== 'dock' || !/^https?:/.test(url)) return;
    let host = url;
    try { host = new URL(url).hostname; } catch (e) {}
    this.ctx.dock().add({
      kind: 'New window',
      title: `${location.hostname} tried to open ${host}`,
      actions: [{ label: 'Open in tab', primary: true, run: () => this.ctx.openTab(url) }]
    });
  }
};
