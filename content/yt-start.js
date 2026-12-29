// Videos that start by themselves. Chrome doesn't let a page play sound until you've clicked or pressed
// something in it, so a video opened in a new tab (or in a YouTube tab you hadn't touched yet) sits at
// 0:00. Starting without sound is allowed: do that, say so, and turn the sound on at your first click or key.
// Only for a video that never started. One you paused, or one that's covered (yt-strict.js), is left alone.
// Mixed into ANM.YTFocus at the end of yt-focus.js.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YTStart = {
  START_WAIT: 700, // YouTube gets this long to start it itself

  watchStart() {
    setInterval(() => this.startStuck(), 250);
    for (const ev of ['pointerdown', 'keydown', 'click']) window.addEventListener(ev, (e) => this.soundOn(e), true);
  },

  startStuck() {
    if (this.quiet) return this.paintQuiet();
    const s = this.settings, id = this.isWatchPage() ? new URLSearchParams(location.search).get('v') : '';
    const p = s && s.ytFocusOn && id && id !== this.startTried && document.querySelector('ytd-watch-flexy #movie_player');
    const v = p && p.querySelector('video');
    const stuck = v && v.paused && !v.ended && v.readyState >= 3 && p.classList.contains('unstarted-mode') && !this.covering &&
      document.visibilityState === 'visible' && !p.classList.contains('ad-showing') && !p.classList.contains('ad-interrupting');
    if (!stuck) { this.stuckSince = 0; return; }
    if (!this.stuckSince) this.stuckSince = Date.now();
    if (Date.now() - this.stuckSince < this.START_WAIT) return;
    this.startTried = id;
    this.stuckSince = 0;
    this.startVideo(v);
  },

  async startVideo(v) {
    try { await v.play(); return; } catch (e) { if (e.name !== 'NotAllowedError' || v.muted || this.covering) return; }
    v.muted = true;
    try { await v.play(); } catch (e) { v.muted = false; return; }
    this.quiet = v;
    this.paintQuiet();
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
