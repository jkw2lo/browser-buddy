// YouTube Focus: with it on, youtube.com's home page (and its search results page) are covered by a
// calm screen, so looking for something to put on doesn't turn into scrolling.
//  - Search: a plain search bar, no suggestions; results come a few at a time ("show others"),
//    with a cap on how many sets one search gets.
//  - Roulette: 1–6 random picks from your home feed (or your calm-mode topics), a big "Hit me"
//    button for new ones, and only so many spins an hour. The picks stay put across reloads, so
//    reloading the page isn't a free spin.
//  - Saved: videos you starred ☆, with "Play all" / "Shuffle" as a temporary YouTube playlist.
//  - Watch later: two separate lists. "In Focus" is Browser Buddy's own (the clock button on any card or
//    above a video), kept on this computer; "On YouTube" is your account's list, only ever read.
//  - Every card has a small ⊘ to never see that channel again (here and on regular YouTube).
// Extra focus (One thing, My list only, Timed session) is in yt-strict.js, mixed in at the end of this file.
// It can have its own look (Settings → YouTube Focus → Look), separate from Browser Buddy's theme.
// Video pages: by default a "clean player" (just the video on a calm page). The space left of it goes back
// to Focus, and the space right of it opens YouTube's own comments beside the video. Pointing at the top
// shows the title, channel, 🕒, ☆ and ⊘. Otherwise "Up next" and end-of-video suggestions are hidden (optional).
// When a video ends, a 10-second ring counts down and then goes back to Focus search (unless a
// playlist you started has more to play).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YTFocus = {
  HOUR: 3600e3,
  ROULETTE_KEY: 'ytRoulette',
  OPEN_KEY: 'anm-focus-open',      // sessionStorage: which tab to open on the way back (after a video ends)
  END_SECONDS: 10,
  SAVED_KEY: 'ytSaved',           // chrome.storage.local: your starred videos
  LATER_KEY: 'ytLater',           // chrome.storage.local: Focus's own Watch later list
  PAST_KEY: 'ytPast',             // chrome.storage.local: ids of videos you've watched or skipped past
  RECENT_KEY: 'ytRecent',         // chrome.storage.local: the last few videos you watched (the Watched tab)
  RECENT_MAX: 4,                  // one row
  HIT_TIP_WAIT: 5000,             // rest on "Hit me" this long and a note says what it does
  WATCHED_SECONDS: 30,            // played this long (or to the end) counts as watched
  // YouTube's red "you've watched this" line on a thumbnail (its older and newer tiles).
  WATCHED_MARK: 'ytd-thumbnail-overlay-resume-playback-renderer, yt-thumbnail-overlay-progress-bar-view-model, [class*="ThumbnailOverlayProgressBar"]',
  SEARCH_KEY: 'anm-focus-search', // sessionStorage: the last search, so Back from a video returns to it
  HINT_KEY: 'anm-yt-focus',       // localStorage: lets the next page load cover the home page right away
  PLAYER_HINT_KEY: 'anm-yt-focus-player', // …and lay out a video page as the clean player right away

  /* ---------- start-up and routing ---------- */

  // Runs as soon as the script loads (document_start), before settings are read: if Focus was on last
  // time, cover the page now so YouTube's home feed never flashes up.
  early() {
    if (!this.isYouTube() || window.top !== window) return;
    let hint = null;
    try { hint = localStorage.getItem(this.HINT_KEY); } catch (e) {}
    this.injectStyle();
    if (hint === 'on' && this.pageFor(location.pathname)) document.documentElement.setAttribute('data-anm-focus', 'early');
    let playerHint = null;
    try { playerHint = JSON.parse(localStorage.getItem(this.PLAYER_HINT_KEY) || 'null'); } catch (e) {}
    if (playerHint && playerHint.bg) document.documentElement.style.setProperty('--anm-fp-bg', playerHint.bg);
    if (playerHint && playerHint.ink) document.documentElement.style.setProperty('--anm-fp-ink', playerHint.ink);
    if (hint === 'on' && playerHint && playerHint.on && this.isWatchPage()) {
      if (playerHint.gutter) document.documentElement.style.setProperty('--anm-fp-gutter', playerHint.gutter);
      if (playerHint.quiet) document.documentElement.setAttribute('data-anm-no-comments', '');
      document.documentElement.setAttribute('data-anm-focus-player', '');
      // Never leave the page hidden, whatever happens.
      setTimeout(() => document.documentElement.setAttribute('data-anm-fp-ready', ''), 6000);
    }
    // YouTube's keyboard shortcuts ("/" jumps to its search box, k / space play…) listen on the
    // document. Keys typed into the Focus screen stop here, before YouTube sees them. This listener
    // is added before YouTube's own, so it runs first; typing itself isn't affected.
    for (const type of ['keydown', 'keypress', 'keyup']) {
      window.addEventListener(type, (e) => {
        if (this.host && e.target === this.host && this.visible) {
          e.stopImmediatePropagation();
          this.holdKey(e, this.root);
          if (e.type === 'keydown' && e.key === 'Escape' && this.mode === 'search') this.clearSearch();
        }
        if (e.type === 'keydown' && e.key === 'Escape') this.escapeComments(e);
        if (this.bar && e.target === this.bar && this.barShown) e.stopImmediatePropagation();
        if (this.endHost && this.endTimer) {
          if (e.type === 'keydown' && e.key === 'Escape') this.cancelEndRing();
          if (e.target === this.endHost) e.stopImmediatePropagation();
        }
      }, true);
    }
  },

  isYouTube() {
    return ANM.DEV_FORCE_YOUTUBE || /(^|\.)youtube\.com$/.test(location.hostname);
  },

  pageFor(path) {
    if (ANM.DEV_FOCUS_PAGE) return ANM.DEV_FOCUS_PAGE === 'watch' ? null : ANM.DEV_FOCUS_PAGE; // dev/yt-focus-test.html
    if (path === '/' || path === '') return 'home';
    if (path === '/results') return 'results';
    if (this.coversBrowsing(path)) return 'browse'; // only with Extra focus on
    return null;
  },

  isWatchPage() {
    return ANM.DEV_FOCUS_PAGE ? ANM.DEV_FOCUS_PAGE === 'watch' : location.pathname === '/watch';
  },

  start(settings) {
    if (!this.isYouTube() || window.top !== window || this.started) return;
    this.started = true;
    this.settings = settings;
    this.search = this.restoreSearch();
    this.peek = false;
    this.saved = [];
    this.mine = [];
    this.readLocal(this.LATER_KEY, []).then((list) => { this.mine = list; this.refreshMine(); });
    this.recent = [];
    this.readLocal(this.RECENT_KEY, []).then((list) => { this.recent = list; this.refreshRecent(); });
    this.loadSaved().then((list) => { this.saved = list; this.refreshSaved(); });
    if (ANM.hasChromeStorage) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[this.SAVED_KEY]) { this.saved = changes[this.SAVED_KEY].newValue || []; this.refreshSaved(); }
        if (area === 'local' && changes[this.RECENT_KEY]) { this.recent = changes[this.RECENT_KEY].newValue || []; this.refreshRecent(); }
        if (area === 'local' && changes[this.LATER_KEY]) { this.mine = changes[this.LATER_KEY].newValue || []; this.refreshMine(); }
        if (area === 'local' && changes[this.PAST_KEY]) this.replaceWatched(changes[this.PAST_KEY].newValue || []);
      });
    }
    // Back from a video to a page the browser kept as it was: swap out the pick you just watched.
    window.addEventListener('pageshow', (e) => { if (e.persisted) this.loadPast().then((ids) => this.replaceWatched(ids)); });
    this.route();
    this.startStrict();
    window.addEventListener('yt-navigate-finish', () => this.route());
    window.addEventListener('popstate', () => setTimeout(() => this.route(), 0));
    // Autoplay moving on to the next video updates the page's data; keep the bar's title in step.
    window.addEventListener('yt-page-data-updated', () => { if (this.barShown) this.updateBar(); });
    this.watchEnds();
    this.watchStart();
    this.watchPlays();
    // Fullscreen is YouTube's own: the clean-player layout steps aside while it's on.
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => this.routePlayer());
    ANM.onSettingsChanged((next) => this.onSettings(next));
  },

  onSettings(next) {
    const before = this.settings;
    this.settings = next;
    const looks = before.theme !== next.theme || before.ytFocusTheme !== next.ytFocusTheme || before.ytPageBg !== next.ytPageBg || before.ytCommentInk !== next.ytCommentInk ||
      before.ytTextSize !== next.ytTextSize || before.ytCommentSize !== next.ytCommentSize;
    if (looks && this.root) this.applyTheme();
    if (this.root) ANM.applyCardLook(this.wrap, next);
    if (this.reelRun) this.reelRun.playbackRate = ANM.sizeOf(ANM.COMMENT_SPEEDS, next.ytCommentSpeed)[2];
    if (looks && this.bar) this.applyBarTheme();
    if (this.bar && before.ytBarStay !== next.ytBarStay) { this.bar.classList.remove('open'); this.setTucked(false); this.startTuckTimer(); }
    if (this.root && JSON.stringify(ANM.focusChips(before)) !== JSON.stringify(ANM.focusChips(next))) this.renderChips();
    // "Uploaded" changed in settings (or another tab): the search on screen follows it.
    if (before.ytFocusUploaded !== next.ytFocusUploaded) this.applyWhen(ANM.focusUploaded(next.ytFocusUploaded).id);
    if (before.ytFocusMode !== next.ytFocusMode || before.ytStrict !== next.ytStrict) this.peek = false;
    this.route({ settingsChanged: true, before });
    if (this.bar && before.ytCommentStyle !== next.ytCommentStyle) this.placeSides(); // the other margin opens them now
  },

  route(opts = {}) {
    const s = this.settings, html = document.documentElement;
    html.toggleAttribute('data-anm-focus-watch', !!(s.ytFocusOn && (s.ytFocusHideWatchRecs || s.ytFocusCleanPlayer || this.strictKind())));
    html.toggleAttribute('data-anm-no-comments', !!(s.ytFocusOn && !s.ytFocusComments));
    try {
      localStorage.setItem(this.HINT_KEY, s.ytFocusOn ? 'on' : 'off');
      localStorage.setItem(this.STRICT_HINT_KEY, this.strictKind() ? 'on' : 'off');
    } catch (e) {}
    this.routePlayer();
    if (this.strictKind() && !this.strict) return; // still reading where you left off; startStrict() comes back here
    this.lastGate = this.strictGate();
    let page = s.ytFocusOn ? this.pageFor(location.pathname) : null;
    if (!page && this.lastGate && this.isWatchPage()) page = 'watch';
    this.setCovering(!this.peek && (page === 'watch' || page === 'browse'));
    this.paintStrict();
    if (!page) { this.hide(); return; }
    if (this.peek) { this.hide(true); return; }
    this.show(page, opts);
  },

  /* ---------- the clean player (video pages) ---------- */

  // Video pages while Focus is on: only YouTube's own player, framed on a calm page in your theme,
  // with a slim bar above it. It's YouTube's real player (not an embed), so every video plays,
  // including ones that block embedding (lots of music), mixes, live streams, and Premium.
  routePlayer() {
    const s = this.settings, html = document.documentElement;
    const watch = this.isWatchPage();
    if (!watch) this.fullPage = false; // "Full page" lasts until you leave video pages
    const video = watch ? new URLSearchParams(location.search).get('v') || '' : '';
    if (video !== this.commentsVideo) { this.commentsVideo = video; this.commentsOpen = false; } // each video starts calm
    if (this.strictKind() && !this.peek) this.fullPage = false;
    const want = !!(s.ytFocusOn && (s.ytFocusCleanPlayer || (this.strictKind() && !this.peek)));
    const bg = this.pageColour(), ink = ANM.themeOn(ANM.focusTheme(s), bg).colors.muted, gutter = this.chatStyle() === 'ticker' ? 'max(120px, 10vw)' : 'max(180px, 13.6vw)';
    try { localStorage.setItem(this.PLAYER_HINT_KEY, JSON.stringify({ on: want, bg, ink, gutter, quiet: !!(s.ytFocusOn && !s.ytFocusComments) })); } catch (e) {}
    const fullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const on = want && watch && !this.fullPage && !fullscreen;
    const was = html.hasAttribute('data-anm-focus-player');
    if (!s.ytFocusComments) this.commentsOpen = false;
    if (on && this.wasWatch === false) html.removeAttribute('data-anm-fp-ready'); // came here without a page load: cover the rearranging too
    this.wasWatch = watch;
    html.toggleAttribute('data-anm-focus-player', on);
    this.pageBg = ''; // looked at again below, now that the colours are set
    this.layoutComments(on);
    if (on) { html.style.setProperty('--anm-fp-bg', bg); html.style.setProperty('--anm-fp-ink', ink); this.whenPlayerReady(); }
    else html.setAttribute('data-anm-fp-ready', ''); // nothing to wait for (and never hide the page)
    // Room for the comments, the same at every text size and there from the start, so opening them moves nothing.
    const wider = html.style.getPropertyValue('--anm-fp-gutter') !== gutter;
    if (wider) html.style.setProperty('--anm-fp-gutter', gutter);
    // The player sizes itself on window resize; nudge it after the layout changes.
    if (was !== on || (on && wider)) [60, 400].forEach((ms) => setTimeout(() => window.dispatchEvent(new Event('resize')), ms));
    if (want && watch && !fullscreen) this.showBar();
    else this.hideBar();
  },

  // Opening the comments: YouTube's own section is put to work out of sight (it does the loading), and
  // content/yt-comments.js draws them in the margin. The video doesn't move, except in a narrow window.
  layoutComments(playerOn) {
    const html = document.documentElement, open = !!(playerOn && this.commentsOpen);
    const host = open ? this.commentsHost() : null;
    if (this.chatEl && this.chatEl !== host) {
      this.chatEl.removeAttribute('data-anm-chat');
      this.chatEl.removeAttribute('inert');
      const p = this.chatEl.closest(this.COMMENTS_PANEL);
      if (p) p.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN');
    }
    this.chatEl = host;
    const panel = host && host.closest(this.COMMENTS_PANEL);
    if (host) { host.setAttribute('data-anm-chat', ''); host.setAttribute('inert', ''); }
    if (panel) panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED'); // YouTube loads the comments when it opens
    if (open) html.setAttribute('data-anm-fp-comments', panel ? 'panel' : ''); else html.removeAttribute('data-anm-fp-comments');
    const low = open && window.innerWidth <= 900 && this.chatStyle() !== 'ticker', was = html.hasAttribute('data-anm-fp-low');
    html.toggleAttribute('data-anm-fp-low', low);
    if (was !== low) [60, 400].forEach((ms) => setTimeout(() => window.dispatchEvent(new Event('resize')), ms));
    if (!this.barRoot) return;
    if (host) { this.startChat(); this.paintComments(); } else this.stopChat();
  },

  toggleComments(open = !this.commentsOpen) {
    if (open && !this.commentsHost()) { // nothing to open (some live streams, comments turned off): say so for a moment
      const hint = this.barRoot.querySelector('.chat .hint');
      hint.textContent = 'No comments';
      clearTimeout(this.noChat);
      this.noChat = setTimeout(() => { hint.textContent = 'Comments'; }, 2500);
      return;
    }
    this.commentsOpen = open;
    this.routePlayer();
    if (this.bar) this.updateBar();
  },

  // The comments' colours: readable on whatever the page's background really is, or your own text colour.
  paintComments() {
    if (!this.talk) return;
    const c = this.screenTheme().colors;
    this.talk.style.setProperty('--tk-ink', c.ink);
    this.talk.style.setProperty('--tk-muted', c.muted);
  },

  // The look, on the background that's actually on screen. It should be the look's own, but YouTube (dark
  // mode, tests of new layouts) or another extension can put a different one there, and dark text on
  // a dark page can't be read.
  screenTheme() {
    const look = ANM.focusTheme(this.settings), bg = this.pageBg || this.pageColour(), theme = ANM.themeOn(look, bg), own = this.settings.ytCommentInk;
    // Your own text colour, unless it was picked for another background and can't be read on this one.
    if (!ANM.isHex(own) || (bg !== look.colors.bg.toLowerCase() && ANM.contrast(own, bg) < 3)) return theme;
    return { ...theme, colors: { ...theme.colors, ink: own, muted: ANM.mixHex(own, bg, 0.3) } };
  },

  // The look for the Focus pages, dark when YouTube is.
  pageTheme() { return ANM.themeOn(ANM.focusTheme(this.settings), this.pageColour()); },

  // The colour of Focus pages and behind a video: the look's, or your own. With YouTube in dark mode, a light look turns dark.
  pageColour() {
    const theme = ANM.focusTheme(this.settings);
    const dark = document.documentElement.hasAttribute('dark') && !ANM.isHex(this.settings.ytPageBg) && !ANM.isDarkTheme(theme);
    return (dark ? '#0f0f0f' : theme.colors.bg).toLowerCase();
  },

  // Looks at what's painted beside the video. Anything of YouTube's covering the page there is made
  // see-through (while the clean player is on), then the colour that's left is remembered.
  readPage() {
    const html = document.documentElement;
    if (!document.body || !html.hasAttribute('data-anm-focus-player')) return; // (this first runs before the page has a body)
    const solid = (el) => {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      return m && (m.length < 4 || +m[3] > 0.5) ? '#' + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, '0')).join('') : '';
    };
    if (html.style.getPropertyValue('--anm-fp-bg') !== this.pageColour()) html.style.setProperty('--anm-fp-bg', this.pageColour()); // YouTube went dark or light
    const root = [html, document.body];
    for (const [x, y] of [[6, 30], [6, window.innerHeight - 30]]) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (root.includes(el) || !el.closest('ytd-app') || el.closest('#movie_player, ytd-comments, tp-yt-paper-dialog, ytd-popup-container')) continue;
        if (el.offsetWidth > window.innerWidth * 0.5 && solid(el)) el.setAttribute('data-anm-fp-clear', '');
      }
    }
    // What shows is the page's own colour, unless the body really covers it (YouTube's body can have no height).
    const bg = (document.body.getBoundingClientRect().height >= window.innerHeight && solid(document.body)) || solid(html) || solid(document.body);
    if (!bg || bg === this.pageBg) return;
    this.pageBg = bg;
    this.applyBarTheme();
    if (this.commentsOpen) this.paintComments();
  },

  // A click in the comments' margin (right of the video, or under it for the moving line) but not on them
  // closes them, the way a click there opened them.
  clickBeside(e) {
    if (!this.barShown || !e.isTrusted || e.button || !document.documentElement.hasAttribute('data-anm-fp-comments')) return;
    const p = document.querySelector('ytd-watch-flexy #movie_player'), c = this.talk && this.talk.getBoundingClientRect();
    if (!p || !c) return;
    const v = p.getBoundingClientRect();
    if (this.chatStyle() === 'ticker' ? e.clientY <= v.bottom || e.clientX < v.left - 8 : e.clientX <= v.right) return;
    if (e.clientX >= c.left && e.clientX <= c.right && e.clientY >= c.top && e.clientY <= c.bottom) return;
    // Not for buttons, pinned apps, or YouTube's menus and dialogs (or a click that only closes one).
    if (e.composedPath().some((n) => n.matches && n.matches('button, a, .talk, anm-apps-dock, ytd-comments, ytd-popup-container, tp-yt-iron-dropdown, tp-yt-paper-dialog'))) return;
    if ([...document.querySelectorAll('tp-yt-iron-dropdown, tp-yt-paper-dialog')].some((m) => m.getClientRects().length)) return;
    if (String(getSelection())) return; // the end of selecting some text
    e.preventDefault();
    e.stopPropagation();
    this.toggleComments(false);
  },

  // Esc closes the panel, unless it's meant for a comment being written or one of YouTube's menus.
  escapeComments(e) {
    if (!document.documentElement.hasAttribute('data-anm-fp-comments')) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName))) return;
    if ([...document.querySelectorAll('tp-yt-iron-dropdown')].some((d) => d.getClientRects().length)) return;
    this.toggleComments(false);
  },

  // YouTube has two places for comments: the section under the video, and (in some layouts and accounts)
  // a side panel, in which case the section stays marked hidden. This is the one in use, or null: live streams
  // and some videos have neither. The mark also comes off a moment after the page loads, so it's watched.
  // (Accounts can get different layouts, so any panel with comments in it will do.)
  COMMENTS_PANEL: 'ytd-watch-flexy ytd-engagement-panel-section-list-renderer',
  commentsHost() {
    const el = document.querySelector('ytd-watch-flexy ytd-comments#comments');
    if (el && el !== this.commentsEl) {
      this.commentsEl = el;
      if (this.commentsWatch) this.commentsWatch.disconnect();
      this.commentsWatch = new MutationObserver(() => { if (this.barShown) this.updateBar(); });
      this.commentsWatch.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (el && !el.hidden) return el;
    return document.querySelector(this.COMMENTS_PANEL + '[target-id*="comment"] ytd-comments') || document.querySelector(this.COMMENTS_PANEL + ' ytd-comments')
      || (el && document.querySelector('ytd-watch-flexy[response-has-comments]') ? el : null);
  },

  // Opening a video loads YouTube's whole page, which first paints a grey outline of its usual
  // layout. Until the player itself is there, only the calm background, the bar and a small
  // spinner show; then the player fades in.
  whenPlayerReady() {
    const html = document.documentElement;
    if (html.hasAttribute('data-anm-fp-ready')) return;
    const started = Date.now();
    let found = 0, last = '', since = started, nudged = 0;
    clearInterval(this.readyTimer);
    const check = () => {
      const p = document.querySelector('ytd-watch-flexy #movie_player'), v = p && p.querySelector('video');
      const r = p && p.getBoundingClientRect(), i = v && v.getBoundingClientRect(), seen = !!(r && r.width > 100 && r.height > 60);
      if (seen && !found) found = Date.now();
      // YouTube first draws the picture small, in the player's top left corner. Wait until it fills the player
      // (from side to side, or top to bottom) and nothing has moved for a moment.
      // Its shape is only known once the video itself starts to arrive (given up on after a second and a half).
      const known = !!(v && v.videoWidth) || (found && Date.now() - found > 1500);
      const fits = seen && known && i && i.width > 60 && Math.abs(i.left + i.width / 2 - r.left - r.width / 2) < 3 && (Math.abs(i.width - r.width) < 4 || Math.abs(i.height - r.height) < 4);
      const now = seen ? [r.left, r.top, r.width, r.height, i ? i.width : 0, i ? i.height : 0].map(Math.round).join() : '';
      if (now !== last || !fits) { last = now; since = Date.now(); }
      if (seen && known && !fits && Date.now() - nudged > 200) { nudged = Date.now(); window.dispatchEvent(new Event('resize')); } // it measures itself again on this
      if ((fits && Date.now() - since >= 180) || (found && Date.now() - found > 2500) || Date.now() - started > 5000) {
        clearInterval(this.readyTimer);
        html.setAttribute('data-anm-fp-ready', '');
      }
    };
    this.readyTimer = setInterval(check, 50);
    check();
  },

  // The bar is out of sight from the start (or after a while: Settings → YouTube Focus). It fades in when the pointer rests
  // at the top of the window (just passing through on the way to Chrome's tabs doesn't count), or a key
  // focuses it. The video never moves for it.
  REST_MS: 350,
  armTuck() {
    if (this.tuckArmed) return;
    this.tuckArmed = true;
    const edge = this.barRoot.querySelector('.edge'), host = this.bar;
    const open = () => { clearTimeout(this.tuckClose); clearTimeout(this.tuckOpen); host.classList.add('open'); };
    const close = () => { clearTimeout(this.tuckOpen); clearTimeout(this.tuckClose); this.tuckClose = setTimeout(() => host.classList.remove('open'), 700); };
    edge.addEventListener('pointerenter', () => { clearTimeout(this.tuckClose); clearTimeout(this.tuckOpen); this.tuckOpen = setTimeout(open, this.REST_MS); });
    edge.addEventListener('pointerleave', close);
    edge.addEventListener('click', open);
    edge.addEventListener('focusin', open);
    edge.addEventListener('focusout', close);
    // Until it fades, using the bar starts the countdown again.
    const restart = () => { if (!host.classList.contains('tucked')) this.startTuckTimer(); };
    edge.addEventListener('pointerdown', restart);
    edge.addEventListener('focusin', restart);
  },

  setTucked(on) {
    if (this.bar) this.bar.classList.toggle('tucked', on);
  },

  // Everything to the left of the video goes back to Focus, and everything to the right opens the comments.
  // Both are kept just clear of the video itself, so a click meant for the player never lands on them.
  placeSides() {
    if (!this.bar) return;
    const p = document.querySelector('ytd-watch-flexy #movie_player, #movie_player');
    if (p && p !== this.sidesFor && window.ResizeObserver) {
      this.sidesFor = p;
      if (this.sidesWatch) this.sidesWatch.disconnect();
      this.sidesWatch = new ResizeObserver(() => this.placeSides());
      this.sidesWatch.observe(p);
    }
    const r = p && p.getBoundingClientRect(), seen = r && r.width > 100;
    const left = seen ? Math.max(0, Math.round(r.left)) : 32, right = seen ? Math.max(0, Math.round(document.documentElement.clientWidth - r.right)) : 32;
    const set = (k, v) => this.bar.style.setProperty(k, v);
    set('--left', left + 'px');
    set('--right', right + 'px');
    set('--top', (seen ? Math.max(0, Math.round(r.top)) : 64) + 'px');
    set('--under', (seen ? Math.max(0, Math.round(window.innerHeight - r.bottom)) : 32) + 'px');
    this.bar.classList.toggle('under', this.chatStyle() === 'ticker');
    this.bar.classList.toggle('slim', this.chatStyle() !== 'ticker' && right < 72 * ANM.sizeOf(ANM.TEXT_SIZES, this.settings.ytTextSize)[2]); // no room for "Comments" lying flat
    // In a narrow window the comments open under the video, where "Back" would cover them: it stops above them.
    this.placeChat();
    const c = document.documentElement.hasAttribute('data-anm-fp-low') && this.talk && !this.talk.hidden && this.talk.getBoundingClientRect();
    set('--low', c && c.width && c.left < left ? Math.max(0, Math.round(window.innerHeight - c.top + 8)) + 'px' : '0px');
    // Both words sit at the same height, halfway down. Pinned apps next to one push it sideways, into the space
    // left between them and the video. Only when it doesn't fit there do both words move above (or below) the apps.
    const mid = window.innerHeight / 2, gap = right < 72 ? 52 : 28; // ("Comments" stands upright in a thin space)
    const width = (sel) => { const t = document.createRange(); t.selectNodeContents(this.barRoot.querySelector(sel)); return t.getBoundingClientRect().width; };
    let y = mid, inLeft = 0, inRight = 0;
    for (const dock of document.querySelectorAll('anm-apps-dock')) {
      const d = dock.getBoundingClientRect(), onRight = d.left > window.innerWidth / 2;
      if (!d.width || d.top - gap >= mid || d.bottom + gap <= mid || (onRight && this.chatStyle() === 'ticker')) continue; // (nothing is written there)
      const taken = Math.ceil(onRight ? document.documentElement.clientWidth - d.left : d.right), word = width(onRight ? '.chat .hint' : '.back .hint');
      if ((onRight ? right : left) - 8 - taken >= word + 10) { if (onRight) inRight = taken; else inLeft = taken; }
      else y = d.top - gap > 90 ? d.top - gap : d.bottom + gap;
    }
    set('--in-left', inLeft + 'px');
    set('--in-right', inRight + 'px');
    if (c && c.width && c.left < left) y = Math.min(y, c.top - 30);
    set('--y', Math.round(y) + 'px');
  },

  startTuckTimer() {
    clearTimeout(this.tuckTimer);
    const secs = +this.settings.ytBarStay || 0;
    if (!this.bar) return;
    this.setTucked(!secs);
    if (secs > 0) this.tuckTimer = setTimeout(() => this.setTucked(true), secs * 1000);
  },

  showBar() {
    if (!this.bar) {
      this.bar = document.createElement('anm-yt-focus-bar');
      const root = this.barRoot = this.bar.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${this.BAR_CSS}${this.CHAT_CSS}</style>
        <button type="button" class="side back"><span class="hint back-label">Back</span></button>
        <button type="button" class="side chat" hidden><span class="hint">Comments</span></button>
        <section class="talk" aria-label="Comments" hidden></section>
        <div class="edge"><div class="bar" role="banner">
          <div class="info"><div class="t"></div><div class="c"></div></div>
          <span class="clock" hidden></span>
          <button type="button" class="put" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 5.8V10l2.9 1.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="put-label">Later</span></button>
          <button type="button" class="save" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.4l2.35 4.76 5.25.77-3.8 3.7.9 5.23L10 14.4l-4.7 2.46.9-5.23-3.8-3.7 5.25-.77z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg><span class="save-label">Save</span></button>
          <button type="button" class="nope" hidden></button>
          <button type="button" class="full" title="Show YouTube's full video page (description, playlist, comments)">Full page</button>
        </div></div>
        <button type="button" class="pill" title="Back to the clean player">🎯 Clean player</button>`;
      const back = root.querySelector('.back');
      back.addEventListener('click', () => { location.href = '/'; });
      for (const side of root.querySelectorAll('.side')) side.addEventListener('pointerenter', () => this.placeSides());
      // The words show wherever the pointer is beside the video, over your pinned apps too.
      const near = (x, y) => {
        const w = document.documentElement.clientWidth, chat = root.querySelector('.chat');
        const L = x !== null && x < root.querySelector('.back').offsetWidth, R = x !== null && !L && !chat.hidden && (this.chatStyle() === 'ticker' ? y > window.innerHeight - chat.offsetHeight : x > w - chat.offsetWidth);
        if ((L || R) && !this.bar.matches('.near-left, .near-right')) this.placeSides();
        this.bar.classList.toggle('near-left', L);
        this.bar.classList.toggle('near-right', R);
      };
      window.addEventListener('pointermove', (e) => { if (this.barShown) near(e.clientX, e.clientY); }, { capture: true, passive: true });
      document.documentElement.addEventListener('pointerleave', () => near(null));
      window.addEventListener('resize', () => this.placeSides());
      root.querySelector('.full').addEventListener('click', () => { this.fullPage = true; this.routePlayer(); });
      root.querySelector('.chat').addEventListener('click', () => this.toggleComments(true));
      window.addEventListener('click', (e) => this.clickBeside(e), true);
      root.querySelector('.pill').addEventListener('click', () => { this.fullPage = false; this.routePlayer(); });
      root.querySelector('.nope').addEventListener('click', () => this.barExclude());
      root.querySelector('.save').addEventListener('click', () => { if (this.barVideo) this.toggleSave(this.barVideo); });
      root.querySelector('.put').addEventListener('click', () => { if (this.barVideo) this.toggleMine(this.barVideo); });
      this.applyBarTheme();
      document.documentElement.appendChild(this.bar);
    }
    const first = !this.barShown;
    this.barShown = true;
    this.bar.style.display = '';
    this.armTuck();
    if (first) this.startTuckTimer();
    this.bar.classList.toggle('collapsed', !!this.fullPage);
    // The title and channel arrive a moment after a navigation.
    clearInterval(this.barTimer);
    let tries = 0;
    this.barTimer = setInterval(() => { if (++tries >= 10) clearInterval(this.barTimer); this.updateBar(); }, 900);
    this.updateBar();
  },

  hideBar() {
    this.barShown = false;
    if (this.bar) this.bar.style.display = 'none';
  },

  applyBarTheme() {
    this.bar.setAttribute('style', ANM.themeVars(this.screenTheme()) + ANM.textVars(this.settings) + (this.barShown ? '' : 'display:none;'));
    this.placeSides();
  },

  // What's playing, from YouTube's (hidden) video details.
  watchInfo() {
    const q = (sel) => document.querySelector(sel);
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const title = clean((q('ytd-watch-metadata #title h1') || {}).textContent) || clean(document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, ''));
    const chLink = q('ytd-watch-metadata #owner ytd-channel-name a, ytd-watch-metadata ytd-channel-name a, #upload-info #channel-name a');
    const href = chLink ? chLink.getAttribute('href') || '' : '';
    const name = clean(chLink && chLink.textContent);
    const channel = name ? { name } : null;
    if (channel && href.startsWith('/@')) channel.handle = decodeURIComponent(href.slice(1).split(/[/?]/)[0]);
    if (channel && href.startsWith('/channel/')) channel.id = href.slice(9).split(/[/?]/)[0];
    const id = new URLSearchParams(location.search).get('v') || '';
    return { id, title, channel };
  },

  // "12:34", from the player itself ('' while an ad plays, for live streams, or before it's known).
  playerLength() {
    const p = document.querySelector('#movie_player'), v = p && p.querySelector('video');
    if (!v || !isFinite(v.duration) || !v.duration || p.classList.contains('ad-showing') || p.querySelector('.ytp-live')) return '';
    return this.clockText(Math.floor(v.duration) * 1000);
  },

  updateBar() {
    if (!this.barRoot) return;
    this.readPage();
    this.placeSides();
    const r = this.barRoot, info = this.watchInfo();
    r.querySelector('.t').textContent = info.title;
    r.querySelector('.c').textContent = info.channel ? info.channel.name : '';
    this.barChannel = info.channel;
    this.paintStrict();
    this.barVideo = info.id && info.title ? { id: info.id, href: '/watch?v=' + info.id, title: info.title, channel: info.channel, meta: '', length: this.playerLength() } : null;
    const save = r.querySelector('.save'), on = !!(info.id && this.isSaved(info.id));
    save.hidden = !this.barVideo;
    save.classList.toggle('on', on);
    save.setAttribute('aria-pressed', String(on));
    save.querySelector('.save-label').textContent = on ? 'Saved' : 'Save';
    save.title = on ? 'Remove from your saved videos' : 'Save to your YouTube Focus saved videos';
    const put = r.querySelector('.put'), later = !!(info.id && this.isMine(info.id));
    put.hidden = !this.barVideo;
    put.classList.toggle('on', later);
    put.setAttribute('aria-pressed', String(later));
    put.querySelector('.put-label').textContent = later ? 'Added' : 'Later';
    save.setAttribute('aria-label', save.title);
    put.title = later ? 'Remove from your Focus Watch later list' : 'Add to your Focus Watch later list';
    put.setAttribute('aria-label', put.title);
    this.bar.classList.toggle('under', this.chatStyle() === 'ticker');
    r.querySelector('.chat').hidden = !this.settings.ytFocusComments || !!this.commentsOpen;
    const talk = this.commentsHost(); // (also starts watching for the section to appear)
    if (this.commentsOpen && talk !== this.chatEl) this.layoutComments(document.documentElement.hasAttribute('data-anm-focus-player'));
    this.bar.classList.toggle('chatting', !!this.commentsOpen);
    const nope = r.querySelector('.nope');
    nope.hidden = !info.channel;
    if (!info.channel) return;
    const excluded = ANM.ytIsExcluded(this.settings.ytExcludedChannels, info.channel);
    nope.classList.toggle('done', excluded);
    nope.innerHTML = excluded ? 'Not suggesting them · <u>Undo</u>'
      : `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15 15 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    nope.title = excluded ? `Suggest ${info.channel.name} again` : `Don't suggest ${info.channel.name} again`;
    nope.setAttribute('aria-label', nope.title);
  },

  async barExclude() {
    const ch = this.barChannel;
    if (!ch) return;
    const list = this.settings.ytExcludedChannels || [];
    const next = ANM.ytIsExcluded(list, ch)
      ? list.filter((e) => !ANM.ytIsExcluded([e], ch))
      : [...list, { name: ch.name, ...(ch.id ? { id: ch.id } : {}), ...(ch.handle ? { handle: ch.handle } : {}) }];
    this.settings = { ...this.settings, ytExcludedChannels: next };
    this.updateBar();
    await ANM.saveSettings({ ytExcludedChannels: next });
  },

  /* ---------- what you've already watched or skipped ---------- */

  // One list of video ids: played for a while, marked as watched in YouTube's feed, or passed over with
  // "Next". Roulette and the category chips leave these out; searches you type yourself don't.

  async readLocal(key, fallback) {
    if (ANM.hasChromeStorage) {
      try { return (await chrome.storage.local.get({ [key]: fallback }))[key] || fallback; } catch (e) { return fallback; }
    }
    try { return JSON.parse(localStorage.getItem('anm-' + key) || 'null') || fallback; } catch (e) { return fallback; }
  },

  async writeLocal(key, value) {
    if (ANM.hasChromeStorage) {
      try { await chrome.storage.local.set({ [key]: value }); } catch (e) {}
    } else {
      try { localStorage.setItem('anm-' + key, JSON.stringify(value)); } catch (e) {}
    }
  },

  // Reading a list, adding to it and writing it back, one YouTube tab at a time: otherwise two open
  // tabs would each write their own copy and forget what the other one added.
  oneAtATime(fn) {
    return navigator.locks ? navigator.locks.request('anm-focus-memory', fn) : fn();
  },

  loadPast() {
    return this.readLocal(this.PAST_KEY, []);
  },

  async addPast(ids) {
    if (typeof chrome !== 'undefined' && chrome.extension && chrome.extension.inIncognitoContext) return;
    await this.oneAtATime(async () => {
      const past = await this.loadPast(), known = new Set(past);
      const add = [...new Set(ids)].filter((id) => id && !known.has(id));
      if (add.length) await this.writeLocal(this.PAST_KEY, [...past, ...add].slice(-5000));
    });
  },

  // The Watched tab: the last few videos, newest first. Older ones are dropped, not kept anywhere.
  async addRecent(id) {
    if (!this.settings.ytFocusOn || (typeof chrome !== 'undefined' && chrome.extension && chrome.extension.inIncognitoContext)) return;
    const info = this.watchInfo();
    if (info.id !== id || !info.title) return;
    const v = { id, href: '/watch?v=' + id, title: info.title, channel: info.channel, meta: '', length: this.playerLength() };
    await this.oneAtATime(async () => {
      this.recent = [v, ...(await this.readLocal(this.RECENT_KEY, [])).filter((x) => x.id !== id)].slice(0, this.RECENT_MAX);
      await this.writeLocal(this.RECENT_KEY, this.recent);
    });
    this.refreshRecent();
  },

  refreshRecent() {
    if (this.root && this.visible && this.mode === 'recent') this.renderRecent();
  },

  renderRecent() {
    const sec = this.$('.recent'), grid = sec.querySelector('.grid'), list = this.recent.slice(0, this.RECENT_MAX), n = list.length;
    grid.style.setProperty('--cols', 4);
    grid.style.setProperty('--small', 4);
    grid.replaceChildren(...list.map((v, i) => this.card(v, i, false, { recent: true })));
    sec.querySelector('.sub').textContent = n > 1 ? `The last ${n} videos you watched, newest first` : n ? 'The last video you watched' : '';
    sec.querySelector('.saved-actions').hidden = !n;
    sec.querySelector('.status').textContent = n ? '' : `Nothing here yet. The last ${this.RECENT_MAX} videos you watch show up here.`;
  },

  async clearRecent() {
    const was = this.recent;
    const put = async (list) => { this.recent = list; await this.oneAtATime(() => this.writeLocal(this.RECENT_KEY, list)); this.refreshRecent(); };
    await put([]);
    this.showToast('Cleared.', () => put(was));
  },

  // Everything not to suggest again: watched, skipped, or already shown by roulette (in any tab).
  async pastIds() {
    const [past, roulette] = await Promise.all([this.loadPast(), this.loadRoulette()]);
    return new Set([...past, ...roulette.seen]);
  },

  // A video on a video page counts as watched after WATCHED_SECONDS of playing, or at its end.
  watchPlays() {
    let id = '', played = 0, last = 0, done = false;
    const onPlay = (e) => {
      if (!(e.target instanceof HTMLMediaElement) || !this.isWatchPage()) return;
      const p = e.target.closest('#movie_player');
      if (!p || p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')) { last = 0; return; }
      const now = Date.now(), v = new URLSearchParams(location.search).get('v') || '';
      if (v !== id) { id = v; played = 0; last = 0; done = false; }
      if (last && now - last < 2000) played += now - last; // (a longer gap was a pause)
      last = now;
      this.strictPlayed(id, played, e.type === 'ended');
      if (e.type === 'ended') this.mineWatched(id);
      if (done || !id || (e.type !== 'ended' && played < this.WATCHED_SECONDS * 1000)) return;
      done = true;
      this.addPast([id]);
      this.addRecent(id);
    };
    document.addEventListener('timeupdate', onPlay, true);
    document.addEventListener('ended', onPlay, true);
  },

  // A roulette pick on screen that you've since watched makes way for a new one (no spin used).
  replaceWatched(ids) {
    if (!this.visible || this.mode !== 'roulette' || this.rouletteBusy || !this.roulette) return;
    const past = new Set(ids);
    if (this.roulette.current.some((v) => past.has(v.id))) this.refillRoulette();
  },

  /* ---------- back to Focus when a video ends ---------- */

  watchEnds() {
    // Media events don't bubble, but they can be caught on the way down.
    document.addEventListener('ended', (e) => {
      if (e.target instanceof HTMLMediaElement) setTimeout(() => this.onVideoEnded(), 250);
    }, true);
    // Replaying, or going to another video, calls it off.
    document.addEventListener('play', (e) => { if (e.target instanceof HTMLMediaElement) this.cancelEndRing(); }, true);
    window.addEventListener('yt-navigate-start', () => this.cancelEndRing());
  },

  onVideoEnded() {
    const s = this.settings;
    const one = this.strictKind() === 'one' && !this.peek;
    if (!s.ytFocusOn || !(s.ytFocusEndReturn || one) || !this.isWatchPage() || this.endTimer || this.covering) return;
    // The video itself ended (not an ad, which plays in the same <video>).
    const p = document.querySelector('#movie_player');
    if (!p || !p.classList.contains('ended-mode') || p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')) return;
    if (!one && this.playlistContinues()) return;
    // Stop YouTube's own "Up next" countdown so it doesn't jump to another video meanwhile.
    const cancel = document.querySelector('.ytp-autonav-endscreen-upnext-cancel-button');
    if (cancel) cancel.click();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    this.showEndRing();
  },

  // In a playlist (e.g. Play all from Saved), keep going until its last video, or forever if it loops.
  playlistContinues() {
    if (!new URLSearchParams(location.search).get('list')) return false;
    const panel = document.querySelector('ytd-playlist-panel-renderer');
    if (!panel) return true; // can't tell: let it carry on
    if (panel.querySelector('[aria-label="Loop playlist"][aria-pressed="true"], ytd-playlist-loop-button-renderer [aria-pressed="true"]')) return true;
    const m = ((panel.querySelector('.index-message') || {}).textContent || '').replace(/[,.\s]/g, '').match(/(\d+)\/(\d+)/);
    if (m) return +m[1] < +m[2];
    const items = [...panel.querySelectorAll('ytd-playlist-panel-video-renderer')];
    const at = items.findIndex((i) => i.hasAttribute('selected'));
    return at >= 0 && at < items.length - 1;
  },

  showEndRing() {
    if (!this.endHost) {
      this.endHost = document.createElement('anm-yt-focus-end');
      const root = this.endRoot = this.endHost.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${this.END_CSS}</style>
        <div class="scrim"></div>
        <div class="card" role="alertdialog" aria-labelledby="end-t" aria-describedby="end-d">
          <div class="ring" aria-hidden="true">
            <svg viewBox="0 0 80 80"><circle class="track" cx="40" cy="40" r="34"/><circle class="prog" cx="40" cy="40" r="34"/></svg>
            <b class="n"></b>
          </div>
          <p class="t" id="end-t">That's the end of the video</p>
          <p class="d" id="end-d"><span class="where"></span> in <span class="secs"></span> s</p>
          <div class="btns">
            <button type="button" class="now">Go now</button>
            <button type="button" class="stay">Stay here</button>
          </div>
        </div>`;
      root.querySelector('.now').addEventListener('click', () => this.goToFocusSearch());
      root.querySelector('.stay').addEventListener('click', () => this.cancelEndRing());
      root.querySelector('.scrim').addEventListener('click', () => this.cancelEndRing());
      document.documentElement.appendChild(this.endHost);
    }
    this.endHost.setAttribute('style', ANM.themeVars(this.pageTheme()) + ANM.textVars(this.settings));
    const kind = this.peek ? null : this.strictKind();
    this.endRoot.querySelector('.t').textContent = kind === 'one' ? "That's what you came for" : "That's the end of the video";
    this.endRoot.querySelector('.where').textContent = kind === 'one' ? 'Wrapping up' : kind === 'list' ? 'Back to your list' : 'Back to Focus search';
    this.endRoot.querySelector('.now').textContent = kind === 'one' ? "I'm done" : 'Go now';
    const r = this.endRoot, total = this.END_SECONDS, endAt = Date.now() + total * 1000;
    // Restart the ring's animation from full.
    const prog = r.querySelector('.prog');
    prog.style.animation = 'none';
    void prog.getBoundingClientRect();
    prog.style.animation = '';
    prog.style.animationDuration = total + 's';
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      r.querySelector('.n').textContent = left;
      r.querySelector('.secs').textContent = left;
      if (Date.now() >= endAt) this.goToFocusSearch();
    };
    tick();
    clearInterval(this.endTimer);
    this.endTimer = setInterval(tick, 200);
    r.querySelector('.now').focus({ preventScroll: true });
  },

  cancelEndRing() {
    if (!this.endTimer) return;
    clearInterval(this.endTimer);
    this.endTimer = null;
    if (this.endHost) this.endHost.setAttribute('style', 'display:none');
  },

  goToFocusSearch() {
    clearInterval(this.endTimer);
    this.endTimer = null;
    try {
      sessionStorage.setItem(this.OPEN_KEY, 'search');
      sessionStorage.removeItem(this.SEARCH_KEY); // a fresh, empty search
    } catch (e) {}
    location.href = ANM.DEV_FOCUS_PAGE ? location.pathname + '?page=home' : '/';
  },

  /* ---------- the overlay ---------- */

  show(page, opts = {}) {
    const firstShow = !this.visible;
    this.page = page;
    this.ensureHost();
    this.visible = true;
    clearInterval(this.backTimer);
    this.host.classList.remove('peek');
    this.moveHost('');
    document.documentElement.setAttribute('data-anm-focus', page);
    if (ANM.YouTube && ANM.YouTube.banner) ANM.YouTube.updateBanner();

    // On the results page, the search is whatever was searched in YouTube's own box or the address bar.
    // Search results always show the Focus search, whichever mode is picked.
    let mode = page === 'results' ? 'search' : this.settings.ytFocusMode;
    // Coming back after a video ended: open on Search this time.
    try {
      const open = sessionStorage.getItem(this.OPEN_KEY);
      if (open) { sessionStorage.removeItem(this.OPEN_KEY); if (page === 'home') { mode = open; this.recentOpen = open === 'recent'; } }
    } catch (e) {}
    if (this.recentOpen && page === 'home') mode = 'recent'; // a quick look back: Focus still opens on the tab you picked
    mode = this.strictMode(mode);
    this.mode = mode;
    this.wrap.dataset.mode = mode;
    this.wrap.dataset.page = page;
    this.renderModeSwitch();

    this.paintStrict();

    if (mode === 'gate') {
      this.renderGate();
      this.paintStrict();
    } else if (mode === 'saved') {
      this.renderSaved();
    } else if (mode === 'recent') {
      this.renderRecent();
    } else if (mode === 'later') {
      this.openLater();
    } else if (mode === 'search') {
      const q = page === 'results' ? (new URLSearchParams(location.search).get('search_query') || '').trim() : '';
      if (q && q !== this.search.query) this.runSearch(q);
      else this.renderSearch();
      if (firstShow && !this.search.query) setTimeout(() => this.$('.q').focus({ preventScroll: true }), 30);
    } else {
      const s = this.settings, b = opts.before;
      const changed = b && (b.ytRouletteCount !== s.ytRouletteCount || b.ytRouletteSource !== s.ytRouletteSource ||
        b.ytRouletteSpins !== s.ytRouletteSpins || b.ytHideMixes !== s.ytHideMixes || (b.ytExcludedChannels || []).length !== (s.ytExcludedChannels || []).length);
      if (firstShow || !this.roulette || changed || opts.modeSwitched) this.openRoulette();
      else this.renderRoulette();
    }
  },

  hide(peeking) {
    const html = document.documentElement;
    if (html.hasAttribute('data-anm-focus')) {
      html.removeAttribute('data-anm-focus');
      if (ANM.YouTube && ANM.YouTube.banner) ANM.YouTube.updateBanner();
    }
    this.visible = false;
    clearInterval(this.tick);
    clearInterval(this.backTimer);
    if (this.wantsBack(peeking)) {
      this.ensureHost();
      this.host.classList.add('peek');
      this.placeBack();
      this.backTimer = setInterval(() => this.placeBack(), 500); // YouTube draws its top bar late, and moves things around in it
    } else if (this.host) {
      this.host.style.display = 'none';
    }
  },

  // Any regular YouTube page while Focus is on (the home page after "Regular YouTube", Subscriptions, a channel…)
  // gets a small button back to it. Not a covered page, or a video in the clean player, which has its own way back.
  wantsBack(peeking) {
    if (!this.settings.ytFocusOn || this.covering || !(ANM.DEV_FORCE_YOUTUBE || /^(www\.)?youtube\.com$/.test(location.hostname))) return false;
    return this.isWatchPage() ? !this.settings.ytFocusCleanPlayer : !!peeking || !this.pageFor(location.pathname);
  },

  // Beside YouTube's logo; only the 🎯 if that's all there's room for, or the bottom corner if there's none.
  placeBack() {
    const bar = document.querySelector('ytd-masthead'), pill = this.$('.back-pill');
    this.host.style.display = bar || ANM.DEV_FORCE_YOUTUBE ? '' : 'none'; // (no top bar: a pop-up chat or the like)
    const logo = bar && bar.querySelector('#logo'), l = logo && logo.getBoundingClientRect();
    const search = bar ? [...bar.querySelectorAll('#center :is(form, input, button), #end')].map((n) => n.getBoundingClientRect()).filter((r) => r.width).map((r) => r.left) : [];
    pill.classList.remove('small');
    let ok = false;
    if (l && l.width && l.bottom > 0) {
      const end = Math.min(window.innerWidth, ...search), fits = () => l.right + 14 + pill.offsetWidth + 10 <= end;
      ok = fits();
      if (!ok) { pill.classList.add('small'); ok = fits(); }
      if (!ok) pill.classList.remove('small');
    }
    this.moveHost(this.host.style.display, ok && [l.right + 14, l.top + l.height / 2 - pill.offsetHeight / 2]);
  },

  // (One at a time: the look's colours are on the same element.)
  moveHost(display, at) {
    const st = this.host.style;
    st.display = display;
    st.left = at ? Math.round(at[0]) + 'px' : '';
    st.top = at ? Math.round(at[1]) + 'px' : '';
    st.bottom = at ? 'auto' : '';
  },

  $(sel) { return this.root.querySelector(sel); },

  ensureHost() {
    if (this.host) return;
    this.host = document.createElement('anm-yt-focus');
    const root = this.root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${this.CSS}${ANM.CARD_CSS}${this.STRICT_CSS}</style>
      <div class="wrap">
        <header class="top">
          <div class="brand"><span class="art"></span><b>YouTube Focus</b></div>
          <div class="seg" role="radiogroup" aria-label="Focus style">
            <div class="seg-main">
              <button type="button" role="radio" data-mode="search">${this.icon('search')}Search</button>
              <button type="button" role="radio" data-mode="roulette">${this.icon('dice')}Roulette</button>
            </div>
            <div class="seg-lists">
              <button type="button" role="radio" data-mode="later">${this.icon('clock')}Watch later</button>
              <button type="button" role="radio" data-mode="saved">${this.icon('star')}Saved</button>
              <button type="button" role="radio" data-mode="recent">${this.icon('eye')}Watched</button>
            </div>
          </div>
          <div class="links">
            <span class="clock" hidden></span>
            <button type="button" class="link peek-btn" title="Show regular YouTube for now (the 🎯 button at the top brings this back)">Regular YouTube</button>
            <button type="button" class="link gear" title="Focus settings" aria-label="Focus settings">${this.icon('sliders')}</button>
          </div>
        </header>

        <main>${this.STRICT_HTML}
          <section class="search" aria-label="Search">
            <h1 class="hello">What do you want to put on?</h1>
            <form class="bar" role="search">
              ${this.icon('search')}
              <input class="q" type="text" name="q" autocomplete="off" spellcheck="false" enterkeyhint="search"
                aria-label="Search YouTube" placeholder="Search YouTube">
              <button type="button" class="clear" aria-label="Clear search" title="Clear (Esc)" hidden>×</button>
              <button type="submit" class="go" aria-label="Search" title="Search">${this.icon('arrow')}</button>
            </form>
            <div class="chips" role="group" aria-label="Categories"></div>
            <div class="when" role="radiogroup" aria-label="Uploaded"></div>
            <p class="status" role="status"></p>
            <div class="grid"></div>
            <div class="more"></div>
          </section>

          <section class="roulette" aria-label="Video roulette">
            <div class="grid"></div>
            <p class="status" role="status"></p>
            <div class="hit-row">
              <div class="hit-spot">
                <button type="button" class="hit" aria-describedby="hit-tip"><span class="die" aria-hidden="true">🎲</span><span class="hit-label">Hit me</span></button>
                <p class="hit-tip" id="hit-tip" role="tooltip" hidden></p>
              </div>
              <div class="spins" aria-live="polite"></div>
            </div>
          </section>

          <section class="saved" aria-label="Saved videos">
            <h1 class="hello">Saved</h1>
            <p class="sub"></p>
${this.FIT_HTML}
            <div class="saved-actions">
              <button type="button" class="btn solid play-all">▶ Play all</button>
              <button type="button" class="btn soft shuffle">${this.icon('shuffle')}Shuffle</button>
            </div>
            <div class="grid"></div>
            <p class="status" role="status"></p>
          </section>

          <section class="recent" aria-label="Watched">
            <h1 class="hello">Watched</h1>
            <p class="sub"></p>
            <div class="saved-actions"><button type="button" class="btn soft recent-clear">Clear</button></div>
            <div class="grid"></div>
            <p class="status" role="status"></p>
          </section>

          <section class="later" aria-label="Watch later">
            <h1 class="hello">Watch later</h1>
            <div class="when src" role="radiogroup" aria-label="Which list">
              <button type="button" role="radio" data-src="focus">In Focus</button>
              <button type="button" role="radio" data-src="youtube">On YouTube</button>
            </div>
            <p class="sub"></p>
${this.FIT_HTML}
            <div class="saved-actions">
              <button type="button" class="btn solid later-play">▶ Play all</button>
              <button type="button" class="btn soft later-shuffle">${this.icon('shuffle')}Shuffle</button>
              <button type="button" class="btn soft later-clear" hidden></button>
              <a class="btn soft later-edit" href="/playlist?list=WL" title="Remove or reorder videos on YouTube's own page">Edit on YouTube</a>
            </div>
            <div class="grid"></div>
            <p class="status" role="status"></p>
          </section>
        </main>

        <div class="toast" role="status" hidden><span class="toast-text"></span><button type="button" class="undo">Undo</button></div>
      </div>
      <button type="button" class="back-pill" title="Back to YouTube Focus" aria-label="Back to YouTube Focus"><span aria-hidden="true">🎯</span><span class="back-text">Back to Focus</span></button>`;
    this.wrap = root.querySelector('.wrap');
    ANM.applyCardLook(this.wrap, this.settings);
    this.applyTheme();

    root.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => this.switchMode(b.dataset.mode)));
    this.$('.peek-btn').addEventListener('click', () => { if (!this.strictKind()) { this.peek = true; this.hide(true); } });
    this.wireStrict();
    this.$('.back-pill').addEventListener('click', () => { 
      this.peek = false;
      if (this.pageFor(location.pathname)) this.route(); else location.href = '/';
    });
    this.$('.gear').addEventListener('click', () => this.openSettings());
    this.$('.clear').addEventListener('click', () => this.clearSearch());
    this.$('.q').addEventListener('input', () => this.paintClear());
    this.$('.bar').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = this.$('.q').value.trim();
      if (q) this.runSearch(q);
      else this.$('.q').focus();
    });
    this.$('.hit').addEventListener('click', () => this.spin());
    this.wireHitTip();
    this.$('.undo').addEventListener('click', () => { const undo = this.toastUndo; this.hideToast(); if (undo) undo(); });
    this.$('.play-all').addEventListener('click', () => this.playSaved(false));
    this.$('.shuffle').addEventListener('click', () => this.playSaved(true));
    this.root.querySelectorAll('.src button').forEach((b) => b.addEventListener('click', () => this.pickLaterSource(b.dataset.src)));
    this.$('.recent-clear').addEventListener('click', () => this.clearRecent());
    this.$('.later-clear').addEventListener('click', () => this.clearWatchedMine());
    this.$('.later-play').addEventListener('click', () => this.playLater(false));
    this.$('.later-shuffle').addEventListener('click', () => this.playLater(true));
    this.renderChips();
    this.renderWhen();
    // Let the Focus screen scroll on its own without scrolling YouTube's page underneath.
    this.host.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.documentElement.appendChild(this.host);
  },

  applyTheme() {
    const theme = this.pageTheme();
    // YouTube can go dark or light while this is open (its own switch, or the computer's evening setting).
    if (!this.darkWatch) {
      this.darkWatch = new MutationObserver(() => this.applyTheme());
      this.darkWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
    }
    this.host.setAttribute('style', ANM.themeVars(theme) + ANM.textVars(this.settings) + (this.host.style.display === 'none' ? 'display:none;' : ''));
    this.wrap.classList.toggle('dark', ANM.isDarkTheme(theme));
    this.wrap.classList.toggle('plain', !theme.mascot);
    document.documentElement.style.setProperty('--anm-fp-bg', theme.colors.bg);
    const art = this.$('.art');
    try { art.innerHTML = ANM.mascotHTML(theme, 'head'); } catch (e) { art.textContent = ''; }
  },

  renderModeSwitch() {
    this.root.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === this.mode)));
  },

  async switchMode(mode) {
    if (mode === this.mode) return;
    if (this.strictKind() === 'list') {
      // Kept apart from the tab regular Focus opens on.
      this.fitOrder = null;
      this.writeStrict({ listTab: mode });
      this.show(this.page);
      return;
    }
    this.recentOpen = mode === 'recent';
    if (this.recentOpen) {
      if (this.page !== 'results') { this.show(this.page); return; }
      try { sessionStorage.setItem(this.OPEN_KEY, 'recent'); } catch (e) {}
      location.href = '/';
      return;
    }
    if (mode !== 'search' && this.page === 'results') {
      // Roulette and Saved live on the home page (roulette draws from the home feed).
      await ANM.saveSettings({ ytFocusMode: mode });
      location.href = '/';
      return;
    }
    this.settings = { ...this.settings, ytFocusMode: mode };
    this.show(this.page, { modeSwitched: true });
    ANM.saveSettings({ ytFocusMode: mode });
  },

  openSettings() {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      try { chrome.runtime.sendMessage({ type: 'openOptions', page: 'youtube' }).catch(() => {}); return; } catch (e) {}
    }
    window.open('../options/options.html#youtube', '_blank');
  },

  /* ---------- cards ---------- */

  thumbURL(v, big) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/${big ? 'hq720' : 'mqdefault'}.jpg`;
  },

  card(v, i, big, opts = {}) {
    big = big || ['l', 'xl'].includes(this.settings.ytThumbSize); // a sharper picture for bigger cards
    const esc = ANM.escapeHTML;
    const a = document.createElement('article');
    a.className = 'card';
    a.style.setProperty('--i', i);
    const ch = v.channel && (v.channel.name || v.channel.handle);
    // Open just the video, not "the video, then an endless radio mix of it".
    v = { ...v, href: ANM.ytIsMix(v) ? v.href : ANM.ytWithoutRadio(v.href, v.id) };
    a.innerHTML = `
      <a class="thumb" href="${esc(v.href)}" tabindex="-1" aria-hidden="true">
        <img alt="" loading="lazy" decoding="sync" referrerpolicy="no-referrer" src="${esc(big || !v.thumb ? this.thumbURL(v, big) : v.thumb)}">
        ${v.length ? `<span class="len${/live/i.test(v.length) ? ' live' : ''}">${esc(v.length)}</span>` : ''}
      </a>
      <div class="acts">
        <button type="button" class="put" data-id="${esc(v.id)}" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 5.8V10l2.9 1.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="star" data-id="${esc(v.id)}" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.4l2.35 4.76 5.25.77-3.8 3.7.9 5.23L10 14.4l-4.7 2.46.9-5.23-3.8-3.7 5.25-.77z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button>
        ${ch && !opts.saved && !opts.later && !opts.recent ? `<button type="button" class="nope" title="Don't suggest ${esc(ch)} again" aria-label="Don't suggest videos from ${esc(ch)} again">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15 15 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>` : ''}
      </div>
      <a class="title" href="${esc(v.href)}">${esc(v.title)}</a>
      <div class="by">${ch ? `<span class="ch">${esc(ch)}</span>` : ''}${v.meta ? `<span class="meta">${ch ? ' · ' : ''}${esc(v.meta)}</span>` : ''}</div>`;
    // Not every video has the wide HD thumbnail. YouTube answers a missing one with a grey 120×90
    // stand-in (or an error), so step down to the thumbnail YouTube gave us, then the standard one.
    const img = a.querySelector('img');
    const fallbacks = [v.thumb, this.thumbURL(v, false)].filter((u) => u && u !== img.src);
    const next = () => { const u = fallbacks.shift(); if (u) img.src = u; };
    img.addEventListener('error', next);
    img.addEventListener('load', () => { if (img.naturalWidth <= 120) next(); });
    const nope = a.querySelector('.nope');
    if (nope) nope.addEventListener('click', () => this.exclude(v, a));
    const star = a.querySelector('.star');
    this.paintStar(star);
    star.addEventListener('click', () => this.toggleSave(v, opts.saved ? a : null));
    const put = a.querySelector('.put');
    this.paintPut(put);
    put.addEventListener('click', () => this.toggleMine(v, opts.mine ? a : null));
    return a;
  },

  placeholders(grid, n) {
    grid.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      p.className = 'card ghost';
      p.style.setProperty('--i', i);
      p.innerHTML = '<div class="thumb"></div><div class="bone"></div><div class="bone short"></div>';
      grid.appendChild(p);
    }
  },

  colsFor(n) {
    return n <= 3 ? n : n === 4 ? 2 : 3;
  },

  /* ---------- excluding channels ---------- */

  async exclude(v, cardEl) {
    const ch = v.channel;
    if (!ch) return;
    const entry = { name: ch.name || ch.handle };
    if (ch.id) entry.id = ch.id;
    if (ch.handle) entry.handle = ch.handle;
    const list = [...(this.settings.ytExcludedChannels || []).filter((e) => !ANM.ytIsExcluded([e], ch)), entry];
    this.lastExcluded = entry;
    if (cardEl) cardEl.classList.add('leaving');
    this.settings = { ...this.settings, ytExcludedChannels: list };
    ANM.saveSettings({ ytExcludedChannels: list });
    this.showToast(`You won't see ${entry.name} here again.`, () => this.undoExclude());
    await new Promise((r) => setTimeout(r, 220));
    if (this.mode === 'search') this.renderSearch();
    else await this.refillRoulette();
  },

  async undoExclude() {
    const e = this.lastExcluded;
    if (!e) return;
    this.lastExcluded = null;
    const list = (this.settings.ytExcludedChannels || []).filter((x) => x !== e && ANM.ytChannelKey(x.name) !== ANM.ytChannelKey(e.name));
    this.settings = { ...this.settings, ytExcludedChannels: list };
    await ANM.saveSettings({ ytExcludedChannels: list });
    if (this.mode === 'search') this.renderSearch();
  },

  showToast(text, undo) {
    this.toastUndo = undo || null;
    this.$('.undo').hidden = !undo;
    const t = this.$('.toast');
    this.$('.toast-text').textContent = text;
    t.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.hideToast(), 6000);
  },

  hideToast() {
    this.$('.toast').hidden = true;
  },

  hiddenMix(v) {
    return !!this.settings.ytHideMixes && ANM.ytIsMix(v);
  },

  excluded(v) {
    return ANM.ytIsExcluded(this.settings.ytExcludedChannels, v.channel);
  },

  /* ---------- YouTube's search API ---------- */

  // The web client's version, from the page's config (needed in every request).
  clientVersion() {
    if (this._ver) return this._ver;
    for (const s of document.querySelectorAll('script:not([src])')) {
      const m = s.textContent.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
      if (m) return (this._ver = m[1]);
    }
    return '2.20261216.00.00';
  },

  async api(endpoint, body) {
    const lang = (document.documentElement.lang || navigator.language || 'en').split('-')[0];
    const res = await fetch(`/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: this.clientVersion(), hl: lang } }, ...body })
    });
    if (!res.ok) throw new Error('YouTube search answered ' + res.status);
    return res.json();
  },

  // One page of search results: { videos, next } (next = token for the page after).
  async searchPage(query, token, params) {
    const j = await this.api('search', token ? { continuation: token } : { query, ...(params ? { params } : {}) });
    let sections = [];
    if (token) {
      for (const c of j.onResponseReceivedCommands || []) {
        const items = (c.appendContinuationItemsAction || c.reloadContinuationItemsCommand || {}).continuationItems;
        if (items) sections.push(...items);
      }
    } else {
      try { sections = j.contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer.contents; } catch (e) {}
    }
    const videos = [];
    let next = null;
    for (const sec of sections || []) {
      if (sec.continuationItemRenderer) {
        try { next = sec.continuationItemRenderer.continuationEndpoint.continuationCommand.token; } catch (e) {}
      }
      for (const item of (sec.itemSectionRenderer && sec.itemSectionRenderer.contents) || []) {
        const v = this.fromRenderer(item.videoRenderer);
        if (v) videos.push(v);
      }
    }
    return { videos, next };
  },

  fromRenderer(r) {
    if (!r || !r.videoId) return null;
    const text = (t) => (t ? t.simpleText || (t.runs || []).map((x) => x.text).join('') : '');
    const url = (((r.navigationEndpoint || {}).commandMetadata || {}).webCommandMetadata || {}).url || '';
    if (url.startsWith('/shorts') || (r.navigationEndpoint && r.navigationEndpoint.reelWatchEndpoint)) return null;
    const run = ((r.ownerText || r.longBylineText || {}).runs || [])[0] || {};
    const be = (run.navigationEndpoint && run.navigationEndpoint.browseEndpoint) || {};
    const base = be.canonicalBaseUrl || '';
    const live = (r.badges || []).some((b) => b.metadataBadgeRenderer && /LIVE/.test(b.metadataBadgeRenderer.style || ''));
    const views = text(r.shortViewCountText) || text(r.viewCountText);
    return {
      id: r.videoId,
      href: '/watch?v=' + r.videoId,
      title: text(r.title),
      length: text(r.lengthText) || (live ? 'LIVE' : ''),
      meta: [views, text(r.publishedTimeText)].filter(Boolean).join(' · '),
      age: text(r.publishedTimeText),
      thumb: (((r.thumbnail || {}).thumbnails || []).slice(-1)[0] || {}).url || '',
      channel: run.text ? { name: run.text, id: be.browseId || '', handle: base.startsWith('/@') ? decodeURIComponent(base.slice(1)) : '' } : null
    };
  },

  /* ---------- Search mode ---------- */

  restoreSearch() {
    try {
      const s = JSON.parse(sessionStorage.getItem(this.SEARCH_KEY) || 'null');
      // Kept for coming back from a video; a search from over half an hour ago starts fresh.
      if (s && s.query && Date.now() - (s.at || 0) < 30 * 60e3) return { ...s, when: s.when || 'any', loading: false, error: '' };
    } catch (e) {}
    return { query: '', when: '', results: [], next: null, set: 0, loading: false, error: '' };
  },

  saveSearch() {
    const { query, chip, when, results, next, set } = this.search;
    try { sessionStorage.setItem(this.SEARCH_KEY, JSON.stringify({ query, chip, when, results, next, set, at: Date.now() })); } catch (e) {}
  },

  // Back to the empty search bar: no results, no chip, nothing remembered.
  clearSearch() {
    this.searchRun = {}; // drops any search still loading
    this.search = { query: '', chip: '', when: '', results: [], next: null, set: 0, loading: false, error: '' };
    try { sessionStorage.removeItem(this.SEARCH_KEY); } catch (e) {}
    if (!this.root) return;
    this.$('.q').value = '';
    this.renderChips();
    this.renderWhen();
    this.renderSearch();
    this.$('.q').focus({ preventScroll: true });
  },

  paintClear() {
    if (this.root) this.$('.clear').hidden = !this.$('.q').value && !this.search.query;
  },

  perSet() {
    if (this.strictKind() === 'one') return 3;
    return Math.max(1, Math.min(8, +this.settings.ytFocusPerSet || 4));
  },

  pool() {
    const seen = new Set();
    return this.search.results.filter((v) => !this.excluded(v) && !this.hiddenMix(v) && !this.tooOld(v) && !seen.has(v.id) && seen.add(v.id));
  },

  // YouTube's upload-date filter lets some older videos through (a week-old one under "Today").
  // Going by the "3 days ago" under each, drop what's plainly older than the timeframe. Text we can't
  // read (live, another language, no date) stays.
  tooOld(v) {
    const when = this.search.when;
    const m = when && when !== 'any' && /^(?:streamed\s+)?(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i.exec((v.age || '').trim());
    if (!m) return false;
    const n = +m[1], unit = m[2].toLowerCase();
    const days = { second: 0, minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 }[unit] * n;
    const limit = { today: 1, week: 7, month: 31, year: 366 }[when];
    return days > limit;
  },

  // `when` (any | today | week | month | year): how far back; left out, it comes from settings and the chip.
  async runSearch(query, chip, when) {
    const run = this.searchRun = {};
    when = when || ANM.focusSearchWhen(this.settings, chip);
    this.search = { query, chip: chip ? chip.id : '', when, results: [], next: null, set: 0, loading: true, error: '' };
    this.renderChips();
    this.renderWhen();
    this.$('.q').value = query;
    // On the results page, keep the address bar in step so a reload shows this search.
    if (this.page === 'results' && location.pathname === '/results') {
      try { history.replaceState(history.state, '', '/results?search_query=' + encodeURIComponent(query)); } catch (e) {}
    }
    this.renderSearch();
    try {
      const page = await this.searchPage(query, null, ANM.focusUploaded(when).params);
      if (this.searchRun !== run) return;
      const videos = await this.onlyNew(page.videos);
      if (this.searchRun !== run) return;
      this.search.results = videos;
      this.search.next = page.next;
      await this.fillSet(run);
    } catch (e) {
      if (this.searchRun !== run) return;
      this.search.error = "Couldn't reach YouTube search. Check your connection and try again.";
    }
    this.search.loading = false;
    this.saveSearch();
    this.renderSearch();
  },

  // A category chip is for finding something new, so it leaves out what you've watched or skipped.
  // A search you typed shows everything: you may be looking for a video you've already seen.
  async onlyNew(videos) {
    if (!this.search.chip) return videos;
    const past = await this.pastIds();
    return videos.filter((v) => !past.has(v.id));
  },

  // Make sure there are enough results for the current set (fetching the next page if needed).
  async fillSet(run) {
    const need = (this.search.set + 1) * this.perSet();
    const most = this.search.chip ? 8 : 3; // a chip may have to look past many you've already seen
    let tries = 0;
    while (this.pool().length < need && this.search.next && tries++ < most) {
      const page = await this.searchPage(this.search.query, this.search.next);
      const videos = await this.onlyNew(page.videos);
      if (run && this.searchRun !== run) return;
      this.search.results.push(...videos);
      this.search.next = page.next;
    }
  },

  prevSet() {
    if (this.search.set <= 0) return;
    this.search.set--;
    this.saveSearch();
    this.renderSearch();
  },

  async nextSet() {
    const max = Math.max(1, +this.settings.ytFocusMaxSets || 5);
    if (this.search.set + 1 >= max) return;
    const from = this.search.set * this.perSet();
    this.addPast(this.pool().slice(from, from + this.perSet()).map((v) => v.id)); // skipped
    // Already fetched (e.g. after going back a set): no loading needed.
    if (this.pool().length > (this.search.set + 1) * this.perSet()) {
      this.search.set++;
      this.saveSearch();
      this.renderSearch();
      return;
    }
    const run = this.searchRun = {};
    this.search.set++;
    this.search.loading = true;
    this.renderSearch();
    try { await this.fillSet(run); } catch (e) {}
    if (this.searchRun !== run) return;
    // Nothing new came back (only repeats): stay on this set and say that's everything.
    if (this.pool().length <= this.search.set * this.perSet()) { this.search.set--; this.search.next = null; }
    this.search.loading = false;
    this.saveSearch();
    this.renderSearch();
    this.$('.search .grid').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },

  renderSearch() {
    if (!this.root) return;
    const st = this.search, n = this.perSet(), max = Math.max(1, +this.settings.ytFocusMaxSets || 5);
    const sec = this.$('.search'), grid = sec.querySelector('.grid'), more = sec.querySelector('.more'), status = sec.querySelector('.status');
    sec.classList.toggle('has-results', !!st.query);
    if (document.activeElement !== this.host || !this.root.activeElement || !this.root.activeElement.classList.contains('q')) this.$('.q').value = st.query;
    this.paintClear();
    grid.style.setProperty('--cols', Math.min(n, 4));
    grid.style.setProperty('--small', Math.min(n, 5));
    more.innerHTML = '';
    status.textContent = '';

    if (!st.query) { grid.innerHTML = ''; return; }
    if (st.loading) { this.placeholders(grid, n); return; }
    if (st.error) {
      grid.innerHTML = '';
      status.textContent = st.error;
      const again = this.button('Try again', 'soft', () => this.rerunSearch(st.when));
      more.appendChild(again);
      return;
    }
    const pool = this.pool();
    const one = this.strictKind() === 'one';
    const start = one ? 0 : st.set * n;
    const shown = pool.slice(start, start + n);
    grid.innerHTML = '';
    shown.forEach((v, i) => grid.appendChild(this.card(v, i, false)));
    if (!shown.length) {
      const when = st.when && st.when !== 'any' ? ANM.focusUploaded(st.when).label.toLowerCase() : '';
      status.textContent = st.set ? "That's everything for this search."
        : st.chip ? `Nothing new${when ? ` from ${when}` : ''} for “${st.query}”: videos you've watched or skipped are left out. Try ${when ? 'a longer time' : 'another category'}, or type your own search to see everything.`
        : when ? `Nothing from ${when} for “${st.query}”. Try a longer time or other words?` : `Nothing came up for “${st.query}”. Try other words?`;
    }

    if (!shown.length) return;
    if (one) {
      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = "Pick one. When it's over, you're done. Not it? Try different words.";
      more.appendChild(note);
      return;
    }
    // ← Previous · Set 2 of 5 · Next →  (you can always go back; "next" stops at the set limit)
    const canNext = st.set + 1 < max && (pool.length > start + n || !!st.next);
    const known = st.next ? max : Math.min(max, Math.max(st.set + 1, Math.ceil(pool.length / n)));
    const pager = document.createElement('div');
    pager.className = 'pager';
    const prev = this.button('← Previous', 'soft', () => this.prevSet());
    prev.disabled = st.set === 0;
    const label = document.createElement('span');
    label.className = 'sets';
    label.textContent = `Set ${st.set + 1} of ${known}`;
    const next = this.button(`Next ${n} →`, 'soft', () => this.nextSet());
    next.disabled = !canNext;
    pager.append(prev, label, next);
    more.appendChild(pager);
    if (!canNext) {
      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = st.set + 1 >= max ? "That's all the sets for this search. Go back to an earlier set, pick one, or try different words."
        : "That's everything for this search.";
      more.appendChild(note);
    }
  },

  button(label, kind, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + kind;
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  },

  /* ---------- "Uploaded": how far back a search goes ---------- */

  // A row of small pills under the chips. It shows the search on screen's timeframe (or, before you
  // search, your setting). Picking one saves it as your setting too, and reruns the search.
  renderWhen() {
    if (!this.root) return;
    const box = this.$('.search .when');
    const setting = ANM.focusUploaded(this.settings.ytFocusUploaded).id;
    const current = (this.search && this.search.query && this.search.when) || setting;
    box.innerHTML = '<span class="when-label" aria-hidden="true">Uploaded</span>';
    for (const u of ANM.FOCUS_UPLOADED) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(u.id === current));
      b.dataset.when = u.id;
      b.textContent = u.label;
      if (u.id === current && current !== setting) b.title = 'This category searches this week only (you can change that in settings)';
      b.addEventListener('click', () => this.pickWhen(u.id));
      box.appendChild(b);
    }
  },

  pickWhen(id) {
    if (this.settings.ytFocusUploaded !== id) {
      // Ours first, so the storage change coming back doesn't run the search a second time.
      this.settings = { ...this.settings, ytFocusUploaded: id };
      ANM.saveSettings({ ytFocusUploaded: id });
    }
    this.applyWhen(id);
  },

  applyWhen(id) {
    if (this.search.query && this.search.when !== id) this.rerunSearch(id);
    else this.renderWhen();
  },

  // The search on screen again (same words, same chip), e.g. with another timeframe.
  rerunSearch(when) {
    const chip = this.search.chip ? ANM.focusChips(this.settings).find((c) => c.id === this.search.chip) : null;
    this.runSearch(this.search.query, chip, when);
  },

  /* ---------- category chips (search) ---------- */

  renderChips() {
    if (!this.root) return;
    const box = this.$('.search .chips');
    const chips = ANM.focusChips(this.settings);
    box.innerHTML = '';
    box.hidden = !chips.length;
    for (const c of chips) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(this.search && this.search.chip === c.id));
      b.innerHTML = `${c.emoji ? `<span aria-hidden="true">${ANM.escapeHTML(c.emoji)}</span> ` : ''}${ANM.escapeHTML(c.label)}`;
      b.title = `Search “${c.q}”${c.recent ? ' (this week)' : ''}`;
      b.addEventListener('click', () => (this.search.chip === c.id ? this.clearSearch() : this.runSearch(c.q, c)));
      box.appendChild(b);
    }
  },

  /* ---------- saved videos ---------- */

  async loadSaved() {
    if (ANM.hasChromeStorage) {
      try { return (await chrome.storage.local.get({ [this.SAVED_KEY]: [] }))[this.SAVED_KEY] || []; } catch (e) { return []; }
    }
    try { return JSON.parse(localStorage.getItem('anm-' + this.SAVED_KEY) || '[]'); } catch (e) { return []; }
  },

  async writeSaved() {
    if (ANM.hasChromeStorage) {
      try { await chrome.storage.local.set({ [this.SAVED_KEY]: this.saved }); } catch (e) {}
    } else {
      try { localStorage.setItem('anm-' + this.SAVED_KEY, JSON.stringify(this.saved)); } catch (e) {}
    }
  },

  isSaved(id) {
    return this.saved.some((x) => x.id === id);
  },

  paintStar(star) {
    const on = this.isSaved(star.dataset.id);
    star.classList.toggle('on', on);
    star.setAttribute('aria-pressed', String(on));
    star.title = on ? 'Saved. Click to remove' : 'Save this video';
    star.setAttribute('aria-label', on ? 'Remove from saved videos' : 'Save this video');
  },

  async toggleSave(v, cardEl) {
    const at = this.saved.findIndex((x) => x.id === v.id);
    if (at >= 0) {
      const [gone] = this.saved.splice(at, 1);
      if (cardEl) cardEl.classList.add('leaving');
      if (this.root) this.showToast('Removed from Saved.', () => { this.saved.splice(Math.min(at, this.saved.length), 0, gone); this.writeSaved(); this.refreshSaved(); });
    } else {
      const { id, href, title, channel, meta, length, thumb } = v;
      this.saved.unshift({ id, href, title, channel, meta, length, thumb, savedAt: Date.now() });
      if (this.root && this.visible) this.showToast('Saved. Find it under ⭐ Saved.');
    }
    await this.writeSaved();
    if (cardEl) await new Promise((r) => setTimeout(r, 200));
    this.refreshSaved();
  },

  // Stars everywhere, the Saved tab and the player bar follow the saved list (also when another tab changes it).
  refreshSaved() {
    if (this.root) {
      this.root.querySelectorAll('.star[data-id]').forEach((s) => this.paintStar(s));
      if (this.visible && this.mode === 'saved') this.renderSaved();
    }
    if (this.barShown) this.updateBar();
  },

  renderSaved() {
    if (!this.root) return;
    const sec = this.$('.saved'), grid = sec.querySelector('.grid'), list = this.saved;
    const { videos, none } = this.renderFit(sec, list, this.$('.play-all'), this.$('.shuffle'));
    grid.style.setProperty('--cols', 4);
    grid.innerHTML = '';
    videos.forEach((v, i) => grid.appendChild(this.card(v, Math.min(i, 8), false, { saved: true })));
    sec.querySelector('.sub').textContent = list.length
      ? `${list.length} ${list.length === 1 ? 'video' : 'videos'} you starred, newest first`
      : 'Videos you star ☆ land here, so the ones you love are one click away.';
    sec.querySelector('.saved-actions').hidden = !list.length;
    sec.querySelector('.status').textContent = none || list.length ? none : 'Nothing saved yet. Tap the ☆ on any video in Search or Roulette, or on the bar above a video.';
  },

  // A temporary YouTube playlist of your saved videos (up to 50), in order or shuffled.
  playSaved(shuffle) {
    if (shuffle && this.fitMinutes()) this.reshuffleFit(this.saved);
    else this.playIds(this.lineUp(this.saved).videos.map((v) => v.id), shuffle);
  },

  playIds(ids, shuffle) {
    if (shuffle) this.shuffle(ids);
    if (ids.length === 1) location.href = '/watch?v=' + encodeURIComponent(ids[0]);
    else if (ids.length) location.href = '/watch_videos?video_ids=' + ids.slice(0, 50).map(encodeURIComponent).join(',');
  },

  /* ---------- Watch later, in Focus (our own list) ---------- */

  // focus (our own list) | youtube (your account's)
  laterSource() {
    return this.settings.ytLaterSource === 'youtube' ? 'youtube' : 'focus';
  },

  pickLaterSource(src) {
    if (src === this.laterSource()) return;
    this.fitOrder = null;
    this.settings = { ...this.settings, ytLaterSource: src };
    ANM.saveSettings({ ytLaterSource: src });
    this.openLater();
  },

  isMine(id) {
    return this.mine.some((x) => x.id === id);
  },

  paintPut(b) {
    const on = this.isMine(b.dataset.id);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'On your Focus Watch later list. Click to remove' : 'Watch later';
    b.setAttribute('aria-label', on ? 'Remove from Watch later' : 'Watch later');
  },

  // Changes the stored list itself, one tab at a time, so two open tabs never undo each other.
  async editMine(change) {
    await this.oneAtATime(async () => {
      this.mine = change(await this.readLocal(this.LATER_KEY, []));
      await this.writeLocal(this.LATER_KEY, this.mine);
    });
  },

  async toggleMine(v, cardEl) {
    const at = this.mine.findIndex((x) => x.id === v.id);
    if (at >= 0) {
      const gone = this.mine[at];
      if (cardEl) cardEl.classList.add('leaving');
      await this.editMine((list) => list.filter((x) => x.id !== v.id));
      if (this.root) {
        this.showToast('Removed from Watch later.', async () => {
          await this.editMine((list) => (list.some((x) => x.id === gone.id) ? list : [...list.slice(0, at), gone, ...list.slice(at)]));
          this.refreshMine();
        });
      }
    } else {
      const { id, title, channel, meta, length, thumb } = v;
      await this.editMine((list) => [{ id, href: '/watch?v=' + id, title, channel, meta, length, thumb, addedAt: Date.now() }, ...list.filter((x) => x.id !== id)]);
      if (this.root && this.visible) this.showToast('Added to Watch later, in Focus.');
    }
    if (cardEl) await new Promise((r) => setTimeout(r, 200));
    this.refreshMine();
  },

  // Played to the end: it stays on the list, marked, until you clear it.
  async mineWatched(id) {
    if (!this.mine.some((x) => x.id === id && !x.watched)) return;
    await this.editMine((list) => list.map((x) => (x.id === id ? { ...x, watched: true } : x)));
    this.refreshMine();
  },

  async clearWatchedMine() {
    const before = this.mine;
    await this.editMine((list) => list.filter((x) => !x.watched));
    const n = before.length - this.mine.length;
    this.showToast(`Cleared ${n} watched ${n === 1 ? 'video' : 'videos'}.`, async () => {
      await this.editMine((list) => [...before, ...list.filter((x) => !before.some((y) => y.id === x.id))]);
      this.refreshMine();
    });
    this.refreshMine();
  },

  // Clock buttons everywhere, the list and the player bar follow the list (also when another tab changes it).
  refreshMine() {
    if (this.root) {
      this.root.querySelectorAll('.put[data-id]').forEach((b) => this.paintPut(b));
      if (this.visible && this.mode === 'later' && this.laterSource() === 'focus') this.renderLater();
    }
    if (this.barShown) this.updateBar();
  },

  /* ---------- Watch later, on YouTube (your account's list) ---------- */

  // Read again each time the tab is opened, at most once a minute; what's there stays up meanwhile.
  async openLater() {
    const st = this.later || (this.later = { videos: [], at: 0, busy: false, error: '', more: false });
    if (this.laterSource() === 'focus' || st.busy || (st.at && Date.now() - st.at < 60e3)) { this.renderLater(); return; }
    st.busy = true;
    st.error = '';
    this.renderLater();
    try {
      const { videos, more, signedOut } = this.parsePlaylist(await this.laterPage());
      if (signedOut) {
        st.videos = [];
        st.error = 'Sign in to YouTube to see your Watch later list here.';
      } else {
        Object.assign(st, { videos, more, at: Date.now() });
      }
    } catch (e) {
      st.error = "Couldn't load your Watch later list. Switch tabs here to try again, or use Edit on YouTube to open it there.";
    }
    st.busy = false;
    this.renderLater();
  },

  // YouTube's playlist page, as you'd see it signed in. Only ever read, and only sent to YouTube.
  async laterPage() {
    const res = await fetch('/playlist?list=WL', { credentials: 'same-origin' });
    if (!res.ok) throw new Error('YouTube playlist answered ' + res.status);
    return res.text();
  },

  // The videos in a playlist page's data (up to its first 100), in the list's order. YouTube has two
  // formats for them: lockupViewModel (newer) and playlistVideoRenderer.
  parsePlaylist(html) {
    if (/"LOGGED_IN":\s*false/.test(html)) return { videos: [], more: false, signedOut: true };
    const m = html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
    if (!m) throw new Error('No playlist data');
    const data = JSON.parse(m[1]);
    if (!data.contents) throw new Error('No playlist contents');
    const videos = [], seen = new Set();
    let more = false;
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (o.continuationItemRenderer || o.continuationItemViewModel) more = true;
      const v = o.lockupViewModel ? this.fromLockup(o.lockupViewModel) : o.playlistVideoRenderer ? this.fromPlaylistRenderer(o.playlistVideoRenderer) : null;
      if (v && !seen.has(v.id)) { seen.add(v.id); videos.push(v); }
      if (o.lockupViewModel || o.playlistVideoRenderer) return; // nothing more to find inside a video
      for (const k in o) walk(o[k]);
    };
    walk(data.contents);
    // YouTube sends 100 at a time; "load more" marks on a shorter list belong to its menus.
    return { videos, more: more && videos.length >= 90, signedOut: false };
  },

  fromPlaylistRenderer(r) {
    if (r.isPlayable === false) return null; // deleted or private
    const v = this.fromRenderer({ ...r, ownerText: r.shortBylineText });
    if (v && !v.meta && r.videoInfo) v.meta = (r.videoInfo.runs || []).map((x) => x.text).join('').replace(/ • /g, ' · ');
    return v;
  },

  fromLockup(l) {
    if (!l.contentId || (l.contentType && l.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO')) return null;
    const md = (l.metadata || {}).lockupMetadataViewModel || {};
    const title = (md.title || {}).content || '';
    if (!title) return null;
    const rows = (((md.metadata || {}).contentMetadataViewModel || {}).metadataRows || [])
      .map((row) => (row.metadataParts || []).map((p) => (p.text || {}).content || '').filter(Boolean)).filter((row) => row.length);
    const thumb = (l.contentImage || {}).thumbnailViewModel || {};
    let length = '';
    for (const o of thumb.overlays || []) {
      for (const b of (o.thumbnailBottomOverlayViewModel || {}).badges || []) length = length || (b.thumbnailBadgeViewModel || {}).text || '';
    }
    const name = rows.length ? rows[0][0] : '';
    return {
      id: l.contentId,
      href: '/watch?v=' + l.contentId,
      title,
      length,
      meta: rows.length ? [...rows[0].slice(1), ...rows.slice(1).flat()].join(' · ') : '',
      thumb: ((((thumb.image || {}).sources) || []).slice(-1)[0] || {}).url || '',
      channel: name ? { name, id: '', handle: '' } : null
    };
  },

  renderLater() {
    if (!this.root) return;
    const own = this.laterSource() === 'focus';
    const sec = this.$('.later'), grid = sec.querySelector('.grid');
    const st = own ? { videos: this.mine, busy: false, error: '', more: false } : this.later, n = st.videos.length;
    sec.querySelectorAll('.src button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.src === this.laterSource())));
    this.$('.later-edit').hidden = own;
    const seen = own ? st.videos.filter((v) => v.watched).length : 0, clear = this.$('.later-clear');
    clear.hidden = !seen;
    clear.textContent = `Clear watched (${seen})`;
    const { videos, none } = this.renderFit(sec, this.laterToPlay(true), this.$('.later-play'), this.$('.later-shuffle'));
    grid.style.setProperty('--cols', 4);
    if (st.busy && !n) this.placeholders(grid, 4);
    else {
      grid.innerHTML = '';
      videos.forEach((v, i) => {
        const c = this.card(v.watched ? { ...v, length: '✓ Watched' } : v, Math.min(i, 8), false, { later: true, mine: own });
        c.classList.toggle('seen', !!v.watched);
        grid.appendChild(c);
      });
    }
    sec.querySelector('.sub').textContent = own
      ? (n ? `${n} ${n === 1 ? 'video' : 'videos'}, newest first. Kept in Focus, separate from YouTube` : 'A list just for Focus, separate from the one on YouTube.')
      : !n ? 'The list you keep on YouTube, without the rest of YouTube.'
      : st.more ? `The first ${n} videos on your YouTube list` : `${n} ${n === 1 ? 'video' : 'videos'} on your YouTube list`;
    sec.querySelector('.status').textContent = st.error || none || (st.busy || n ? '' : own ? 'Nothing here yet. Tap the 🕒 on any video in Focus, or on the bar above a video.' : "Nothing here yet. Use YouTube's own Save → Watch later on any video.");
  },

  // The list on show. When playing or fitting a time, leaves out what you've watched (unless it's all watched).
  laterToPlay(showing) {
    if (this.laterSource() !== 'focus') return this.later.videos;
    const fresh = this.mine.filter((v) => !v.watched);
    return (showing && !this.fitMinutes()) || !fresh.length ? this.mine : fresh;
  },

  // YouTube's list in order: its real playlist. Shuffled, or our own list: a temporary one of up to 50.
  playLater(shuffle) {
    if (this.fitMinutes()) {
      if (shuffle) this.reshuffleFit(this.laterToPlay());
      else this.playIds(this.lineUp(this.laterToPlay()).videos.map((v) => v.id), false);
      return;
    }
    const ids = this.laterToPlay().map((v) => v.id);
    if (shuffle || this.laterSource() === 'focus') this.playIds(ids, shuffle);
    else if (ids.length) location.href = `/watch?v=${encodeURIComponent(ids[0])}&list=WL`;
  },

  /* ---------- Roulette mode ---------- */

  count() {
    return Math.max(1, Math.min(6, +this.settings.ytRouletteCount || 3));
  },

  async loadRoulette() {
    const st = await this.readLocal(this.ROULETTE_KEY, {});
    const now = Date.now();
    return {
      spins: (st.spins || []).filter((t) => now - t < this.HOUR && t <= now),
      current: st.current || [],
      seen: st.seen || [],
      source: st.source || ''
    };
  },

  // `shown`: the new picks. They're added to what's stored by now (another tab may have spun too).
  async saveRoulette(st, shown) {
    await this.oneAtATime(async () => {
      const stored = await this.loadRoulette();
      st.spins = [...new Set([...stored.spins, ...st.spins])];
      // Every video roulette has shown, so it never shows one again (the last 3,000 is plenty).
      const seen = [...new Set([...stored.seen, ...shown.map((v) => v.id)])].slice(-3000);
      await this.writeLocal(this.ROULETTE_KEY, { spins: st.spins, current: st.current, seen, source: st.source });
    });
  },

  spinsLeft() {
    const limit = +this.settings.ytRouletteSpins || 0;
    if (!limit) return Infinity;
    const now = Date.now();
    this.roulette.spins = this.roulette.spins.filter((t) => now - t < this.HOUR);
    return Math.max(0, limit - this.roulette.spins.length);
  },

  // Opening the page: show the saved picks. The very first draw is free, and so is topping up
  // (after excluding a channel or choosing more picks in settings); only "Hit me" spends a spin.
  async openRoulette() {
    this.roulette = await this.loadRoulette();
    const n = this.count();
    const st = this.roulette;
    const past = new Set(await this.loadPast());
    st.current = st.current.filter((v) => !past.has(v.id) && !this.excluded(v) && !this.hiddenMix(v));
    if (st.current.length > n) st.current = st.current.slice(0, n);
    this.renderRoulette();
    if (st.current.length < n) await this.refillRoulette();
    this.startTick();
  },

  async refillRoulette() {
    const st = this.roulette, n = this.count();
    const past = new Set(await this.loadPast());
    st.current = st.current.filter((v) => !past.has(v.id) && !this.excluded(v) && !this.hiddenMix(v));
    if (st.current.length >= n) { this.renderRoulette(); return; }
    const keep = st.current.length;
    this.rouletteBusy = true;
    this.renderRoulette(n - keep);
    const extra = await this.draw(n - keep, new Set(st.current.map((v) => v.id)));
    st.current = [...st.current, ...extra];
    this.rouletteBusy = false;
    await this.saveRoulette(st, extra);
    this.renderRoulette(0, keep);
  },

  async spin() {
    if (this.rouletteBusy) return;
    const st = this.roulette;
    if (!st || this.spinsLeft() <= 0) return;
    this.rouletteBusy = true;
    const n = this.count();
    this.$('.hit').classList.add('rolling');
    this.renderRoulette(n);
    const avoid = new Set([...st.current.map((v) => v.id)]);
    const [picks] = await Promise.all([this.draw(n, avoid), new Promise((r) => setTimeout(r, 650))]);
    this.$('.hit').classList.remove('rolling');
    this.rouletteBusy = false;
    if (!picks.length) {
      this.rouletteError = "You've seen everything new YouTube has for you right now, and roulette never repeats a video. That spin wasn't counted: try again later.";
      this.renderRoulette();
      return;
    }
    if (picks.length < n) this.rouletteNote = `Only ${picks.length} new ${picks.length === 1 ? 'video' : 'videos'} right now (roulette never repeats one).`;
    st.spins.push(Date.now());
    st.current = picks;
    await this.saveRoulette(st, picks);
    this.dealNext = true;
    this.renderRoulette();
  },

  // Pick up to `n` videos at random that you haven't watched, skipped or been shown by roulette, skipping excluded channels,
  // "never show" categories, Mixes and Shorts. It reads YouTube's home feed (loading more of it if
  // needed), then tops up from searches on your topics; if there still aren't `n` new videos you get
  // fewer picks, never a repeat.
  async draw(n, avoid) {
    this.rouletteError = '';
    this.rouletteNote = '';
    const st = this.roulette, s = this.settings;
    const seen = new Set([...await this.pastIds(), ...avoid]);
    const blockers = ANM.ytMatchers(s.ytBlockCategories || [], s.ytBlockWords);
    const ok = (v) => v && v.id && !v.watched && !seen.has(v.id) && !this.excluded(v) && !this.hiddenMix(v) && !this.blockedBy(blockers, v);
    const fromFeed = new Map(), fromTopics = new Map();
    const take = (list, into) => { for (const v of list || []) if (ok(v) && !fromFeed.has(v.id) && !fromTopics.has(v.id)) into.set(v.id, v); };
    const want = n + 4; // a little extra to choose from
    if (s.ytRouletteSource !== 'topics') {
      const items = await this.feedPool((list) => list.filter(ok).length >= want);
      take(items, fromFeed);
      // Remember the ones YouTube marks as watched, so topic picks and category chips skip them too.
      this.addPast(items.filter((v) => v.watched).map((v) => v.id));
    }
    if (fromFeed.size < n) {
      // The feed has nothing new left (or YouTube has no home feed for you): search your topics.
      take(await this.topicPool(want - fromFeed.size, (v) => ok(v) && !fromFeed.has(v.id)).catch(() => []), fromTopics);
    }
    st.source = fromTopics.size && fromFeed.size ? 'mixed' : fromTopics.size ? 'topics' : 'feed';
    // Feed picks first (they're YouTube's picks for you), then topic picks; with the category filter
    // on, videos that match your categories go first.
    let choices = [...this.shuffle([...fromFeed.values()]), ...this.shuffle([...fromTopics.values()])];
    const matchers = s.ytFilterOn ? ANM.ytMatchers(s.ytCategories || [], s.ytCustomWords) : [];
    if (matchers.length) {
      const fits = (v) => matchers.some((m) => m.re.test(`${v.title} ${(v.channel && v.channel.name) || ''}`));
      choices = [...choices.filter(fits), ...choices.filter((v) => !fits(v))];
    }
    return choices.slice(0, n);
  },

  // A "never show" category or word matches the title or channel.
  blockedBy(blockers, v) {
    if (!blockers.length) return false;
    const text = `${v.title || ''} ${(v.channel && v.channel.name) || ''}`;
    return blockers.some((m) => m.re.test(text));
  },

  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  // Videos from YouTube's own home feed, which keeps loading underneath the Focus screen.
  // `enough(items)` says when there's enough to choose from; until then it scrolls YouTube's
  // (hidden) page to load more, a few times at most.
  async feedPool(enough) {
    if (this.pageFor(location.pathname) !== 'home') return [];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const read = () => {
      const out = [];
      for (const item of document.querySelectorAll(ANM.YouTube.HOME_ITEMS)) {
        const v = ANM.YouTube.readTile(item);
        if (!v || v.short) continue;
        v.watched = !!item.querySelector(this.WATCHED_MARK);
        // An ordinary video linked as "then a radio mix of it": open just the video.
        if (!ANM.ytIsMix(v)) { v.href = ANM.ytWithoutRadio(v.href, v.id); v.list = ''; }
        out.push(v);
      }
      return out;
    };
    const empty = () => !!document.querySelector('ytd-browse[page-subtype="home"] ytd-feed-nudge-renderer, ytd-browse[page-subtype="home"] ytd-background-promo-renderer');
    let items = read();
    // Give the feed a few seconds to show up on a fresh page load (not needed once it's there).
    for (let t = 0; t < 20 && !items.length && !empty(); t++) {
      await sleep(300);
      items = read();
    }
    // Not enough new ones yet: load more of the feed.
    for (let round = 0; round < 5 && items.length && !enough(items); round++) {
      const before = items.length;
      window.scrollTo(0, document.documentElement.scrollHeight);
      for (let t = 0; t < 8 && items.length === before; t++) { await sleep(300); items = read(); }
      window.scrollTo(0, 0);
      if (items.length === before) break; // the feed has no more
    }
    return items;
  },

  // Videos from searches on your calm-mode topics (categories and your own keywords), a word at a
  // time (and a second page of each) until there are `need` new ones (as judged by `ok`).
  async topicPool(need = 8, ok = () => true) {
    const s = this.settings;
    const words = String(s.ytCustomWords || '').split(',').map((w) => w.trim()).filter(Boolean);
    for (const id of s.ytCategories || []) {
      const c = ANM.YT_CATEGORIES[id];
      if (c) words.push(...c.words.filter((w) => w.length > 3).slice(0, 6));
    }
    if (!words.length) words.push('relaxing music', 'documentary', 'cooking', 'nature');
    this.shuffle(words);
    const out = [], fresh = new Set();
    const none = { videos: [], next: null };
    const keep = (pages) => { for (const p of pages) { out.push(...p.videos); p.videos.filter(ok).forEach((v) => fresh.add(v.id)); } };
    // Three words at a time (in parallel), then the next page of each, then three more words.
    for (let i = 0; i < 6 && fresh.size < need; i += 3) {
      const batch = words.slice(i, i + 3);
      if (!batch.length) break;
      const first = await Promise.all(batch.map((w) => this.searchPage(w).catch(() => none)));
      keep(first);
      if (fresh.size >= need) break;
      keep(await Promise.all(first.map((p, j) => (p.next ? this.searchPage(batch[j], p.next).catch(() => none) : none))));
    }
    return out;
  },

  startTick() {
    clearInterval(this.tick);
    // Keeps "next spin in…" current.
    this.tick = setInterval(() => { if (this.visible && this.mode === 'roulette' && !this.rouletteBusy) this.renderSpins(); }, 15000);
  },

  // `loading` = how many placeholder cards to show after the real ones; `keep` = how many cards
  // at the front stay still (the rest deal in).
  renderRoulette(loading = 0, keep = 0) {
    if (!this.root || !this.roulette) return;
    const st = this.roulette, n = this.count();
    if (this.rouletteBusy && !loading) loading = Math.max(0, n - st.current.length); // drawn again while videos are still on their way
    const sec = this.$('.roulette'), grid = sec.querySelector('.grid');
    grid.style.setProperty('--cols', this.colsFor(n));
    grid.style.setProperty('--small', n <= 5 ? n : Math.ceil(n / 2));
    grid.classList.toggle('solo', n === 1);
    const busyAll = loading >= n, dealt = this.dealNext;
    this.dealNext = false;
    // The same videos as before (opening this tab again, say): leave them alone, so nothing flickers.
    const now = JSON.stringify([n, loading, this.settings.ytThumbSize, busyAll ? [] : st.current.slice(0, n).map((v) => v.id)]);
    const same = now === this.rouletteDrawn && grid.children.length > 0;
    this.rouletteDrawn = now;
    if (!same) grid.innerHTML = '';
    if (!same && !busyAll) st.current.slice(0, n).forEach((v, i) => {
      const c = this.card(v, i, n <= 2);
      if (dealt && i >= keep) {
        c.classList.add('deal');
        c.addEventListener('animationend', () => c.classList.remove('deal'), { once: true }); // or it would play again with the tab
      }
      grid.appendChild(c);
    });
    if (!same && loading) {
      const ghosts = document.createElement('div');
      this.placeholders(ghosts, loading);
      [...ghosts.children].forEach((g, i) => { g.style.setProperty('--i', (busyAll ? 0 : st.current.length) + i); grid.appendChild(g); });
    }
    const src = st.source === 'topics' ? 'from your topics' : st.source === 'mixed' ? 'from your home feed and your topics' : 'from your home feed';
    const fellBack = st.source === 'topics' && this.settings.ytRouletteSource !== 'topics';
    this.$('.hit-tip').textContent = `Swaps these for ${n} new random ${n === 1 ? 'pick' : 'picks'} ${src}.` +
      (fellBack ? ' YouTube has no home feed for you right now (signed out, or watch history is off).' : '');
    const status = sec.querySelector('.status');
    status.textContent = this.rouletteError || this.rouletteNote || (!busyAll && !loading && !st.current.length ? 'Nothing to pick from yet. Try a spin, or switch the roulette to your topics in settings.' : '');
    this.renderSpins();
  },

  // What "Hit me" does, for anyone who rests on it (or tabs to it) for a while wondering.
  wireHitTip() {
    const spot = this.$('.hit-spot'), tip = this.$('.hit-tip');
    let timer = 0;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => { tip.hidden = !tip.textContent; }, this.HIT_TIP_WAIT); };
    const hide = () => { clearTimeout(timer); tip.hidden = true; };
    for (const ev of ['pointerenter', 'focusin']) spot.addEventListener(ev, wait);
    for (const ev of ['pointerleave', 'focusout', 'click']) spot.addEventListener(ev, hide);
    spot.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  },

  renderSpins() {
    if (!this.roulette) return;
    const limit = +this.settings.ytRouletteSpins || 0;
    const left = this.spinsLeft();
    const hit = this.$('.hit'), spins = this.$('.spins');
    const out = left <= 0;
    hit.disabled = out || !!this.rouletteBusy;
    hit.classList.toggle('out', out);
    if (!limit) {
      spins.textContent = 'Unlimited spins';
      this.$('.hit-label').textContent = 'Hit me';
      return;
    }
    const dots = Array.from({ length: Math.min(limit, 12) }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('');
    let text;
    if (out) {
      const nextAt = Math.min(...this.roulette.spins) + this.HOUR;
      const mins = Math.max(1, Math.ceil((nextAt - Date.now()) / 60e3));
      text = `No spins left. Next one in ${mins} min`;
      this.$('.hit-label').textContent = 'Out of spins';
    } else {
      text = `${left} of ${limit} ${limit === 1 ? 'spin' : 'spins'} left this hour`;
      this.$('.hit-label').textContent = 'Hit me';
    }
    spins.innerHTML = `<span class="dots" aria-hidden="true">${dots}</span><span>${ANM.escapeHTML(text)}</span>`;
  },

  /* ---------- styles ---------- */

  injectStyle() {
    if (document.getElementById('anm-yt-focus-style')) return;
    const style = document.createElement('style');
    style.id = 'anm-yt-focus-style';
    style.textContent = `
      html[data-anm-focus] { overflow: hidden !important; }
      html[data-anm-focus] body { opacity: 0 !important; pointer-events: none !important; }
      html[data-anm-focus] { background: var(--anm-fp-bg, #fff4f8) !important; }
      /* Video pages while Focus is on: no "Up next", no end-of-video wall of suggestions. */
      html[data-anm-focus-watch] ytd-watch-flexy #related,
      html[data-anm-focus-watch] ytd-watch-flexy ytd-watch-next-secondary-results-renderer,
      html[data-anm-focus-watch] .html5-endscreen,
      html[data-anm-focus-watch] .ytp-endscreen-content,
      html[data-anm-focus-watch] .ytp-ce-element,
      html[data-anm-focus-watch] .ytp-pause-overlay,
      html[data-anm-focus-watch] .html5-video-player .ytp-fullscreen-grid,
      html[data-anm-focus-watch] .html5-video-player .ytp-fullscreen-grid-expand-button,
      html[data-anm-focus-watch] .ytp-autonav-endscreen-upnext-container { display: none !important; }
      /* (ytp-fullscreen-grid-peeking / -active are classes on the player itself in fullscreen: never hide those.) */

      /* Until the player is there, just the calm background and a small spinner (no flash of YouTube's page). */
      html[data-anm-focus-player]:not([data-anm-fp-ready]) body { opacity: 0 !important; }
      html[data-anm-focus-player]:not([data-anm-fp-ready]) anm-yt-focus-bar { opacity: 0 !important; } /* the title finds its place first */
      html[data-anm-focus-player][data-anm-fp-ready] body { transition: opacity .3s ease; } /* fade in only; hiding is instant */
      html[data-anm-focus-player]:not([data-anm-fp-ready])::after {
        content: ""; position: fixed; left: 50%; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%;
        border: 3px solid color-mix(in srgb, var(--anm-fp-ink, #a5808f) 25%, transparent); border-top-color: var(--anm-fp-ink, #a5808f);
        animation: anm-fp-spin .8s linear infinite, anm-fp-wait .3s ease 1.2s both; z-index: 2147481000; } /* only if it takes a while */
      @keyframes anm-fp-wait { from { opacity: 0; } }
      @keyframes anm-fp-spin { to { transform: rotate(360deg); } }

      /* The clean player: only the video, framed on a calm page; the Focus bar sits above it. */
      html[data-anm-focus-player]:not(#anm), html[data-anm-focus-player]:not(#anm) body { background: var(--anm-fp-bg, #fff4f8) !important; }
      /* YouTube's ambient glow (a blurred copy of the video behind the player) reaches past the window, which let the
         page scroll sideways. Without it the page is one calm colour. (On body: that's where YouTube sets its scrolling.) */
      html[data-anm-focus-player] :is([id^="cinematics"], #frosted-glass) { display: none !important; }
      html[data-anm-focus-player] body { overflow-x: hidden !important; }
      html[data-anm-focus-player] #masthead-container,
      html[data-anm-focus-player] tp-yt-app-drawer,
      html[data-anm-focus-player] ytd-mini-guide-renderer,
      html[data-anm-focus-player] ytd-watch-flexy #secondary,
      html[data-anm-focus-player] ytd-watch-flexy #below,
      html[data-anm-focus-player] ytd-watch-flexy #panels,
      html[data-anm-focus-player] ytd-watch-flexy #fixed-side-menu,
      html[data-anm-focus-player] tp-yt-paper-dialog:has(yt-mealbar-promo-renderer),
      html[data-anm-focus-player] tp-yt-paper-dialog:has(ytd-mealbar-promo-renderer) { display: none !important; }
      html[data-anm-focus-player] ytd-app, html[data-anm-focus-player] ytd-page-manager,
      html[data-anm-focus-player] ytd-watch-flexy, html[data-anm-focus-player] ytd-watch-flexy #columns { background: transparent !important; }
      /* A layout YouTube is trying out keeps a strip of buttons on the right, and room for it. */
      html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]), html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]) #columns { margin-left: 0 !important; margin-right: 0 !important; padding-right: 0 !important; width: 100% !important; max-width: none !important; }
      html[data-anm-focus-player] ytd-watch-flexy:not(#anm) #columns::after { content: none !important; display: none !important; }
      html[data-anm-focus-player] ytd-page-manager { margin-top: 0 !important; margin-left: 0 !important; }
      /* The player sits centred in the window, with room for the bar above it, so it stays put when the bar fades. */
      html[data-anm-focus-player] { --anm-fp-top: 0px; --anm-fp-side: 0px; --anm-fp-pad: 80px; --anm-fp-room: calc(100vh - 136px); }
      /* Room either side for "Back" and "Comments". */
      html[data-anm-focus-player]:not([data-anm-no-comments]) { --anm-fp-pad: var(--anm-fp-gutter, max(120px, 10vw)); } /* enough margin to read comments in */
      @media (max-width: 900px) { html[data-anm-focus-player]:not(#anm) { --anm-fp-pad: 32px; } }
      html[data-anm-focus-player] [data-anm-fp-clear] { background: transparent !important; }
      html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]) #columns {
        justify-content: center !important; align-items: center !important; box-sizing: border-box !important; min-height: 100vh !important;
        padding: var(--anm-fp-top) 0 0 !important; transition: padding-top .3s ease; }
      html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]) #primary {
        box-sizing: border-box !important; margin: 0 auto !important; padding: 0 var(--anm-fp-pad) !important; min-width: 0 !important; flex: 0 1 auto !important; width: 100% !important;
        max-width: min(calc(1240px + 2 * var(--anm-fp-pad)), calc(var(--anm-fp-room) * var(--ytd-watch-flexy-width-ratio, 16) / var(--ytd-watch-flexy-height-ratio, 9) + 2 * var(--anm-fp-pad))) !important; }
      html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]) #player-container-outer { max-width: none !important; }
      html[data-anm-focus-player] ytd-watch-flexy:not([fullscreen]):not([theater]) #movie_player { border-radius: 16px; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.18); }
      /* Theater mode and narrow (one-column) windows move the player to the top of the page; frame it the same way. */
      html[data-anm-focus-player] ytd-watch-flexy:is([theater], :not([is-two-columns_])):not([fullscreen]) #full-bleed-container {
        --anm-fp-h: min(calc((100vw - 2 * var(--anm-fp-pad) - var(--anm-fp-side)) * var(--ytd-watch-flexy-height-ratio, 9) / var(--ytd-watch-flexy-width-ratio, 16)), var(--anm-fp-room));
        margin: calc(var(--anm-fp-top) + (100vh - var(--anm-fp-top) - var(--anm-fp-h)) / 2) auto 0 !important; transition: margin-top .3s ease;
        width: calc(100% - 2 * var(--anm-fp-pad)) !important; height: auto !important; min-height: 0 !important; max-height: none !important;
        max-width: calc(var(--anm-fp-room) * var(--ytd-watch-flexy-width-ratio, 16) / var(--ytd-watch-flexy-height-ratio, 9)) !important;
        aspect-ratio: calc(var(--ytd-watch-flexy-width-ratio, 16) / var(--ytd-watch-flexy-height-ratio, 9)); background: transparent !important;
        border-radius: 16px; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.18); }
      html[data-anm-focus-player] ytd-watch-flexy:is([theater], :not([is-two-columns_])):not([fullscreen]) #columns { min-height: 0 !important; padding: 0 !important; }
      /* "Allow comments" off: none anywhere, "Full page" and Shorts included. */
      html[data-anm-no-comments] ytd-comments,
      html[data-anm-no-comments] ytd-engagement-panel-section-list-renderer[target-id*="comments-section"] { display: none !important; }
      /* Comments: YouTube's own section, set beside the video (under it in a narrow window). The rest of
         the page's details stay invisible: only #comments is made visible again. */
      /* YouTube's comments section, loading out of sight while content/yt-comments.js shows what's in it. */
      html[data-anm-fp-comments] ytd-watch-flexy #below { display: block !important; visibility: hidden !important; position: absolute !important; overflow: clip !important; width: 100% !important; height: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
      html[data-anm-fp-comments] ytd-watch-flexy #below * { visibility: inherit; }
      /* The same for YouTube's side panel, in layouts that keep the comments there. */
      html[data-anm-fp-comments="panel"] ytd-watch-flexy :is(#secondary, #panels) { display: block !important; visibility: hidden !important; position: absolute !important;
        width: 0 !important; min-width: 0 !important; height: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
      html[data-anm-fp-comments="panel"] ytd-watch-flexy #secondary * { visibility: inherit; }
      html[data-anm-fp-comments] ytd-watch-flexy ytd-comments[data-anm-chat] { display: block !important; visibility: visible !important; opacity: 0 !important; pointer-events: none !important;
        position: fixed !important; top: 0 !important; right: 0 !important; width: 420px !important; height: 100vh !important; min-height: 0 !important; max-height: none !important;
        margin: 0 !important; overflow: hidden auto !important; }
      /* A narrow window has no margin: the video moves up and the comments go under it. */
      html[data-anm-fp-low] { --anm-fp-room: 42vh !important; }
      html[data-anm-fp-low] ytd-watch-flexy:not([fullscreen]) #columns { align-items: flex-start !important; padding-top: 72px !important; }
      html[data-anm-fp-low] ytd-watch-flexy:is([theater], :not([is-two-columns_])):not([fullscreen]) #full-bleed-container { margin-top: 72px !important; }
      /* Fullscreen: just the video. */
      html:has(ytd-watch-flexy[fullscreen]) anm-yt-focus-bar, html:fullscreen anm-yt-focus-bar { display: none !important; }`;
    (document.head || document.documentElement).appendChild(style);
  },

  // Thin line icons, in the text's colour and size.
  icon(name) {
    const d = {
      search: '<circle cx="8.8" cy="8.8" r="5.6"/><path d="M13 13l4 4"/>',
      dice: '<rect x="3" y="3" width="14" height="14" rx="3.6"/><path d="M7 7h.01M13 7h.01M10 10h.01M7 13h.01M13 13h.01" stroke-width="2.2"/>',
      clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.700 1.700"/>',
      star: '<path d="M10 2.800l2.200 4.500 5 .7-3.600 3.500.85 4.900L10 14.100l-4.450 2.300.85-4.900L2.800 8l5-.7z"/>',
      eye: '<path d="M1.800 10S4.800 4.600 10 4.600 18.200 10 18.200 10 15.200 15.400 10 15.400 1.800 10 1.800 10z"/><circle cx="10" cy="10" r="2.400"/>',
      sliders: '<path d="M3 6.500h7.500M14.500 6.500H17M3 13.500h2.500M9.500 13.500H17"/><circle cx="12.500" cy="6.500" r="2"/><circle cx="7.500" cy="13.500" r="2"/>',
      arrow: '<path d="M4 10h12M11 5l5 5-5 5"/>',
      shuffle: '<path d="M2.500 6h2.700c4.600 0 5 8 9.600 8h2.200M2.500 14h2.700c1.600 0 2.700-1 3.600-2.300M11.200 8.300C12.100 7 13.200 6 14.800 6H17M15 3.800L17.200 6 15 8.200M15 11.800l2.200 2.200-2.200 2.200"/>'
    }[name];
    return `<svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  },

  CSS: `
    :host { all: initial; position: fixed; inset: 0; z-index: 2147483000; display: block; overflow: hidden auto;
      overscroll-behavior: contain; background: var(--anm-bg); color: var(--anm-ink); font-family: var(--anm-font);
      -webkit-font-smoothing: antialiased; }
    :host(.peek) { inset: auto; left: 16px; bottom: 16px; overflow: visible; background: none; }
    :host(.peek) .wrap { display: none; }
    :host(:not(.peek)) .back-pill { display: none; }
    * { box-sizing: border-box; }
    button { font: inherit; color: inherit; }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 22px 28px 80px; min-height: 100%; }

    .top { display: flex; align-items: flex-start; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 10px; font-size: calc(15px * var(--tx, 1)); flex: 1; min-width: 0; min-height: 46px; }
    .brand b { font-weight: 650; letter-spacing: -.01em; }
    .ic { width: 1.2em; height: 1.2em; flex: none; display: block; }
    .art { width: 34px; height: 34px; display: grid; place-items: center; color: var(--anm-accent); flex: none; }
    .art img, .art svg, .art .anm-mascot { width: 34px; height: 34px; display: block; object-fit: contain; }
    /* Search and Roulette, with your two lists smaller underneath. */
    .seg { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .seg-main, .seg-lists { display: flex; justify-content: center; gap: 4px; }
    .seg-main { padding: 4px; border-radius: 999px; background: var(--anm-soft); }
    .seg button { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: .5em; border-radius: 999px; white-space: nowrap; text-align: center; color: var(--anm-muted);
      transition: background .15s ease, color .15s ease; }
    .seg-main button { min-width: 148px; padding: 11px 26px; font: 600 calc(16px * var(--tx, 1))/1.2 var(--anm-font); letter-spacing: -.01em; }
    .seg-lists button { padding: 7px 13px; font: 550 calc(13px * var(--tx, 1))/1.2 var(--anm-font); }
    .seg button:hover { color: var(--anm-ink); }
    .seg button[aria-checked="true"] { background: var(--anm-soft); color: var(--anm-ink); }
    .seg-main button[aria-checked="true"] { background: var(--anm-surface); box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 3px 10px rgba(0,0,0,.06); }
    .dark .seg-main button[aria-checked="true"] { background: var(--anm-border); box-shadow: none; }
    .seg button:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .links { flex: 1; display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-height: 46px; }
    .link { all: unset; cursor: pointer; padding: 7px 12px; border-radius: 999px; font: 550 calc(13px * var(--tx, 1))/1.2 var(--anm-font); color: var(--anm-muted); }
    .link:hover { background: var(--anm-soft); color: var(--anm-ink); }
    .link:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 1px; }
    .gear { font-size: calc(16px * var(--tx, 1)); padding: 8px; }

    main { padding-top: 8px; }
    section { display: none; }
    .wrap[data-mode="search"] .search, .wrap[data-mode="roulette"] .roulette, .wrap[data-mode="saved"] .saved, .wrap[data-mode="later"] .later, .wrap[data-mode="recent"] .recent { display: block; }
    .art:empty { display: none; }
    .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 780px; margin: 22px auto 0; }
    .chips[hidden] { display: none; }
    .chip { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 8px 15px; border-radius: 999px; font: 550 calc(13.5px * var(--tx, 1))/1.2 var(--anm-font); color: var(--anm-ink);
      background: var(--anm-soft); transition: background .15s ease, color .15s ease; }
    .chip:hover { background: var(--anm-border); }
    /* The plain looks keep the little pictures quiet until you point at one. */
    .plain .chip span { filter: grayscale(1); opacity: .75; transition: filter .15s ease, opacity .15s ease; }
    .plain .chip:is(:hover, :focus-visible, [aria-pressed="true"]) span { filter: none; opacity: 1; }
    .chip[aria-pressed="true"] { background: var(--anm-accent); color: var(--anm-accent-ink); }
    .chip:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .search.has-results .chips { margin-top: 14px; }
    .when { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px; width: max-content; max-width: 100%;
      margin: 16px auto 0; }
    .when-label { padding: 0 6px 0 10px; font: 500 calc(12px * var(--tx, 1))/1.2 var(--anm-font); color: var(--anm-muted); }
    .when button { all: unset; cursor: pointer; padding: 5px 12px; border-radius: 999px; font: 500 calc(12.5px * var(--tx, 1))/1.2 var(--anm-font); color: var(--anm-muted); transition: background .15s ease, color .15s ease; }
    .when button:hover { color: var(--anm-ink); }
    .when button[aria-checked="true"] { background: var(--anm-soft); color: var(--anm-ink); font-weight: 650; }
    .when button:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 1px; }
    .search.has-results .when { margin-top: 12px; }
    @media (max-width: 560px) {
      .when { border-radius: 18px; }
      .when-label { display: none; }
      .when button { padding: 5px 9px; }
    }
    .saved, .later, .recent { padding-top: 28px; }
    .saved-actions { display: flex; justify-content: center; gap: 10px; margin: -6px 0 26px; }
    .saved-actions[hidden] { display: none; }
    :is(.saved, .later, .recent) .grid { margin-top: 0; }
    .saved-actions { flex-wrap: wrap; }
    .saved-actions .btn[hidden] { display: none; }
    .btn.solid { background: var(--anm-accent); color: var(--anm-accent-ink); }
    .hello { margin: 0 0 18px; font: 700 calc(clamp(22px, 2.4vw, 28px) * var(--tx, 1))/1.15 var(--anm-font); text-align: center; letter-spacing: -.02em; }
    :is(.search, .gate) .hello { margin-bottom: 28px; font-size: calc(clamp(27px, 3.3vw, 40px) * var(--tx, 1)); font-weight: 650; letter-spacing: -.03em; text-wrap: balance; }
    .sub { margin: -8px 0 26px; text-align: center; color: var(--anm-muted); font-size: calc(15px * var(--tx, 1)); }

    /* Search */
    .search { padding-top: 17vh; transition: padding-top .35s ease; }
    .search.has-results { padding-top: 28px; }
    .search.has-results .hello { display: none; }
    .bar { display: flex; align-items: center; gap: 8px; max-width: 640px; margin: 0 auto; padding: 7px; background: var(--anm-surface);
      border: 1px solid var(--anm-border); border-radius: 999px; box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 12px 36px rgba(0,0,0,.07); transition: border-color .2s ease, box-shadow .2s ease; }
    .bar:focus-within { border-color: color-mix(in srgb, var(--anm-accent) 25%, var(--anm-border)); box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 16px 44px rgba(0,0,0,.11); }
    .bar > .ic { margin-left: 16px; font-size: calc(17px * var(--tx, 1)); color: var(--anm-muted); }
    .q { all: unset; flex: 1; min-width: 0; padding: 10px 6px; font: 450 calc(18px * var(--tx, 1))/1.3 var(--anm-font); color: var(--anm-ink); }
    .q::placeholder { color: var(--anm-muted); }
    .go { all: unset; cursor: pointer; flex: none; display: grid; place-items: center; width: calc(44px * var(--tx, 1)); height: calc(44px * var(--tx, 1)); border-radius: 50%; background: var(--anm-accent); color: var(--anm-accent-ink);
      font-size: calc(16px * var(--tx, 1)); transition: transform .15s ease; }
    .go:hover { transform: scale(1.05); }
    .clear { all: unset; cursor: pointer; flex: none; width: 34px; height: 34px; align-self: center; display: grid; place-items: center;
      border-radius: 50%; color: var(--anm-muted); font: 400 calc(24px * var(--tx, 1))/1 var(--anm-font); }
    .clear:hover { background: var(--anm-soft); color: var(--anm-ink); }
    .clear:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 1px; }
    .clear[hidden] { display: none; }
    .pager { display: flex; align-items: center; justify-content: center; gap: 14px; }
    .pager .sets { min-width: 84px; text-align: center; }
    .btn:disabled { opacity: .4; cursor: default; }
    .btn.soft:disabled:hover { background: var(--anm-soft); }
    .go:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .status { text-align: center; color: var(--anm-muted); font-size: calc(15px * var(--tx, 1)); margin: 18px 0 0; min-height: 1px; }
    .status:empty { margin: 0; }
    .more { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 26px; }
    .note { margin: 0; color: var(--anm-muted); font-size: calc(14px * var(--tx, 1)); text-align: center; }
    .sets { color: var(--anm-muted); font-size: calc(12.5px * var(--tx, 1)); }
    .btn { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: .5em; padding: 10px 20px; border-radius: 999px; font: 600 calc(14px * var(--tx, 1))/1.2 var(--anm-font); }
    .btn.soft { background: var(--anm-soft); color: var(--anm-ink); transition: background .15s ease; }
    .btn.soft:hover { background: var(--anm-border); }
    .btn:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }

    /* Cards */
    .grid { --cols: 4; display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 22px; margin-top: 28px; }
    .roulette .grid { margin-top: 0; }
    .grid.solo { max-width: min(640px, calc((100vh - 330px) * 16 / 9)); min-width: min(100%, 360px); margin-left: auto; margin-right: auto; }
    .card { position: relative; min-width: 0; }
    .card.deal { animation: deal .35s ease-out both; animation-delay: calc(var(--i, 0) * 50ms); } /* a fresh spin */
    .card.leaving { transition: opacity .2s ease, transform .2s ease; opacity: 0; transform: scale(.94); }
    @keyframes deal { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    .acts { position: absolute; z-index: 1; top: calc(8px + var(--card-pad, 0px)); right: calc(8px + var(--card-pad, 0px)); display: flex; gap: 6px; }
    .nope, .star, .put { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 50%;
      display: grid; place-items: center; background: rgba(20,20,20,.55); color: #fff; opacity: 0;
      transition: opacity .15s ease, background .15s ease, transform .15s ease; backdrop-filter: blur(4px); }
    .nope svg, .star svg, .put svg { width: 17px; height: 17px; }
    .star svg { fill: none; }
    .card:hover .nope, .nope:focus-visible, .card:hover .star, .star:focus-visible, .star.on, .card:hover .put, .put:focus-visible, .put.on { opacity: 1; }
    .acts:focus-within :is(.nope, .star, .put) { opacity: 1; }
    @media (hover: none) { .nope, .star, .put { opacity: .8; } }
    .star:hover, .put:hover { background: rgba(20,20,20,.75); transform: scale(1.08); }
    /* On the list: a filled blue clock, the way a saved star fills in gold. */
    .put.on { color: #5cc4ff; }
    .put.on svg circle { fill: currentColor; }
    .put.on svg path { stroke: #10222e; }
    .put:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .card.seen .thumb img { opacity: .45; }
    .later .when { margin: -6px auto 16px; }
    .later .sub { margin-top: 0; }
    .star.on { color: #ffc531; }
    .star.on svg { fill: currentColor; }
    .star:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .nope:hover { background: #d93f5e; transform: scale(1.08); }
    .nope:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    .ghost .thumb { box-shadow: none; }
    .ghost .thumb, .bone { background: linear-gradient(90deg, var(--anm-soft) 0%, var(--anm-border) 50%, var(--anm-soft) 100%);
      background-size: 200% 100%; animation: shimmer 1.1s linear infinite; }
    .bone { height: 14px; border-radius: 7px; margin-top: 12px; width: 90%; }
    .bone.short { width: 55%; margin-top: 8px; }
    @keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }

    /* Roulette */
    /* Everything sits in the middle of the page (and scrolls as usual when it doesn't fit). */
    .wrap[data-mode="roulette"] { display: flex; flex-direction: column; padding-bottom: 40px; }
    .wrap[data-mode="roulette"] main { flex: 1; display: flex; flex-direction: column; }
    .wrap[data-mode="roulette"] .roulette { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 16px 0 92px; } /* as much room below as the tabs take above */
    .wrap[data-mode="roulette"] .roulette:has(.solo) { padding-bottom: 0; } /* one big video needs that room */
    .roulette > * { width: 100%; }
    .hit-row { display: flex; flex-direction: column; align-items: center; gap: 14px; margin-top: 36px; }
    .hit-spot { position: relative; }
    .hit-tip { position: absolute; z-index: 5; bottom: calc(100% + 12px); left: 50%; transform: translateX(-50%); box-sizing: border-box; width: max-content; max-width: min(340px, 86vw); margin: 0; padding: 9px 15px;
      border-radius: 12px; background: var(--anm-ink); color: var(--anm-bg); font-size: calc(14px * var(--tx, 1)); font-weight: 600; line-height: 1.4; text-align: center; box-shadow: 0 6px 20px rgba(0,0,0,.2); pointer-events: none; }
    .hit-tip[hidden] { display: none; }
    .hit { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 12px; padding: 17px 44px; border-radius: 999px;
      background: var(--anm-accent); color: var(--anm-accent-ink); font: 700 calc(20px * var(--tx, 1))/1 var(--anm-font); letter-spacing: -.01em;
      box-shadow: 0 12px 30px rgba(0,0,0,.16);
      transition: transform .12s ease, box-shadow .12s ease, filter .15s ease; }
    .hit:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.04); }
    .hit:active:not(:disabled) { transform: translateY(1px); box-shadow: 0 5px 14px rgba(0,0,0,.14); }
    .hit:focus-visible { outline: 4px solid var(--anm-accent); outline-offset: 6px; }
    .hit:disabled { cursor: default; }
    .hit.out { background: var(--anm-soft); color: var(--anm-muted); box-shadow: none; border: 2px dashed var(--anm-border); }
    .die { font-size: 25px; display: inline-block; }
    .hit.rolling .die { animation: roll .65s cubic-bezier(.3,.6,.4,1) infinite; }
    @keyframes roll { 0% { transform: rotate(0) scale(1); } 50% { transform: rotate(200deg) scale(1.2); } 100% { transform: rotate(360deg) scale(1); } }
    .spins { display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--anm-muted); font-size: calc(14px * var(--tx, 1)); font-weight: 600; }
    .dots { display: flex; gap: 6px; }
    .dots i { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--anm-accent); }
    .dots i.on { background: var(--anm-accent); }

    /* Toast + back pill */
    .toast { position: fixed; left: 0; right: 0; bottom: 24px; margin: 0 auto; width: max-content; display: flex; align-items: center; gap: 14px;
      padding: 10px 10px 10px 18px; border-radius: 999px; background: var(--anm-ink); color: var(--anm-bg);
      box-shadow: 0 8px 28px rgba(0,0,0,.22); font: 600 calc(14px * var(--tx, 1))/1.3 var(--anm-font); max-width: calc(100vw - 32px); animation: deal .25s ease both; }
    .toast[hidden] { display: none; }
    .undo { all: unset; cursor: pointer; padding: 6px 14px; border-radius: 999px; background: var(--anm-accent); color: var(--anm-accent-ink); font-weight: 750; }
    .undo[hidden] { display: none; }
    .undo:focus-visible { outline: 3px solid var(--anm-bg); outline-offset: 1px; }
    .back-pill.small .back-text { display: none; }
    .back-pill { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; height: 36px; padding: 0 14px; border-radius: 999px; background: var(--anm-accent); color: var(--anm-accent-ink);
      font: 750 calc(14px * var(--tx, 1))/1 var(--anm-font); box-shadow: 0 6px 20px rgba(0,0,0,.2); }
    .back-pill:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 3px; }

    /* Thumbnail size (Customize it yourself → Picture). Medium is the grid as it is; the others change how many fit in a row. */
    [data-thumb="s"] .grid { grid-template-columns: repeat(var(--small, 5), minmax(0, 1fr)); min-width: 0; max-width: calc(var(--small, 5) * 210px - 22px); margin-left: auto; margin-right: auto; }
    [data-thumb="s"] .grid.solo { max-width: 400px; }
    [data-thumb="l"] .grid { --n: max(1, var(--cols) - 1); }
    [data-thumb="xl"] .grid { --n: max(1, var(--cols) - 2); }
    :is([data-thumb="l"], [data-thumb="xl"]) .grid { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); margin-left: auto; margin-right: auto; }
    [data-thumb="l"] .grid { max-width: calc(800px + (var(--n) - 1) * 9999px); } /* one in a row: not wall to wall */
    [data-thumb="xl"] .grid { max-width: calc(940px + (var(--n) - 1) * 9999px); }
    @media (min-width: 861px) { :is([data-thumb="l"], [data-thumb="xl"]) .recent .grid { --n: 4; } } /* always one row */
    @media (max-width: 860px) {
      [data-thumb="s"] .grid { grid-template-columns: repeat(min(var(--small, 5), 3), minmax(0, 1fr)); }
      [data-thumb="l"] .grid { --n: min(max(1, var(--cols) - 1), 2); }
      [data-thumb="xl"] .grid { --n: 1; }
    }
    @media (max-width: 560px) {
      [data-thumb="s"] .grid { grid-template-columns: repeat(min(var(--small, 5), 2), minmax(0, 1fr)); }
      :is([data-thumb="l"], [data-thumb="xl"]) .grid { --n: 1; }
    }

    @media (max-width: 860px) {
      .grid { grid-template-columns: repeat(min(var(--cols), 2), minmax(0, 1fr)); }
      .peek-btn { display: none; }
    }
    @media (max-width: 560px) {
      .wrap { padding: 16px 16px 70px; }
      .top { flex-wrap: wrap; }
      .seg { order: 3; width: 100%; }
      .seg-main { width: 100%; }
      .seg-main button { flex: 1; min-width: 0; padding: 11px 10px; font-size: calc(16px * var(--tx, 1)); }
      .brand b { display: none; }
      .grid { grid-template-columns: minmax(0, 1fr); }
      .hit { padding: 18px 36px; font-size: calc(21px * var(--tx, 1)); }
    }
    @media (prefers-reduced-motion: reduce) {
      .card.deal, .toast { animation: none; }
      .hit.rolling .die { animation: none; }
      .search { transition: none; }
    }`,

  END_CSS: `
    :host { all: initial; position: fixed; inset: 0; z-index: 2147483100; display: grid; place-items: center; font-family: var(--anm-font); }
    * { box-sizing: border-box; }
    .scrim { position: absolute; inset: 0; background: color-mix(in srgb, var(--anm-bg) 55%, transparent); backdrop-filter: blur(6px);
      animation: fade .3s ease both; }
    .card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 28px 34px 24px;
      border-radius: calc(var(--anm-radius) + 8px); background: var(--anm-surface); color: var(--anm-ink); border: 1.5px solid var(--anm-border);
      box-shadow: 0 24px 60px rgba(0,0,0,.22); animation: pop .35s cubic-bezier(.2,.8,.3,1.2) both; min-width: 300px; }
    .ring { position: relative; width: 96px; height: 96px; margin-bottom: 8px; }
    .ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    .ring circle { fill: none; stroke-width: 6; }
    .track { stroke: var(--anm-soft); }
    .prog { stroke: var(--anm-accent); stroke-linecap: round; stroke-dasharray: 213.63; stroke-dashoffset: 0; animation: drain 10s linear forwards; }
    .n { position: absolute; inset: 0; display: grid; place-items: center; font: 800 30px/1 var(--anm-font); font-variant-numeric: tabular-nums; }
    .t { margin: 0; font: 750 calc(17px * var(--tx, 1))/1.3 var(--anm-font); }
    .d { margin: 0; color: var(--anm-muted); font: 500 calc(14px * var(--tx, 1))/1.3 var(--anm-font); }
    .btns { display: flex; gap: 8px; margin-top: 14px; }
    button { all: unset; cursor: pointer; padding: 10px 20px; border-radius: 999px; font: 700 calc(14px * var(--tx, 1))/1 var(--anm-font); }
    .now { background: var(--anm-accent); color: var(--anm-accent-ink); }
    .stay { background: var(--anm-soft); color: var(--anm-ink); }
    button:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    @keyframes drain { to { stroke-dashoffset: 213.63; } }
    @keyframes fade { from { opacity: 0; } }
    @keyframes pop { from { opacity: 0; transform: scale(.92); } }
    @media (prefers-reduced-motion: reduce) { .scrim, .card { animation: none; } }`,

  BAR_CSS: `
    :host { all: initial; position: fixed; top: 0; left: 0; right: 0; z-index: 2147482000; display: block; font-family: var(--anm-font); }
    * { box-sizing: border-box; }
    /* No strip across the window: just the title and quiet icons on the page's own background, in line with the video. */
    /* It rests right on top of the video. All the space above the video brings it up. */
    .edge { height: max(64px, var(--top, 64px)); display: flex; flex-direction: column; justify-content: flex-end; }
    .bar { position: relative; z-index: 1; pointer-events: none; display: flex; align-items: center; gap: 4px; padding-bottom: 10px !important; color: var(--anm-ink); transition: opacity .3s ease;
      padding: 0 max(24px, min(var(--right, 32px), 50vw - 380px)) 0 max(24px, min(var(--left, 32px), 50vw - 380px)); }
    :host(.collapsed) { top: auto; right: auto; bottom: 16px; left: 16px; }
    :host(.collapsed) :is(.edge, .side) { display: none; }
    .bar > * { pointer-events: auto; }
    :host(.tucked:not(.open)) .bar { opacity: 0; }
    :host(.tucked:not(.open)) .bar > * { pointer-events: none; }
    :host(:not(.collapsed)) .pill { display: none; }
    button { all: unset; cursor: pointer; font: inherit; }
    button:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    /* The spaces either side of the video. Nothing to see until the pointer is there. */
    .side { position: fixed; top: 0; bottom: 0; }
    .back { left: 0; bottom: var(--low, 0px); width: max(24px, calc(var(--left, 32px) - 8px)); }
    .chat { right: 0; width: max(24px, calc(var(--right, 32px) - 8px)); }
    /* For the moving line, it's the space under the video instead. */
    :host(.under) .chat { top: auto; left: max(24px, calc(var(--left, 32px) - 8px)); width: auto; height: max(24px, calc(var(--under, 32px) - 8px)); }
    :host(.under) .chat .hint { top: 50%; left: 0; right: max(0px, calc(var(--right, 32px) - 8px)); }
    .side:focus-visible { outline: none; }
    .hint { position: absolute; top: var(--y, 50%); left: 0; right: 0; transform: translateY(-50%); color: var(--anm-ink); font: 600 calc(13px * var(--tx, 1))/1.2 var(--anm-font);
      text-align: center; opacity: 0; transition: opacity .2s ease; pointer-events: none; }
    .back .hint { left: var(--in-left, 0px); }
    .chat .hint { left: -6px; right: max(6px, var(--in-right, 0px)); }
    :host(.slim) .chat .hint { writing-mode: vertical-rl; display: grid; place-items: center; }
    .side:is(:hover, :focus-visible) .hint, :host(.near-left) .back .hint, :host(.near-right) .chat .hint { opacity: 1; }
    .side:focus-visible .hint { text-decoration: underline; text-underline-offset: 3px; }
    @media (hover: none) { .hint { opacity: .8; } }
    .side[hidden] { display: none; }
    .info { flex: 1; min-width: 0; }
    .info { padding-right: 16px; }
    .t { font: 650 calc(14px * var(--tx, 1))/1.3 var(--anm-font); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .c { font: 500 calc(13px * var(--tx, 1))/1.3 var(--anm-font); color: var(--anm-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nope { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--anm-muted); }
    .nope svg { width: 18px; height: 18px; }
    .nope:hover { color: #d93f5e; background: var(--anm-soft); }
    .nope.done { width: auto; height: auto; padding: 8px 14px; border-radius: 999px; font: 650 calc(13px * var(--tx, 1))/1 var(--anm-font); color: var(--anm-ink); background: var(--anm-soft); }
    .nope.done:hover { color: var(--anm-ink); }
    .nope[hidden], .save[hidden], .put[hidden] { display: none; }
    .save, .put { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--anm-muted); }
    .save svg, .put svg { width: 19px; height: 19px; fill: none; }
    .save:hover, .put:hover { background: var(--anm-soft); color: var(--anm-ink); }
    .save-label, .put-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .put.on svg circle { fill: #5cc4ff; stroke: #1c8fd1; }
    .put.on svg path { stroke: #10222e; }
    .save.on svg { fill: #ffc531; color: #e0a800; }
    .clock { flex: none; padding: 8px 12px; border-radius: 999px; background: var(--anm-soft); font: 700 calc(13px * var(--tx, 1))/1 var(--anm-font); font-variant-numeric: tabular-nums; }
    .clock[hidden], .full[hidden] { display: none; }
    .full { flex: none; padding: 8px 12px; border-radius: 999px; font: 600 calc(13px * var(--tx, 1))/1 var(--anm-font); color: var(--anm-muted); }
    .full:hover { background: var(--anm-soft); color: var(--anm-ink); }
    .pill { padding: 10px 16px; border-radius: 999px; background: var(--anm-accent); color: var(--anm-accent-ink); font: 750 calc(14px * var(--tx, 1))/1 var(--anm-font);
      box-shadow: 0 6px 20px rgba(0,0,0,.2); }
    @media (max-width: 560px) { .bar { padding: 0 12px; } .full { display: none; } }`
};

Object.assign(ANM.YTFocus, ANM.YTStrict, ANM.YTStart, ANM.YTComments);
ANM.YTFocus.early();
