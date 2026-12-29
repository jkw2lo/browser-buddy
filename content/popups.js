// Pop-up handling: spots overlays that cover the page (newsletter modals, cookie walls,
// "turn off your ad blocker" nags, app banners), hides them and lists them in the side dock
// so you can bring one back if you actually wanted it. Also undoes the scroll lock they add.
// Many sites (Reddit is one) build theirs out of web components, whose insides ordinary page
// searches can't see, so everything here looks inside those too (the "inside web components" part).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Popups = {
  // Text that suggests an overlay is promotional / naggy rather than part of the site.
  NAG_TEXT: /subscribe|newsletter|sign up|sign in to (continue|read)|join (us|now|free)|cookie|consent|privacy (choices|settings)|we value your privacy|notifications|download (our|the) app|get the app|open in app|ad[\s-]?block|turn off|whitelist|allowlist|disable your|% off|discount|don.t miss|before you go|create (a )?(free )?account|register (now|for free)|limited time/i,
  // Frames that hold a video player.
  VIDEO_FRAME: /youtube|vimeo|dailymotion|jwplayer|jwplatform|brightcove|connatix|primis|anyclip|aniview|vidazoo|ex\.co|player/i,
  // Class/id/role hints that an element is a dialog or overlay.
  DIALOG_HINT: /modal|popup|pop-up|overlay|dialog|lightbox|interstitial|paywall|newsletter|subscribe|cookie|consent|gdpr|backdrop|takeover/i,

  // Questions a site can't go on without: where you're shopping from, your age, its terms. Never hidden.
  REGION_ASK: /\b(select|choose|change|confirm|pick|update|set|switch)\b.{0,50}\b(country|region|currency|language|location|shipping destination|store)\b|\b(ship(ping|s)?|deliver(y|ing|s)?) (to|destination|country|location)\b|\b(you('re| are)|you (seem|appear) to be) (visiting|browsing|shopping|located|in|from)\b/i,
  AGE_ASK: /\b(18|19|21)\s?(\+|or (over|older)|years)|\b(over|at least|under|are you) (18|19|21)\b|\bage (verification|gate|check|restricted)\b|\b(verify|confirm|enter) your (age|date of birth|birth ?date)\b|\blegal (drinking|smoking|purchasing) age\b/i,
  TERMS_ASK: /\b(accept|agree)\b.{0,60}\bterms\b|\bterms\b.{0,80}\b(accept|agree)\b/i,
  OFFER: /newsletter|subscribe|\binbox\b|% ?off|discount|sign up (for|to|and)|first order/i,

  // A box asking you to log in: has the words, and somewhere to do it.
  LOGIN_TEXT: /\b(log ?in|sign ?in|sign ?up|create (an |your )?(free )?account|register)\b/i,
  LOGIN_WAYS: /continue with (google|apple|facebook|email|phone|microsoft)|sign (in|up) with|forgot (your )?(password|username)/i,
  // Things you click that can fairly be answered with "log in first".
  LOGIN_ASK: /log ?in|sign ?(in|up)|register|account|subscribe|newsletter|\b(join|follow|vote|upvote|downvote|reply|save|award)\b/i,

  // "You're using an ad blocker": names one, and talks about you using it or turning it off.
  WALL_NAMES: /\bad[\s-]?block|\b(allow|enable|whitelist|allowlist) (the |our )?ads\b/i,
  WALL_ASKS: /\b(using|detected|noticed|disable|turn(ed)? (it |them )?off|pause|whitelist|allowlist|allow|enable|support(ing)?|keep reading|continue)\b/i,

  // Things you click to get the log-in box itself.
  LOGIN_CLICK: /^(log ?in|sign ?(in|up)|register)\b/i,

  // Sign-up boxes loaded in a frame from somewhere else: their words can't be read from here, so go
  // by the frame's address and name. Never one that takes a payment or checks you're human.
  NAG_FRAME: /newsletter|subscri|sign-?up|paywall|consent|attn\.tv|attentive|bounce(x|exchange)|wunderkind|klaviyo|justuno|privy|optinmonster|listrak|sailthru|tinypass|piano\.io|poool|sp_message|wisepops|getsitecontrol|digioh|getadmiral|ad-?block/i,
  KEEP_FRAME: /captcha|challenge|human|checkout|payment|paypal|stripe|3ds/i,
  // Things that do something when clicked (a click anywhere else is just a click on the page).
  CONTROL: 'a, button, input, select, textarea, label, summary, canvas, img, svg, video, iframe, [onclick], [contenteditable], [tabindex]:not([tabindex="-1"]), [role]:not([role="main"], [role="article"], [role="region"], [role="document"])',

  lastUserInput: 0,           // when you last used something on the page…
  lastIdleInput: 0,           // …or only scrolled with a key or clicked on plain text
  lastLabel: '',              // the words on the last button or link you clicked
  askedLogin: false,          // was the last thing you clicked a "Log in", "Join", "Upvote"…?
  lastHideAt: 0,
  handled: new WeakSet(),     // overlays we've already dealt with
  userAllowed: new WeakSet(), // overlays the user opened or brought back
  wallText: '',               // words of the ad-block message we last hid, to catch it coming back
  hiddenNow: [],              // overlays currently hidden by us (for scroll unlocking)
  scrollFix: null,
  lone: new WeakMap(),        // dark layers with nothing on top of them: when each was first seen

  start(ctx) {
    this.ctx = ctx;
    const markInput = (e) => {
      if (!e.isTrusted) return;
      this[this.isIdle(e) ? 'lastIdleInput' : 'lastUserInput'] = Date.now();
      this.noteClick(e.composedPath());
    };
    addEventListener('click', (e) => { if (e.isTrusted) this.openAsked(e.composedPath()); }, true);
    addEventListener('pointerdown', markInput, true);
    addEventListener('keydown', markInput, true);
    // On the click itself, not the press before it: the box (or its backdrop) would land on the button.
    addEventListener('click', (e) => { if (e.isTrusted && this.noteClick(e.composedPath())) this.releaseLogin(); }, true);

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
    const shallow = (n) => n === document.documentElement || n === document.body || n.parentElement === document.body ||
      (n.parentElement && n.parentElement.parentElement === document.body);
    new MutationObserver((records) => {
      if (this.wallText) this.catchWall(records);
      for (const r of records) {
        if (r.type === 'childList' ? [...r.addedNodes].some((n) => n.nodeType === 1) : shallow(r.target)) return schedule();
      }
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
    // Safety net for overlays revealed some other way, and a check as soon as a background tab is shown.
    setInterval(run, 3000);
    document.addEventListener('visibilitychange', run);
  },

  /* ---------- inside web components ---------- */

  // An element's shadow root, closed ones too (only extensions can open those).
  shadow(el) {
    try {
      if (typeof chrome !== 'undefined' && chrome.dom && chrome.dom.openOrClosedShadowRoot) return chrome.dom.openOrClosedShadowRoot(el);
    } catch (e) {}
    return el.shadowRoot || null;
  },

  // The parent as drawn on screen: a slotted element's slot, and out of a shadow root to its host.
  parent(n) {
    if (n.assignedSlot) return n.assignedSlot;
    return n.parentElement || (n.parentNode && n.parentNode.host) || null;
  },

  ours(el) {
    for (let n = el; n; n = this.parent(n)) if (/^anm-/.test(n.localName)) return true;
    return false;
  },

  // Everything drawn at a point, looking into each web component there.
  atPoint(x, y) {
    const out = new Set();
    const look = (root, depth) => {
      for (const el of root.elementsFromPoint(x, y)) {
        if (out.has(el)) continue;
        out.add(el);
        const inner = depth < 8 && !/^anm-/.test(el.localName) && this.shadow(el);
        if (inner) look(inner, depth + 1);
      }
    };
    look(document, 0);
    return out;
  },

  // The elements in `el` as drawn, web components included (up to `max`).
  inside(el, max = 1600) {
    const out = [];
    const walk = (n) => {
      if (out.length >= max) return;
      const root = this.shadow(n);
      const slotted = n.localName === 'slot' ? n.assignedElements() : [];
      for (const k of root ? root.children : slotted.length ? slotted : n.children) { out.push(k); walk(k); }
    };
    walk(el);
    return out;
  },

  visible: (n) => !n.checkVisibility || n.checkVisibility(),

  // innerText, plus the text inside web components (which innerText leaves out).
  textOf(el, nodes) {
    let t = (el.innerText || '').slice(0, 3000);
    for (const n of [el, ...nodes]) {
      if (t.length >= 3000) break;
      const root = this.shadow(n);
      if (root) for (const k of root.children) if (this.visible(k) && !/^(style|script|link|slot)$/.test(k.localName)) t += '\n' + (k.innerText || '');
    }
    for (const n of [el, ...nodes]) {
      if (n.localName !== 'iframe' || t.length >= 3000) continue;
      try { t += '\n' + (n.contentDocument.body.innerText || ''); } catch (e) {} // another site's frame
    }
    return t.slice(0, 3000);
  },

  isAdWall(text) {
    return text.length < 2500 && this.WALL_NAMES.test(text) && this.WALL_ASKS.test(text);
  },

  // "Powered by Admiral", the service behind many of these messages.
  WALL_LINK: 'a[href*="getadmiral.com"]',

  // Boxes with that link, however they're laid out: the outermost part that isn't the page itself.
  linkedWalls() {
    const out = [];
    if (/(^|\.)getadmiral\.com$/.test(location.hostname)) return out;
    for (const a of document.querySelectorAll(this.WALL_LINK)) {
      let box = null, over = false;
      for (let n = a; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        if (n.matches('main, header, footer, article') || n.getElementsByTagName('*').length > 300 || n.querySelector('main, header, article')) break;
        if (/fixed|absolute/.test(getComputedStyle(n).position)) over = true;
        box = n;
      }
      if (box && over) out.push(box);
    }
    return out;
  },

  squash: (t) => t.replace(/\s+/g, ''),

  // Some sites put their ad-block message straight back when it goes. Hide the copy before it's drawn.
  catchWall(records) {
    for (const rec of records) for (const n of rec.addedNodes) {
      if (n.nodeType !== 1 || this.handled.has(n) || this.ours(n) || n.getElementsByTagName('*').length > 300) continue;
      const t = n.textContent;
      // The same words, or another ad-block message laid over the page.
      if (this.squash(t) !== this.wallText && !(this.isAdWall(t) &&
          [n, ...n.querySelectorAll('*')].slice(0, 10).some((k) => getComputedStyle(k).position === 'fixed'))) continue;
      this.hiddenNow = this.hiddenNow.filter((el) => el.isConnected);
      this.hide(n, 'adwall');
      this.unlockScroll();
    }
  },

  // Input that can't have been asking for a pop-up: scrolling with a key, or clicking on plain text.
  isIdle(e) {
    const path = e.composedPath().filter((n) => n.matches);
    if (path.some((n) => n.matches(this.CONTROL))) return false;
    if (e.type === 'keydown') return /^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key);
    return e.button === 0 && !!path[0] && getComputedStyle(path[0]).cursor !== 'pointer';
  },

  isNagFrame(n) {
    if (n.localName !== 'iframe') return false;
    let src = n.src;
    try { const u = new URL(n.src); src = u.hostname + u.pathname; } catch (e) {}
    const about = `${src} ${n.id} ${n.className} ${n.name} ${n.title}`;
    return this.NAG_FRAME.test(about) && !this.KEEP_FRAME.test(about);
  },

  noteClick(path) {
    const hit = path.find((n) => n.matches && n.matches('a, button, input, [role="button"], [role="link"]'));
    // Short labels only, so a post titled "How do I join…" doesn't count.
    const label = hit ? (hit.getAttribute('aria-label') || hit.innerText || hit.value || '').trim() : '';
    this.lastLabel = hit && label.length <= 40 ? label : '';
    this.askedLogin = !!hit && ((label.length <= 40 && this.LOGIN_ASK.test(label)) || /\/(login|register|signup)\b/.test(hit.href || ''));
    return !!hit && label.length <= 40 && this.LOGIN_CLICK.test(label);
  },

  // You clicked "Log in": sites often reuse the very box that was hidden, so stop holding it back.
  releaseLogin() {
    const held = this.hiddenNow.filter((el) => el._anmKind === 'login' || el._anmKind === 'backdrop');
    if (!held.some((el) => el._anmKind === 'login')) return;
    held.forEach((el) => { el._anmDialogs = null; }); // the site opens its own dialog again
    this.restore(held[0], held.slice(1));
  },

  // A country, currency, age or terms question, with something to answer it with. (A newsletter box often
  // mentions terms or shipping in passing, and cookie boxes their terms: those are still pop-ups.)
  needsAnswer(nodes, text) {
    const has = (sel) => nodes.some((n) => n.matches(sel) && this.visible(n));
    if (text.length > 6000 || !has('button, select, a[href], input[type="button"], input[type="submit"], input[type="radio"], input[type="checkbox"], [role="button"]')) return false;
    if (this.OFFER.test(text) && has('input[type="email"], input[type="tel"], input[name*="email" i], input[placeholder*="email" i]')) return false;
    if (this.AGE_ASK.test(text)) return true;
    if (/cookie/i.test(text)) return has('select') && this.REGION_ASK.test(text);
    return this.REGION_ASK.test(text) || (this.TERMS_ASK.test(text) && !this.OFFER.test(text) && !has('input[type="password"], input[type="email"]'));
  },

  // You clicked something that opens a box we'd hidden earlier: that one you asked for.
  openAsked(path) {
    const by = path.find((n) => n.matches && n.matches('[data-target], [data-bs-target], [aria-controls], a[href^="#"]'));
    if (!by) return;
    const name = by.getAttribute('data-bs-target') || by.getAttribute('data-target') || by.getAttribute('aria-controls') || by.getAttribute('href');
    const el = this.hiddenNow.find((n) => n.id && n._anmKind !== 'adwall' && n._anmKind !== 'backdrop' && `#${n.id}` === `#${name.replace(/^#/, '')}`);
    if (el) this.restore(el);
  },

  // How much is written in a box, hidden or not.
  words(el) {
    let n = 0;
    for (const k of [el, ...this.inside(el)]) {
      if (/^(script|style|template|noscript)$/.test(k.localName)) continue;
      for (const c of k.childNodes) if (c.nodeType === 3) n += c.data.trim().length;
    }
    return n;
  },

  // Some boxes open empty and are filled in a moment later. One we hid while it was still empty gets judged
  // afresh once there's something in it: it may be asking which country you're in.
  lookAgain() {
    for (const el of [...this.hiddenNow]) {
      if (!el._anmEmpty || !el.isConnected || el._anmKind === 'adwall' || this.words(el) < 20) continue;
      const before = [...this.hiddenNow];
      this.restore(el);
      for (const n of before) if (!this.hiddenNow.includes(n)) this.userAllowed.delete(n);
    }
  },

  // A box we hid that the site has just opened again. Its own way of showing it (a style, or a class that
  // went away and came back) tells.
  reopened(el) {
    if (['adwall', 'backdrop', 'login', 'prompt', 'video', 'frame'].includes(el._anmKind)) return false;
    const style = el.style.getPropertyValue('display');
    if (style && style !== 'none') return true;
    if (el.className !== el._anmClass) { el._anmLeft = true; return false; }
    return !!el._anmLeft;
  },

  // Is there nothing at all in front of this dark layer? (A photo, a menu or a box you opened would be.)
  nothingAbove(layer) {
    const vw = innerWidth, vh = innerHeight;
    for (const x of [30, vw * 0.25, vw / 2, vw * 0.75, vw - 30]) for (const y of [20, vh * 0.25, vh / 2, vh * 0.75, vh - 20]) {
      const top = document.elementsFromPoint(x, y).find((n) => !this.ours(n));
      if (top === layer || layer.contains(top)) continue;
      // The site's own header can sit in front without being an answer to anything.
      let box = top;
      while (box && box !== document.body && getComputedStyle(box).position === 'static') box = box.parentElement;
      if (box && box.offsetHeight < 240 && (box.closest('header, nav, [role="banner"], [role="navigation"]') || box.querySelector('nav') || (box.offsetHeight < 90 && box.offsetWidth < 260))) continue;
      return false;
    }
    return true;
  },

  // A dark layer on its own. Usually its box is one we hid a moment before the layer appeared, or one that
  // never turned up. Either way nothing on the page can be clicked, so once that's clear, take it away.
  clearLone(layers, recentInput) {
    const now = Date.now(), ours = this.hiddenNow.some((n) => n.isConnected && n._anmKind !== 'backdrop');
    let cleared = false;
    for (const el of layers) {
      if (!this.nothingAbove(el)) { this.lone.delete(el); continue; }
      if (!this.lone.has(el)) this.lone.set(el, now);
      const wait = ours && !recentInput ? 0 : 2500; // a box you just asked for may still be on its way
      // A see-through layer is often there to close an open menu when you click away: only clear up after ourselves.
      const cs = getComputedStyle(el), rgb = cs.backgroundColor.match(/[\d.]+/g) || [];
      if (wait && (rgb.length > 3 ? +rgb[3] : 1) * cs.opacity < 0.05) continue;
      if (now - this.lone.get(el) >= wait) { this.hide(el, 'backdrop'); cleared = true; }
      else setTimeout(() => this.scan(), 2600);
    }
    if (cleared) this.unlockScroll();
  },

  isLoginWall(nodes, text) {
    // Never a page that's there for logging in: by its address, or because there's nothing else on it.
    if (/(^|[./_-])(log-?in|log-?on|sign-?in|sign-?up|register|accounts?|auth|oauth2?|sso|secure|identity|[a-z]*banking\d*)([./_-]|$)/i.test(location.hostname + location.pathname)) return false;
    if (!this.LOGIN_TEXT.test(text)) return false;
    if (!this.LOGIN_WAYS.test(text) && !nodes.some((n) => n.matches('input[type="password"], input[type="email"], input[autocomplete*="username"]') && this.visible(n))) return false;
    return (document.body.innerText || '').length - text.length > 400;
  },

  // Boxes fixed to the window, plus (in `floating`) ones laid over the page some other way.
  candidates(floating) {
    const found = new Set();
    const vw = innerWidth, vh = innerHeight;
    const points = [[vw / 2, vh / 2], [vw / 2, vh - 12], [16, vh - 12], [vw - 16, vh - 12],
      [vw - 40, vh / 2], [40, vh / 2], [vw / 2, vh / 4], [vw - 60, vh - 60], [60, vh - 60]];
    // Reddit also puts prompts in the top corners, under its header.
    if (ANM.Reddit.here()) points.push([vw - 60, 90], [vw / 2, 90], [60, 90]);
    // The nearest fixed box around each element met so far (or null), so shared parents are checked once.
    const known = new Map();
    for (const [x, y] of points) {
      for (const el of this.atPoint(x, y)) {
        const path = [], over = [];
        let fixed = null;
        for (let n = el; n && n !== document.body && n !== document.documentElement; n = this.parent(n)) {
          if (known.has(n)) { fixed = known.get(n); break; }
          path.push(n);
          const cs = getComputedStyle(n);
          if (cs.position === 'fixed') { fixed = n; break; }
          if (cs.position === 'absolute' && parseInt(cs.zIndex, 10) >= 10) over.push(n);
        }
        path.forEach((n) => known.set(n, fixed));
        if (fixed) found.add(fixed);
        else over.forEach((n) => floating.add(n));
      }
    }
    if (document.body) {
      for (const el of document.body.children) {
        if (getComputedStyle(el).position === 'fixed') found.add(el);
      }
    }
    return found;
  },

  // With wallOnly, the only thing it can be is an ad-block message.
  classify(el, wallOnly) {
    if (this.handled.has(el)) return null;
    if (this.userAllowed.has(el)) wallOnly = true;
    if (document.fullscreenElement || this.ours(el)) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
    const r = el.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    const area = (Math.min(r.right, vw) - Math.max(r.left, 0)) * (Math.min(r.bottom, vh) - Math.max(r.top, 0));
    if (r.width <= 0 || r.height <= 0 || area <= 0) return null;
    const ratio = area / (vw * vh);

    // Leave site navigation and anything that looks like the main app shell alone.
    if (el.matches('header, nav, [role="navigation"], [role="banner"]')) return null;
    if (el.getElementsByTagName('*').length > 1500) return null;
    const nodes = this.inside(el);
    if (nodes.length > 1500 || nodes.some((n) => n.matches('nav, [role="navigation"], main, [role="main"]'))) return null;

    const text = this.textOf(el, nodes);
    if (ratio >= 0.01 && (this.isAdWall(text) || nodes.some((n) => n.matches(this.WALL_LINK)))) return 'adwall';
    if (wallOnly) return null;
    if (ratio >= 0.01 && this.needsAnswer(nodes, text)) return null;
    const hints = (n) => `${n.localName.includes('-') || n.localName === 'dialog' ? n.localName : ''} ${n.id} ${typeof n.className === 'string' ? n.className : ''} ${n.getAttribute('role') || ''}` +
      (n.getAttribute('aria-modal') === 'true' ? ' dialog' : '');
    const hintSource = [el, ...nodes.filter((n) => n.matches('[class],[id],[role]')).slice(0, 12)].map(hints).join(' ');
    const looksLikeDialog = this.DIALOG_HINT.test(hintSource);
    const looksNaggy = this.NAG_TEXT.test(text);

    if (ratio >= 0.02 && cs.pointerEvents !== 'none' && text.trim().length < 200 &&
        [el, ...nodes].some((n) => this.isNagFrame(n) && n.offsetWidth * n.offsetHeight > area * 0.4)) return 'frame';

    // A big, (nearly) empty, see-through layer: the dimmed backdrop behind a modal.
    if (ratio > 0.85 && text.trim().length < 3 && !nodes.some((n) => n.matches('img, video, iframe, canvas, svg'))) {
      const bg = cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
      // Solid black at half opacity is as see-through as half-clear black.
      const alpha = (bg ? parseFloat(bg[1].split(',')[3] ?? '1') : 0) * parseFloat(cs.opacity);
      if (looksLikeDialog || (alpha > 0.05 && alpha < 0.98)) return 'backdrop';
      // An invisible one still catches every click, so it goes too once we've hidden the box it came with.
      if (alpha <= 0.05 && cs.pointerEvents !== 'none' && this.hiddenNow.some((n) => n.isConnected && n._anmKind !== 'backdrop')) return 'backdrop';
      return null;
    }
    if (ratio >= 0.05 && (this.isLoginWall(nodes, text) || ANM.Reddit.isLogin(el, nodes))) return 'login';
    if (ratio >= 0.005 && ANM.Reddit.isPrompt(el, nodes, text)) return 'prompt';
    if (ratio >= 0.2) return looksLikeDialog || looksNaggy ? 'modal' : null;
    if (r.bottom >= vh - 4 && r.width >= vw * 0.5 && looksNaggy) return 'banner';
    if (ratio >= 0.02 && looksNaggy) return 'slidein';
    // Auto-playing video players that pin themselves to a corner while you scroll.
    const nearEdge = r.left < 40 || r.right > vw - 40;
    if (ratio >= 0.02 && ratio < 0.2 && r.bottom > vh * 0.5 && nearEdge &&
        nodes.some((n) => n.localName === 'video' || (n.localName === 'iframe' && this.VIDEO_FRAME.test(n.src)))) {
      return 'video';
    }
    return null;
  },

  scan() {
    this.hiddenNow = this.hiddenNow.filter((el) => el.isConnected || el._anmKind === 'adwall');
    if (Date.now() - this.lastUserInput < 2500) for (const el of [...this.hiddenNow]) if (this.reopened(el)) this.restore(el);
    this.lookAgain();
    // Sites often re-apply their scroll lock a moment after showing the overlay.
    if (this.hiddenNow.length && Date.now() - this.lastHideAt < 8000) this.unlockScroll();
    // …or put back the overlay itself, by resetting its style.
    for (const el of this.hiddenNow) if (el.isConnected && getComputedStyle(el).display !== 'none') el.style.setProperty('display', 'none', 'important');
    // …or open it again: a hidden modal dialog would still block the whole page.
    this.hiddenNow.forEach((el) => this.closeDialog(el));
    const recentInput = Date.now() - this.lastUserInput < 1500;
    const recentIdle = Date.now() - this.lastIdleInput < 1500;
    const batch = [];
    const floating = new Set();
    const fixed = this.candidates(floating);
    this.linkedWalls().forEach((el) => floating.add(el));
    for (const el of new Set([...fixed, ...floating])) {
      if (batch.some((b) => b.el.contains(el))) continue; // goes with the box it's in
      const kind = this.classify(el, !fixed.has(el));
      if (!kind) continue;
      // Overlays that show up right after a click are probably something you asked for.
      // A log-in box isn't, unless you clicked something like "Log in" or "Join".
      // Nobody asks for an ad-block message.
      // Nor is a Reddit prompt, unless you clicked something to do with it (opening a post isn't).
      if (recentInput && kind === 'prompt' && !ANM.Reddit.PROMPT_ASK.test(this.lastLabel)) { batch.push({ el, kind }); continue; }
      if (recentInput && kind !== 'backdrop' && kind !== 'adwall' && (kind !== 'login' || this.askedLogin)) { this.userAllowed.add(el); continue; }
      // After a scroll key or a click on plain text, only keep boxes that aren't pushing something.
      if (recentIdle && kind === 'modal' && !this.NAG_TEXT.test(this.textOf(el, this.inside(el)))) { this.userAllowed.add(el); continue; }
      batch.push({ el, kind });
    }
    if (!batch.some((b) => b.kind !== 'backdrop')) { this.clearLone(batch.map((b) => b.el), recentInput); return; }

    const backdrops = batch.filter((b) => b.kind === 'backdrop').map((b) => b.el);
    const firmly = batch.some((b) => b.kind === 'adwall');
    backdrops.forEach((el) => this.hide(el, 'backdrop', firmly));
    for (const { el, kind } of batch) {
      if (kind === 'backdrop') continue;
      if (kind === 'adwall') this.wallText = this.squash(el.textContent);
      this.hide(el, kind);
      this.ctx.bump('popups');
      if (this.ctx.settings.popupMode === 'dock') {
        el._anmUndock = this.ctx.dock().add({
          kind: kind === 'video' ? 'Floating video' : kind === 'login' ? 'Log-in wall' : kind === 'prompt' ? 'Reddit prompt' : kind === 'adwall' ? 'Ad-block nag' : this.label(el),
          title: this.titleOf(el) || (kind === 'video' ? 'Auto-playing video in the corner' : ''),
          actions: [{ label: 'Show', primary: true, run: () => this.restore(el) }]
        });
      }
    }
    this.unlockScroll();
    // The dark layer behind it, or its lock on the page, can turn up a little later.
    for (const ms of [350, 900, 2000]) setTimeout(() => this.scan(), ms);
  },

  // Ad-block messages watch for their style being changed and change it back. A style inside a shadow
  // root of ours beats anything the page can set on the element, and its scripts can't reach in.
  hideFirmly(el) {
    try {
      const root = el.attachShadow({ mode: 'closed' });
      root.innerHTML = '<style>:host { display: none !important; }</style><slot></slot>';
      el._anmFirm = root.firstChild;
      return true;
    } catch (e) { return false; } // not every kind of element can have one
  },

  hide(el, kind, firmly = kind === 'adwall') {
    this.handled.add(el);
    el._anmKind = kind;
    this.lastHideAt = Date.now();
    el._anmPrevDisplay = [el.style.getPropertyValue('display'), el.style.getPropertyPriority('display')];
    el._anmClass = el.className;
    el._anmLeft = false;
    el._anmEmpty = this.words(el) < 20;
    el.setAttribute('data-anm-docked', '');
    el.querySelectorAll('video').forEach((v) => v.pause());
    if (!firmly || !this.hideFirmly(el)) el.style.setProperty('display', 'none', 'important');
    this.hiddenNow.push(el);
    this.closeDialog(el);
  },

  // While a <dialog> is open as a modal the rest of the page can't be clicked, even if it's hidden. The
  // dialog can be the box itself, around it, or inside it.
  closeDialog(el) {
    if (el._anmKind === 'backdrop' && el.localName !== 'dialog') return;
    const open = (n) => n.localName === 'dialog' && n.matches(':modal');
    const found = this.inside(el).filter(open);
    for (let n = el; n; n = this.parent(n)) if (open(n)) found.push(n);
    for (const n of found) {
      el._anmDialogs = [...new Set([...(el._anmDialogs || []), n])];
      n.close();
    }
  },

  // `layers`: the dark layers to bring back with it (all we've hidden, unless told).
  restore(el, layers) {
    if (el._anmKind === 'adwall') {
      this.wallText = '';
      // The site may have swapped in a new copy since: bring back that one.
      if (!el.isConnected) el = this.hiddenNow.find((n) => n.isConnected && n._anmKind === 'adwall') || el;
    }
    if (el._anmUndock) { el._anmUndock(); el._anmUndock = null; }
    const siteStyle = el._anmKind !== 'adwall' && el.style.getPropertyValue('display');
    if (siteStyle && siteStyle !== 'none') el._anmPrevDisplay = [siteStyle, '']; // the site has opened it again itself
    const others = this.hiddenNow.some((n) => n !== el && n.isConnected && n._anmKind !== 'backdrop');
    for (const n of [el, ...(layers || this.hiddenNow.filter((x) => x._anmKind === 'backdrop' && x !== el))]) {
      if (n._anmFirm) n._anmFirm.remove();
      const [value, priority] = n._anmPrevDisplay || ['', ''];
      if (value) n.style.setProperty('display', value, priority);
      else n.style.removeProperty('display');
      n.removeAttribute('data-anm-docked');
      for (const d of n._anmDialogs || []) if (d.isConnected && !d.open && !d.closest('[data-anm-docked]')) d.showModal();
      n._anmDialogs = null;
      if (n._anmKind !== 'adwall') this.handled.delete(n);
      this.userAllowed.add(n);
      this.hiddenNow = this.hiddenNow.filter((x) => x !== n);
    }
    // Part of the same pop-up, hidden separately (a dialog and the box inside it): bring back all of it.
    const part = this.hiddenNow.find((n) => n._anmKind !== 'adwall' && (n.contains(el) || el.contains(n)));
    if (part) return this.restore(part, layers);
    if (!others) this.relockScroll();
  },

  // Overlays usually freeze scrolling via overflow:hidden (or position:fixed) on <html>/<body>.
  unlockScroll() {
    const html = document.documentElement, body = document.body;
    if (!body) return;
    const fix = this.scrollFix || { fixedTop: null };
    for (const n of [html, body]) {
      const cs = getComputedStyle(n);
      if (cs.overflowY === 'hidden' || cs.overflow === 'hidden') n.style.setProperty('overflow', 'auto', 'important');
      if (cs.pointerEvents === 'none') n.style.setProperty('pointer-events', 'auto', 'important');
    }
    // Some switch off everything but their box. Only the main part of the page, not menus kept off to the side.
    for (const n of document.querySelectorAll('[inert]')) {
      if (this.ours(n) || this.hiddenNow.some((h) => h === n || h.contains(n))) continue;
      const r = n.getBoundingClientRect();
      if (!(n.parentElement === body || n.matches('main') || n.querySelector('main')) || r.width < innerWidth * 0.5 || r.height < innerHeight * 0.3) continue;
      n.removeAttribute('inert');
      fix.inert = [...(fix.inert || []), n];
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
      if (n.style.getPropertyPriority('pointer-events') === 'important') n.style.removeProperty('pointer-events');
    }
    for (const n of this.scrollFix.inert || []) n.setAttribute('inert', '');
    if (this.scrollFix.fixedTop !== null) document.body.style.removeProperty('position');
    this.scrollFix = null;
  },

  label(el) {
    const t = (el.innerText || '').slice(0, 3000);
    if (/cookie|consent|gdpr|privacy/i.test(t)) return 'Cookie banner';
    if (/ad[\s-]?block|whitelist|allowlist|disable your/i.test(t)) return 'Ad-block nag';
    if (/newsletter|subscribe|sign up|inbox/i.test(t)) return 'Newsletter pop-up';
    if (/notification/i.test(t)) return 'Notification prompt';
    if (/\bapp\b/i.test(t)) return 'App promo';
    if (/% off|discount|deal|sale/i.test(t)) return 'Promo pop-up';
    return 'Pop-up';
  },

  titleOf(el) {
    const heading = this.inside(el).find((n) => n.matches('h1, h2, h3, h4, [role="heading"]'));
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
