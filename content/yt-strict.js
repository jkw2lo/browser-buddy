// Extra focus: stricter formats of YouTube Focus (Settings → YouTube → YouTube Focus → Extra focus).
//  - one: "One thing". Search, three results, one video. When it ends (or you leave it after a minute),
//    YouTube rests for a while (ytStrictRest minutes).
//  - list: "My list only". Just Watch later and Saved, lined up to fit the time you have.
//  - timed: "Timed session". Pick a length first; videos only play inside a session.
// While one is on, YouTube's browsing pages (Subscriptions, channels, Shorts…) are covered too, and
// "Regular YouTube" and ending a session early take a 10-second hold.
// These are mixed into ANM.YTFocus at the end of yt-focus.js, so `this` is YTFocus throughout.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YTStrict = {
  STRICT_KEY: 'ytStrictState',           // chrome.storage.local: { one: {id, last}, session: {endsAt, mins, extended}, listTab, fit }
  STRICT_HINT_KEY: 'anm-yt-focus-strict', // localStorage: cover browsing pages right away on the next page load
  HOLD_SECONDS: 10,
  ONE_SECONDS: 60,                       // One thing: played this long (or to the end) makes it "the one"
  SESSION_CHOICES: [15, 25, 45, 60, 90],
  FIT_CHOICES: [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [0, 'Show all']],
  // YouTube's pages for browsing. Playlists, history, your library and account pages are left alone.
  BROWSE_PAGES: /^\/(feed\/(subscriptions|trending|explore|channels|storefront)|shorts|gaming|hashtag|channel|c|user|@[^/]+)(\/|$)/,

  /* ---------- state ---------- */

  // off (null) | one | list | timed
  strictKind() {
    const s = this.settings;
    return s && s.ytFocusOn && ['one', 'list', 'timed'].includes(s.ytStrict) ? s.ytStrict : null;
  },

  // For pageFor(): before settings are read, go by what was on last time.
  coversBrowsing(path) {
    if (!this.BROWSE_PAGES.test(path)) return false;
    if (this.settings) return !!this.strictKind();
    try { return localStorage.getItem(this.STRICT_HINT_KEY) === 'on'; } catch (e) { return false; }
  },

  async startStrict() {
    if (ANM.hasChromeStorage) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes[this.STRICT_KEY]) return;
        this.strict = changes[this.STRICT_KEY].newValue || {};
        this.strictTick();
      });
    }
    // A covered video stays paused, whatever tries to play it.
    document.addEventListener('play', (e) => { if (this.covering && e.target instanceof HTMLMediaElement) e.target.pause(); }, true);
    this.strict = await this.readLocal(this.STRICT_KEY, {});
    setInterval(() => this.strictTick(), 1000);
    this.route();
  },

  writeStrict(patch) {
    this.strict = { ...this.strict, ...patch };
    return this.writeLocal(this.STRICT_KEY, this.strict);
  },

  restEnds() {
    const one = this.strict && this.strict.one;
    return one ? one.last + Math.max(1, +this.settings.ytStrictRest || 30) * 60e3 : 0;
  },

  sessionLeft() {
    const ses = this.strict && this.strict.session;
    return ses ? Math.max(0, ses.endsAt - Date.now()) : 0;
  },

  // What stands in the way of this page: 'rest' (One thing is done), 'timer' (no session running) or ''.
  strictGate() {
    const kind = this.strictKind();
    if (!kind || !this.strict || this.peek) return '';
    if (kind === 'one' && Date.now() < this.restEnds()) {
      const v = this.isWatchPage() ? new URLSearchParams(location.search).get('v') : '';
      return v && v === this.strict.one.id ? '' : 'rest';
    }
    if (kind === 'timed' && !this.sessionLeft()) return 'timer';
    return '';
  },

  strictTick() {
    if (!this.strictKind() || !this.strict) return;
    if (this.strictGate() !== this.lastGate) this.route();
    else this.paintStrict();
  },

  // Called while a video plays: `played` is how long this one has been watched (ms).
  strictPlayed(id, played, ended) {
    if (this.strictKind() !== 'one' || !this.strict || this.peek || !id || this.strictGate()) return;
    if (!ended && played < this.ONE_SECONDS * 1000) return;
    const one = this.strict.one, now = Date.now();
    if (!ended && one && one.id === id && now - one.last < 15e3) return;
    this.writeStrict({ one: { id, last: now } });
    this.paintStrict();
  },

  // While a video page (or a browsing page) is covered, nothing on it plays.
  setCovering(on) {
    if (on === !!this.covering) return;
    this.covering = on;
    if (on) {
      this.cancelEndRing();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      document.querySelectorAll('video, audio').forEach((m) => { if (!m.paused) m.pause(); });
    } else if (this.isWatchPage()) {
      const v = document.querySelector('#movie_player video');
      if (v && !v.ended) { const p = v.play(); if (p) p.catch(() => {}); }
    }
  },

  /* ---------- hold to confirm ---------- */

  // A button that acts after being held (pointer, Space or Enter). `when()` false: it's not a hold button now.
  holdable(btn, when, done) {
    let timer = 0;
    const stop = () => { clearTimeout(timer); timer = 0; btn.classList.remove('holding'); };
    const start = () => {
      if (timer || !when()) return;
      btn.style.setProperty('--hold', this.HOLD_SECONDS + 's');
      btn.classList.add('holding');
      timer = setTimeout(() => { stop(); done(); }, this.HOLD_SECONDS * 1000);
    };
    btn.anmHold = { start, stop };
    btn.addEventListener('pointerdown', (e) => { if (e.button === 0) start(); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) btn.addEventListener(ev, stop);
    btn.addEventListener('contextmenu', (e) => { if (timer) e.preventDefault(); });
  },

  // Keys never reach the Focus screen's own buttons (see early()), so held keys are passed on here.
  holdKey(e, root) {
    const b = root && root.activeElement;
    if (!b || !b.anmHold || (e.key !== ' ' && e.key !== 'Enter')) return;
    if (e.type === 'keydown' && !e.repeat) b.anmHold.start();
    if (e.type === 'keyup') b.anmHold.stop();
  },

  /* ---------- on the Focus screen ---------- */

  STRICT_HTML: `
          <section class="gate" aria-label="Extra focus">
            <h1 class="hello gate-title"></h1>
            <p class="sub gate-sub"></p>
            <div class="chips gate-choices" role="group" aria-label="Session length"></div>
            <div class="saved-actions gate-actions">
              <button type="button" class="btn solid gate-main"></button>
              <button type="button" class="btn soft hold gate-hold"></button>
            </div>
          </section>`,

  FIT_HTML: `
            <div class="fit" hidden>
              <span class="fit-label">How long have you got?</span>
              <div class="chips fit-choices" role="group" aria-label="How long have you got?"></div>
            </div>`,

  wireStrict() {
    const strictOn = () => !!this.strictKind();
    // One button at the top right: ends a session early, or (otherwise) shows regular YouTube.
    this.holdable(this.$('.peek-btn'), strictOn, () => {
      if (this.strictKind() === 'timed' && this.sessionLeft()) this.endSession();
      else { this.peek = true; this.route(); }
    });
    this.holdable(this.$('.gate-hold'), strictOn, () => { this.writeStrict({ one: null }); this.route(); });
    this.$('.gate-main').addEventListener('click', () => {
      const st = this.strict;
      if (this.lastGate === 'rest' && st.one) location.href = '/watch?v=' + encodeURIComponent(st.one.id);
      else if (this.lastGate === 'timer' && st.session) {
        this.writeStrict({ session: { ...st.session, endsAt: Date.now() + 5 * 60e3, extended: true } });
        this.route();
      }
    });
    for (const m of this.SESSION_CHOICES) {
      this.$('.gate-choices').appendChild(this.chip(`${m} min`, () => {
        this.writeStrict({ session: { endsAt: Date.now() + m * 60e3, mins: m, extended: false } });
        this.route();
      }));
    }
    this.root.querySelectorAll('.fit-choices').forEach((box) => {
      for (const [mins, label] of this.FIT_CHOICES) {
        const b = this.chip(label, () => { this.fitOrder = null; this.writeStrict({ fit: mins }); this.renderList(); });
        b.dataset.fit = mins;
        box.appendChild(b);
      }
    });
  },

  chip(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  },

  endSession() {
    this.writeStrict({ session: null });
    this.route();
  },

  // Which tab the Focus screen opens on: the format's own, or `mode` when it has no say.
  strictMode(mode) {
    if (this.strictGate()) return 'gate';
    const kind = this.strictKind();
    if (kind === 'one') return 'search';
    if (kind === 'list') return this.strict.listTab === 'saved' ? 'saved' : 'later';
    return mode;
  },

  renderGate() {
    const st = this.strict, gate = this.lastGate, rest = gate === 'rest';
    const ses = st.session;
    // A session that ran out in the last 10 minutes: "Time's up". Otherwise it's a fresh start.
    const up = !rest && ses && Date.now() - ses.endsAt < 10 * 60e3;
    this.$('.gate-title').textContent = rest ? 'All done' : up ? "Time's up" : 'How long do you want?';
    this.$('.gate-choices').hidden = rest;
    const main = this.$('.gate-main');
    main.hidden = rest ? false : !up || !!ses.extended;
    main.textContent = rest ? 'Back to your video' : '5 more minutes';
    const hold = this.$('.gate-hold');
    hold.hidden = !rest;
    hold.textContent = `Hold ${this.HOLD_SECONDS} seconds for another video`;
    this.$('.gate-actions').hidden = main.hidden && hold.hidden;
    if (!rest) {
      this.$('.gate-sub').textContent = up ? `That was your ${ses.mins} minutes. Need another session?`
        : this.page === 'watch' ? 'Pick a length and the video starts. It stops when the time is up.'
        : 'Pick a length, then choose something to put on. It stops when the time is up.';
    }
  },

  clockText(ms) {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), two = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
  },

  // Everything that changes with the format or the clock, on the Focus screen and the player bar.
  paintStrict() {
    const kind = this.strictKind(), left = kind === 'timed' ? this.sessionLeft() : 0;
    const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
    if (this.root) {
      this.wrap.dataset.strict = kind || '';
      const clock = this.$('.clock'), peek = this.$('.peek-btn');
      clock.hidden = !left;
      if (left) set(clock, this.clockText(left) + ' left');
      peek.classList.toggle('hold', !!kind);
      set(peek, !kind ? 'Regular YouTube' : left ? 'Hold to end early' : 'Hold for regular YouTube');
      peek.title = !kind ? 'Show regular YouTube for now (the 🎯 Focus button brings this back)'
        : `Hold for ${this.HOLD_SECONDS} seconds`;
      if (this.lastGate === 'rest' && this.strict.one) {
        const mins = Math.max(1, Math.ceil((this.restEnds() - Date.now()) / 60e3));
        const at = new Date(this.restEnds()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        set(this.$('.gate-sub'), `You got what you came for. YouTube is back at ${at} (${mins} min).`);
      }
    }
    if (this.barRoot) {
      const clock = this.barRoot.querySelector('.clock');
      clock.hidden = !left;
      if (left) set(clock, this.clockText(left) + ' left');
      this.barRoot.querySelector('.full').hidden = !!kind && !this.peek;
      const one = kind === 'one' && !this.peek && this.strict && this.strict.one;
      const done = !!(one && one.id === new URLSearchParams(location.search).get('v') && Date.now() < this.restEnds());
      set(this.barRoot.querySelector('.back-label'), done ? "I'm done" : 'Focus');
      this.barRoot.querySelector('.back-arrow').textContent = done ? '✓' : '←';
    }
  },

  /* ---------- My list only: videos that fit the time you have ---------- */

  fitMinutes() {
    if (this.strictKind() !== 'list') return 0;
    const f = this.strict && this.strict.fit;
    return f === undefined || f === null ? 30 : +f;
  },

  // "1:05:48" → 3948. 0 = unknown (live, or no length).
  seconds(length) {
    return /^\d+(:\d{1,2}){1,2}$/.test(String(length || '').trim()) ? String(length).trim().split(':').reduce((t, x) => t * 60 + +x, 0) : 0;
  },

  // Goes down the list (or a shuffled order of it) taking each video that still fits.
  lineUp(list) {
    const budget = this.fitMinutes() * 60;
    if (!budget) return { videos: list, secs: 0 };
    let order = list;
    if (this.fitOrder) {
      const at = new Map(this.fitOrder.map((id, i) => [id, i]));
      order = [...list].sort((a, b) => (at.has(a.id) ? at.get(a.id) : 1e9) - (at.has(b.id) ? at.get(b.id) : 1e9));
    }
    const videos = [];
    let secs = 0;
    for (const v of order) {
      const n = this.seconds(v.length);
      if (n && secs + n <= budget) { videos.push(v); secs += n; }
      if (videos.length >= 50) break; // the most a temporary playlist takes
    }
    return { videos, secs };
  },

  // The time row, and the buttons and words that go with it, for a list section. Returns what to show.
  renderFit(sec, list, play, shuffle) {
    const strict = this.strictKind() === 'list', fit = this.fitMinutes();
    const { videos, secs } = this.lineUp(list);
    sec.querySelector('.fit').hidden = !strict || !list.length;
    sec.querySelectorAll('.fit-choices .chip').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.fit === fit)));
    play.textContent = fit ? `▶ Play these, ${Math.max(1, Math.round(secs / 60))} min` : '▶ Play all';
    shuffle.textContent = fit ? '🔀 Different ones' : '🔀 Shuffle';
    play.hidden = fit ? !videos.length : list.length < 2;
    shuffle.hidden = list.length < 2;
    const none = fit && list.length && !videos.length ? `Nothing on this list fits in ${this.FIT_CHOICES.find(([m]) => m === fit)[1]}. Try a longer time.` : '';
    return { videos, none };
  },

  reshuffleFit(list) {
    this.fitOrder = this.shuffle(list.map((v) => v.id));
    this.renderList();
  },

  renderList() {
    if (this.mode === 'saved') this.renderSaved();
    else if (this.mode === 'later') this.renderLater();
  },

  STRICT_CSS: `
    .wrap[data-mode="gate"] .gate { display: block; }
    .gate { padding-top: 22vh; }
    .gate .gate-actions { margin-top: 26px; }
    .wrap[data-mode="gate"] .seg, .wrap[data-strict="one"] .seg { display: none; }
    .wrap[data-strict="list"] .seg :is([data-mode="search"], [data-mode="roulette"]) { display: none; }
    .wrap[data-strict="one"] .search :is(.chips, .when) { display: none; }
    .clock { align-self: center; padding: 7px 12px; border-radius: 999px; background: var(--anm-soft); font: 700 13px/1.2 var(--anm-font); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .clock[hidden], .fit[hidden] { display: none; }
    .fit { margin: -8px 0 22px; text-align: center; }
    .fit-label { font: 600 14px/1.3 var(--anm-font); color: var(--anm-muted); }
    .fit .chips { margin-top: 10px; }
    .hold { position: relative; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; white-space: nowrap; }
    .hold::after { content: ""; position: absolute; inset: 0; background: var(--anm-accent); opacity: .3; transform: scaleX(0); transform-origin: left; }
    .hold.holding::after { transform: scaleX(1); transition: transform var(--hold, 10s) linear; }
    @media (max-width: 860px) { .peek-btn.hold { display: block; } }`
};
