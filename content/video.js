// YouTube: YouTube serves ads from the same servers as the videos, so they can't be blocked
// at the network level. content/yt-prune.js strips most ads out of the player's data before
// they start; this is the backup for any that still play. While an ad plays we mute it, run it at 16x, jump to its end,
// press "Skip" when it appears, and cover the player with a themed screen. We also hide the
// ad tiles, banners and sidebar promos around the site.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Video = {
  YT_HIDE: [
    '#masthead-ad',
    '#player-ads',
    'ytd-ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',
    'ytd-promoted-sparkles-web-renderer',
    'ytd-promoted-sparkles-text-search-renderer',
    'ytd-promoted-video-renderer',
    'ytd-display-ad-renderer',
    'ytd-companion-slot-renderer',
    'ytd-action-companion-ad-renderer',
    'ytd-player-legacy-desktop-watch-ads-renderer',
    'ytd-video-masthead-ad-v3-renderer',
    'ytd-video-masthead-ad-advertiser-info-renderer',
    'ytd-primetime-promo-renderer',
    'ytd-search-pyv-renderer',
    'ytd-banner-promo-renderer',
    'ytd-statement-banner-renderer',
    'ytd-merch-shelf-renderer',
    'ytd-brand-video-singleton-renderer',
    'ytd-brand-video-shelf-renderer',
    'ytd-ads-engagement-panel-content-renderer',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
    'ytd-rich-section-renderer:has(ytd-ad-slot-renderer)',
    'ytd-rich-section-renderer:has(ytd-statement-banner-renderer)',
    'ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer)',
    'ytd-reel-video-renderer:has(ytd-ad-slot-renderer)',
    'ytd-item-section-renderer:has(> #contents > ytd-ad-slot-renderer:only-child)',
    'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]',
    '.ytp-ad-overlay-container',
    '.ytp-ad-overlay-slot',
    '.ytp-ad-image-overlay',
    '.ytp-featured-product',
    'ytm-promoted-sparkles-web-renderer',
    'ytm-promoted-video-renderer',
    'ytm-companion-ad-renderer',
    'ytm-companion-slot',
    'ad-slot-renderer',
    // "Ad blockers are not allowed" warning. tick() also closes it and resumes the video.
    'ytd-enforcement-message-view-model',
    'tp-yt-paper-dialog:has(ytd-enforcement-message-view-model)'
  ],
  SKIP_BUTTONS: [
    '.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-slot button', '.ytp-ad-skip-button-container button',
    'button[id^="skip-button"]', 'button[class*="skip-ad-button"]', 'button[class*="ad-skip-button"]',
    '.ytp-ad-overlay-close-button'
  ].join(', '),
  // Present only while an ad is on screen; backs up the player's ad-showing class.
  AD_UI: '.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-preview-container, .ytp-ad-text, .ytp-ad-persistent-progress-bar-container',

  isYouTube() {
    return ANM.DEV_FORCE_YOUTUBE || /(^|\.)youtube\.com$/.test(location.hostname);
  },

  start(ctx) {
    this.ctx = ctx;
    this.inAd = false;
    const style = document.createElement('style');
    style.id = 'anm-youtube-style';
    style.textContent = `${this.YT_HIDE.join(',\n')} { display: none !important; }` +
      // The dim backdrop YouTube leaves behind the hidden warning dialog.
      'html[data-anm-yt-nag] tp-yt-iron-overlay-backdrop { display: none !important; }';
    (document.head || document.documentElement).appendChild(style);
    setInterval(() => this.tick(), 250);
  },

  adShowing(player) {
    if (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')) return true;
    const ui = player.querySelector(this.AD_UI);
    return !!(ui && ui.offsetParent !== null);
  },

  tick() {
    this.closeNag();
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return;
    const video = player.querySelector('video.html5-main-video') || player.querySelector('video');
    const now = Date.now();

    if (video && this.adShowing(player)) {
      if (!this.inAd) {
        this.inAd = true;
        this.adStart = now;
        this.clip = null;
        // If an earlier ad's 16x somehow stuck, don't remember it as "your" speed.
        const rate = video.playbackRate;
        this.saved = { muted: video.muted, rate: rate >= 16 ? 1 : rate };
        this.ctx.bump('ads');
        this.showCover(player);
      }
      video.muted = true;
      if (video.playbackRate !== 16) { try { video.playbackRate = 16; } catch (e) {} }

      // Jump to the end of each ad once. Seeking over and over (the old way) can wedge the
      // player on a black screen, so only retry if the ad hasn't moved for a couple of seconds.
      const d = video.duration;
      if (isFinite(d) && d > 0) {
        const key = (video.currentSrc || video.src) + '|' + Math.round(d);
        if (!this.clip || this.clip.key !== key) this.clip = { key, seeks: 0, lastSeek: 0, lastTime: -1 };
        const c = this.clip;
        const stalled = now - c.lastSeek > 2000 && video.currentTime === c.lastTime;
        if (video.currentTime < d - 0.5 && (c.seeks === 0 || (stalled && c.seeks < 3))) {
          c.seeks++;
          c.lastSeek = now;
          try { video.currentTime = Math.max(0, d - 0.1); } catch (e) {}
        }
        c.lastTime = video.currentTime;
        if (video.paused && !video.ended) video.play().catch(() => {});
      }

      if (!this.lastSkip || now - this.lastSkip > 400) {
        this.lastSkip = now;
        player.querySelectorAll(this.SKIP_BUTTONS).forEach((b) => { try { b.click(); } catch (e) {} });
      }
      // Never leave the cover up forever: if an ad hasn't cleared in 20 s, show the player
      // (still muted and sped up) so it doesn't look like the video is stuck.
      if (now - this.adStart > 20000) this.hideCover();
    } else if (this.inAd) {
      this.inAd = false;
      this.clip = null;
      if (video) {
        video.muted = this.saved.muted;
        try { video.playbackRate = this.saved.rate || 1; } catch (e) {}
        if (ANM.YTFocus && ANM.YTFocus.adEnded) ANM.YTFocus.adEnded(video);
        // After a fast-forwarded ad the real video sometimes sits paused at 0:00. Nudge it once.
        const v = video;
        setTimeout(() => {
          if (!this.inAd && v.paused && !v.ended && v.currentTime < 1 && v.readyState >= 2) v.play().catch(() => {});
        }, 800);
      }
      this.hideCover();
    } else if (video && video.playbackRate === 16) {
      // Safety net: 16x is never a speed you chose (YouTube's menu stops at 2x).
      try { video.playbackRate = (this.saved && this.saved.rate) || 1; } catch (e) {}
    }
  },

  // YouTube's "Ad blockers are not allowed" dialog pauses the video. Close it and play on.
  closeNag() {
    const nag = document.querySelector('ytd-enforcement-message-view-model');
    document.documentElement.toggleAttribute('data-anm-yt-nag', !!nag);
    if (!nag) return;
    const dialog = nag.closest('tp-yt-paper-dialog');
    if (dialog) dialog.remove(); else nag.remove();
    document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((b) => b.remove());
    document.body && document.body.style.removeProperty('overflow');
    const video = document.querySelector('#movie_player video');
    if (video && video.paused && !video.ended) video.play().catch(() => {});
    this.ctx.bump('popups');
  },

  showCover(player) {
    if (!this.cover) {
      this.cover = document.createElement('anm-cover');
      this.cover.attachShadow({ mode: 'open' });
    }
    this.renderCover();
    player.appendChild(this.cover);
  },

  renderCover() {
    if (!this.cover) return;
    const t = this.ctx.theme;
    const calm = this.ctx.settings.adStyle !== 'placeholder';
    this.cover.shadowRoot.innerHTML = `<style>
      :host{all:initial;position:absolute;inset:0;z-index:2147483000;${ANM.themeVars(t)}}
      .c{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;
        background:var(--anm-bg);color:var(--anm-ink);font:700 clamp(13px,2.2vw,20px)/1.3 var(--anm-font);text-align:center}
      .anm-mascot{height:38%;width:auto;animation:hop 1s ease-in-out infinite}
      .anm-mascot-svg{display:inline-flex;aspect-ratio:1;height:22%;color:var(--anm-accent)}
      .anm-mascot-svg svg{width:100%;height:100%}
      small{font-weight:600;font-size:.7em;color:var(--anm-muted)}
      @keyframes hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-8%)}}
      @media (prefers-reduced-motion:reduce){.anm-mascot{animation:none}}
    </style>
    <div class="c">${ANM.mascotHTML(t, 'full')}${calm ? '' : '<span>Fast-forwarding an ad…</span><small>Your video will be right back</small>'}</div>`;
  },

  hideCover() {
    if (this.cover) this.cover.remove();
  },

  retheme() {
    if (this.inAd) this.renderCover();
  }
};
