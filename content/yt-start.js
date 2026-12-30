// Videos that start by themselves. Chrome doesn't let a page play sound until you've clicked or pressed
// something in it, so a video opened in a new tab (or in a YouTube tab you hadn't touched yet) sits at
// 0:00. Starting without sound is allowed: do that, say so, and turn the sound on at your first click or key.
// Only for a video that never started. One you paused, or one that's covered (yt-strict.js), is left alone.
// Mixed into ANM.YTFocus at the end of yt-focus.js.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YTStart = {
  START_WAIT: 700, // YouTube gets this long to start it itself
  LOAD_WAIT: 3000, // ...and this long if it's still loading
  START_TRIES: 4,
  SWAP_WAIT: 15e3, // a new video's picture arrives within this long of its address
  STARTED_MS: 1000, // played this long: it started, so a pause after that is yours

  watchStart() {
    setInterval(() => this.startStuck(), 250);
    for (const ev of ['pointerdown', 'keydown', 'click']) window.addEventListener(ev, (e) => { this.noteTouch(e); this.soundOn(e); }, true);
  },

  // You pressed play/pause (or anything on the player) yourself: whatever it does now is your choice.
  noteTouch(e) {
    if (!e.isTrusted || this.quiet) return;
    const t = e.target instanceof Element ? e.target : null;
    if (e.type === 'keydown' ? /^( |k|MediaPlayPause|MediaPause|MediaStop)$/i.test(e.key) && !(t && t.closest('input, textarea, [contenteditable]')) : t && t.closest('#movie_player')) this.startTouched = true;
  },

  startFresh(id) {
    this.startId = id;
    this.startAt = Date.now();
    this.startTouched = this.afterAd = false;
    this.startTries = this.stuckSince = this.playedMs = 0;
  },

  // An ad just ended (video.js). Turning the sound back on makes Chrome pause the video if you haven't
  // clicked anything yet, so treat it as one that still has to start.
  adEnded(v) {
    this.startFresh(this.isWatchPage() ? new URLSearchParams(location.search).get('v') : '');
    this.afterAd = true;
    if (v.paused) this.stuckSince = 1; // no need to wait
    this.startStuck();
  },

  startStuck() {
    if (this.quiet) this.paintQuiet();
    const s = this.settings, id = this.isWatchPage() ? new URLSearchParams(location.search).get('v') : '';
    if (id !== this.startId) this.startFresh(id);
    const p = s && id && document.querySelector('ytd-watch-flexy #movie_player');
    const v = p && p.querySelector('video');
    if (!v || p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')) { this.stuckSince = 0; return; }
    // Going from one video to the next, the old one can play on for a moment under the new address.
    const src = v.currentSrc || v.src;
    if (src !== this.startSrc) {
      this.startSrc = src;
      if (Date.now() - this.startAt < this.SWAP_WAIT) this.startFresh(id);
    }
    if (!v.paused && v.currentTime !== this.lastTime) this.playedMs += 250;
    this.lastTime = v.currentTime;
    const unstarted = p.classList.contains('unstarted-mode') || this.playedMs < this.STARTED_MS;
    const stuck = v.paused && !v.ended && unstarted && (s.ytFocusOn || this.afterAd) && !this.startTouched && !this.starting &&
      !this.covering && this.startTries < this.START_TRIES && document.visibilityState === 'visible';
    if (!stuck) { this.stuckSince = 0; return; }
    if (!this.stuckSince) this.stuckSince = Date.now();
    if (Date.now() - this.stuckSince < (v.readyState >= 3 ? this.START_WAIT : this.LOAD_WAIT)) return;
    this.stuckSince = 0;
    this.starting = true;
    this.startVideo(v, p, ++this.startTries).finally(() => { this.starting = false; });
  },

  async startVideo(v, p, tries) {
    const press = () => { const b = p.querySelector('.ytp-play-button'); if (b) b.click(); };
    if (!v.currentSrc && !v.src) return press(); // YouTube hasn't loaded anything: only its own button does that
    // play() can wait forever on a video with nothing loaded: move on to the next try after a while.
    const play = () => Promise.race([v.play(), new Promise((ok, no) => setTimeout(() => no(new Error('slow')), 4000))]);
    const id = this.startId;
    try {
      await play();
    } catch (e) {
      if (this.covering || this.startTouched || id !== this.startId) return;
      if (e.name === 'NotAllowedError' && !v.muted) {
        v.muted = true;
        try { await play(); } catch (e2) { if (v.paused) v.muted = false; return; }
        this.quiet = v;
        this.paintQuiet();
      } else if (tries > 1 && v.paused) {
        // play() keeps being interrupted: press YouTube's own play button.
        press();
      }
    }
  },

  // Your first click or key. If it lands on the picture (or on mute) it only turns the sound on, rather
  // than pausing the video (or muting it again) in the same go.
  soundOn(e) {
    if (this.swallow && e.type === 'click') {
      this.swallow = false;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.type === 'pointerdown') this.swallow = false;
    const v = this.quiet;
    if (!v || !e.isTrusted || !(navigator.userActivation && navigator.userActivation.isActive)) return; // (Esc and Shift don't count)
    this.quiet = null;
    this.paintQuiet();
    v.muted = false;
    if (ANM.Video && ANM.Video.inAd) ANM.Video.saved.muted = false; // an ad is playing: sound comes back after it
    const t = e.target instanceof Element ? e.target : null;
    if (e.type === 'keydown') {
      if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey && !(t && t.closest('input, textarea, [contenteditable]'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    } else if (e.type === 'pointerdown' && e.button === 0) {
      this.swallow = !!(t && (t === v || t.matches('anm-sound') || t.closest('.ytp-mute-button')));
    }
  },

  // The note on the video while it plays without sound.
  paintQuiet() {
    const v = this.quiet;
    if (v && (!v.isConnected || !v.muted || !this.isWatchPage())) this.quiet = null; // you turned it on some other way
    const player = this.quiet && v.closest('#movie_player');
    if (!player) { if (this.quietNote) this.quietNote.remove(); return; }
    if (!this.quietNote) {
      this.quietNote = document.createElement('anm-sound');
      this.quietNote.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host { all: initial; position: absolute; z-index: 60; top: 18px; left: 50%; transform: translateX(-50%); }
        button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 8px; white-space: nowrap; padding: 9px 16px 9px 13px; border-radius: 999px;
          background: rgba(15, 15, 15, .82); color: #fff; font: 600 14px/1.3 system-ui, sans-serif; box-shadow: 0 2px 12px rgba(0, 0, 0, .3); }
        button:hover { background: #000; } button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
        svg { width: 18px; height: 18px; }
      </style><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5"/></svg>Click the video for sound</button>`;
    }
    if (this.quietNote.parentNode !== player) player.appendChild(this.quietNote);
  }
};
