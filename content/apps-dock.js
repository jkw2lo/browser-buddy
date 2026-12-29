// Pinned apps dock: a small stack of round site icons on the edge of every page. Click one to jump to
// that site's tab (in whatever window it's in), or open it if it isn't open. A dot at the edge means
// it's open (not in Minimal), a longer mark is the one you're on, and a badge shows unread counts the site puts in its
// tab title. The icons' design and colours are in shared/app-logos.js.
// Drag it to move it up or down the edge, or across to the other side; it stays where you leave it.
// ⌘/Ctrl-click or middle-click a circle opens an extra tab of that app. When some app tabs are in
// other windows, a small button under the circles brings them all into this window.
// Its look can differ from Browser Buddy's theme (Settings → Pinned apps). The background (apps.js)
// keeps it up to date. Chrome doesn't let extensions draw on its own pages (new tab, settings, the
// Web Store, PDFs); the toolbar popup and ⌥1–⌥4 cover those.
// Page zoom (⌘+ / ⌘−) doesn't change it: it's scaled back so it's the same size and distance from
// the window's edge on every tab, whatever each page's zoom.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.AppsDock = {
  async start() {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    // Not drawn until the background has answered: before that there's only Chrome's icon cache to go
    // on, which can hold an icon with an old alert on it.
    this.waiting = !!this.hasRuntime();
    this.settings = await ANM.loadSettings();
    this.state = null;
    this.zoom = 1;
    this.render();
    if (this.hasRuntime()) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg && msg.type === 'appsState') { this.state = msg.apps; this.render(); }
        if (msg && msg.type === 'pageZoom') this.setZoom(msg.zoom);
      });
      this.refresh();
      this.readZoom();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.refresh(); this.readZoom(); } });
    }
    ANM.onSettingsChanged((next) => { this.settings = next; this.render(); this.refresh(); });
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => this.render());
    if (this.waiting) setTimeout(() => { this.waiting = false; this.render(); }, 1500); // no answer: draw it anyway
    // Only front tabs are kept up to date, so drop the counts when this one is left: coming back to it
    // mustn't flash a number you've since read.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden || !this.state) return;
      this.state = this.state.map((a) => ({ ...a, unread: 0 }));
      this.render();
    });
  },

  hasRuntime() {
    return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  },

  refresh() {
    if (!this.hasRuntime()) return;
    try {
      chrome.runtime.sendMessage({ type: 'appsState' }).then((apps) => { if (Array.isArray(apps)) { this.state = apps; this.render(); } }).catch(() => {});
    } catch (e) {}
  },

  // Only the background can read a tab's zoom (tabs.getZoom); it also tells us when it changes.
  readZoom() {
    if (!this.hasRuntime()) return;
    try { chrome.runtime.sendMessage({ type: 'pageZoom' }).then((z) => this.setZoom(z)).catch(() => {}); } catch (e) {}
  },

  setZoom(z) {
    z = +z > 0 ? +z : 1;
    if (z === this.zoom) return;
    this.zoom = z;
    this.render();
  },

  apps() {
    const s = this.settings;
    if (!s.appsOn) return [];
    const live = new Map((this.state || []).map((a) => [a.id, a]));
    return (s.apps || []).filter((a) => ANM.parseSitePattern(a.url)).slice(0, 8)
      .map((a) => ({ ...a, ...(live.get(a.id) || {}), name: a.name, url: a.url }));
  },

  icon(url) {
    if (this.hasRuntime()) return chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(url) + '&size=64';
    try { return new URL(url).origin + '/favicon.ico'; } catch (e) { return ''; }
  },

  render() {
    if (this.waiting && !this.state) return;
    const apps = this.apps();
    const fullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (!apps.length || fullscreen) { if (this.host) this.host.style.display = 'none'; return; }
    if (!this.host) {
      this.host = document.createElement('anm-apps-dock');
      this.root = this.host.attachShadow({ mode: 'open' });
      this.root.innerHTML = `<style>${this.CSS}</style><nav class="dock" aria-label="Pinned apps"></nav>`;
      document.documentElement.appendChild(this.host);
      ANM.keepOnPage(this.host);
      this.wireDrag(this.root.querySelector('.dock'));
    }
    if (this.dragging) return; // don't move it out from under the pointer
    const s = this.settings;
    const theme = ANM.lookTheme(s.appsTheme, s);
    // Leave room for the pop-up dock's tab when it's on the same side.
    const shared = s.popupMode === 'dock' && (s.dockSide || 'right') === (s.appsSide || 'right');
    const y = typeof s.appsY === 'number' ? Math.min(0.95, Math.max(0.05, s.appsY)) : null;
    // --anm-unzoom undoes the page zoom: the dock is scaled by it, and so is its gap from the edge.
    // (top is a % of the window, which zoom doesn't change.)
    this.host.setAttribute('style', ANM.themeVars(theme) + `--anm-unzoom:${1 / (this.zoom || 1)};--s:${ANM.appSize(s)}px;` + (y !== null ? `top:${(y * 100).toFixed(2)}%;` : ''));
    this.host.className = [s.appsSide === 'left' ? 'left' : 'right', s.appsTuck ? 'tuck' : '', shared ? 'shared' : '', ANM.hideOpenDots(s) ? 'no-dots' : '', ANM.isDarkTheme(theme) ? 'dark' : ''].join(' ');
    const nav = this.root.querySelector('.dock');
    // Redrawn only when the apps or their logos change. Counts and which are open change often, and
    // redrawing for those made every logo flicker, so they're updated in place (paintState).
    const sig = JSON.stringify(apps.map((a) => [a.id, a.name, a.url, (a.icon || '').length, (a.icon || '').slice(-24)])
      .concat(ANM.AppLogos.look(s, theme)));
    if (sig === this.sig) { this.paintState(nav, apps); return; }
    this.sig = sig;
    nav.innerHTML = '';
    apps.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'app';
      const letter = ANM.escapeHTML((a.name || '?').trim().charAt(0).toUpperCase());
      // The app's own kept icon (never one with an unread number on it), else Chrome's icon cache.
      b.innerHTML = `<span class="face"><img alt=""><i class="letter">${letter}</i></span>`;
      const img = b.querySelector('img');
      // Chrome's icon cache answers sites it hasn't seen with a plain grey globe (16×16); use the letter then.
      const drawn = a.icon || (s.appsStyle !== 'original' && ANM.appGlyph(a.url));
      img.addEventListener('load', () => { if (drawn || img.naturalWidth > 16 || !this.hasRuntime()) b.classList.add('has-icon'); });
      img.addEventListener('error', () => img.remove());
      if (ANM.AppLogos.paint(img, a.icon || ANM.builtInAppIcon(a.url) || this.icon(a.url), a.url, s, theme) && drawn) b.classList.add('has-icon');
      b.addEventListener('click', (e) => {
        if (this.justDragged) { this.justDragged = false; return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey) this.openNew(a);
        else this.open(b.app);
      });
      b.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); this.openNew(a); } });
      b.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no autoscroll on middle-click
      nav.appendChild(b);
    });
    this.paintState(nav, apps);
  },

  // What changes while you browse: which are open, where you are, what's unread.
  paintState(nav, apps) {
    nav.querySelectorAll('.app').forEach((b, i) => {
      const a = b.app = apps[i];
      const badge = ANM.appBadge(a.alert, a.unread);
      b.classList.toggle('open', !!a.open);
      b.classList.toggle('here', !!a.here);
      const status = a.here ? ' (you are here)' : a.open ? '' : ' (not open: opens it)';
      const label = `${a.name}${badge ? badge.label : ''}${status}`;
      if (b.getAttribute('aria-label') !== label) {
        b.setAttribute('aria-label', label);
        b.title = `${label}${i < 4 ? `  ·  ⌥${i + 1}` : ''}\n⌘-click for a new tab · drag to move`;
      }
      let mark = b.querySelector('.badge');
      if (!badge) { if (mark) mark.remove(); return; }
      if (!mark) { mark = document.createElement('b'); b.appendChild(mark); }
      mark.className = `badge ${this.settings.appsBadge || 'red'}${badge.text ? '' : ' dot'}`;
      if (mark.textContent !== badge.text) mark.textContent = badge.text;
    });
    // Some app tabs are in other windows: one button brings them all here.
    const away = apps.filter((a) => a.elsewhere), old = nav.querySelector('.gather');
    const names = away.map((a) => a.name).join(', ');
    if (old && old.dataset.names === names) return;
    if (old) old.remove();
    if (away.length) {
      const g = document.createElement('button');
      g.type = 'button';
      g.className = 'gather';
      g.dataset.names = names;
      const label = `Bring my apps to this window (${names} ${away.length === 1 ? 'is' : 'are'} in another window)`;
      g.title = label;
      g.setAttribute('aria-label', label);
      g.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7.5" y="7.5" width="9.5" height="9.5" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 3l6.2 6.2M9.6 4.8v4.6H5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      g.addEventListener('click', () => { if (this.justDragged) { this.justDragged = false; return; } this.gather(); });
      nav.appendChild(g);
    }
  },

  gather() {
    if (!this.hasRuntime()) return;
    try { chrome.runtime.sendMessage({ type: 'appsGather' }).then(() => this.refresh()).catch(() => {}); } catch (e) {}
  },

  // An extra tab of the app, on purpose (it's left alone by the one-tab rule).
  openNew(a) {
    if (this.hasRuntime()) {
      try { chrome.runtime.sendMessage({ type: 'oneTabOpen', url: a.url }).catch(() => {}); return; } catch (e) {}
    }
    window.open(a.url, '_blank');
  },

  // Drag anywhere on the dock (a circle too: a click only counts if it didn't move). It follows the
  // pointer, then settles on whichever side you let go nearer to, at that height.
  wireDrag(nav) {
    let start = null;
    // Once pressed, follow the pointer anywhere on the page (it leaves the dock straight away).
    const move = (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (!this.dragging) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
        this.dragging = true;
        this.host.classList.add('dragging');
      }
      e.preventDefault();
      const box = nav.getBoundingClientRect();
      const y = Math.min(window.innerHeight - box.height / 2 - 6, Math.max(box.height / 2 + 6, e.clientY));
      const x = Math.min(window.innerWidth - box.width / 2 - 6, Math.max(box.width / 2 + 6, e.clientX));
      this.host.style.top = y + 'px';
      this.host.style.left = (x - box.width / 2) + 'px';
      this.host.style.right = 'auto';
    };
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      start = null;
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      if (!this.dragging) return;
      this.dragging = false;
      this.justDragged = true; // the click that ends a drag isn't a click on a circle
      setTimeout(() => { this.justDragged = false; }, 300);
      this.host.classList.remove('dragging');
      const r = this.host.getBoundingClientRect();
      const side = r.left + r.width / 2 < window.innerWidth / 2 ? 'left' : 'right';
      const appsY = Math.round(((r.top + r.height / 2) / window.innerHeight) * 1000) / 1000;
      this.host.style.left = '';
      this.host.style.right = '';
      this.settings = { ...this.settings, appsSide: side, appsY };
      this.sig = null;
      this.render();
      ANM.saveSettings({ appsSide: side, appsY });
    };
    nav.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', end, true);
      window.addEventListener('pointercancel', end, true);
    });
    // No native image/text dragging getting in the way.
    nav.addEventListener('dragstart', (e) => e.preventDefault());
  },

  open(a) {
    if (a.here) return;
    if (this.hasRuntime()) {
      try { chrome.runtime.sendMessage({ type: 'appOpen', id: a.id }).catch(() => {}); return; } catch (e) {}
    }
    window.open(a.url, '_blank');
  },

  CSS: `
    :host { all: initial; position: fixed; top: 50%; z-index: 2147483200; transform: translateY(-50%) scale(var(--anm-unzoom, 1));
      font-family: var(--anm-font); }
    :host(.shared) { top: 30%; }
    :host(.right) { right: calc(10px * var(--anm-unzoom, 1)); transform-origin: right center; }
    :host(.left), :host(.dragging) { left: calc(10px * var(--anm-unzoom, 1)); transform-origin: left center; }
    .dock { --gap: calc(var(--s) * .16); --pad: calc(var(--s) * .24); display: flex; flex-direction: column; gap: var(--gap);
      padding: calc(var(--pad) * .9) var(--pad); border-radius: 999px;
      background: color-mix(in srgb, var(--anm-surface) 90%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--anm-ink) 9%, transparent), 0 4px 18px rgba(0,0,0,.12);
      backdrop-filter: blur(14px) saturate(1.4); transition: transform .25s ease, opacity .25s ease; }
    :host(.tuck.right) .dock { transform: translateX(calc(100% - 8px)); opacity: .55; }
    :host(.tuck.left) .dock { transform: translateX(calc(-100% + 8px)); opacity: .55; }
    /* Out of the way of the comments beside a video (content/yt-comments.js): just a sliver at the very edge. */
    :host([data-aside]), :host(.tuck) { pointer-events: none; } /* clicks go through the space they left */
    :host([data-aside]) .dock, :host(.tuck) .dock { pointer-events: auto; }
    :host([data-aside]) .dock:hover { transition-delay: .2s; } /* not when the pointer only brushes past */
    :host([data-aside].right) .dock { transform: translateX(calc(100% + 4px)); opacity: .55; }
    :host([data-aside]) .dock:hover, :host([data-aside]) .dock:focus-within,
    :host(.tuck) .dock:hover, :host(.tuck) .dock:focus-within, :host(.dragging) .dock { transform: none; opacity: 1; }
    .dock { touch-action: none; }
    :host(.dragging) .dock { cursor: grabbing; box-shadow: 0 14px 36px rgba(0,0,0,.24); transition: none; }
    :host(.dragging) .app { cursor: grabbing; }
    :host(.dragging) .app .face { transform: none; }
    .app { all: unset; position: relative; width: var(--s); height: var(--s); cursor: pointer; border-radius: 50%; display: block; }
    .face { position: absolute; inset: 0; border-radius: 50%; display: grid; place-items: center; transition: transform .15s ease, background .15s ease; }
    .app:hover .face { transform: scale(1.08); background: color-mix(in srgb, var(--anm-ink) 7%, transparent); }
    .app:active .face { transform: scale(.94); }
    .app:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }
    img { width: 100%; height: 100%; display: none; } /* (its margin is part of the picture: shared/app-logos.js) */
    .app.has-icon img { display: block; }
    .letter { width: 76%; height: 76%; border-radius: 50%; display: grid; place-items: center; background: var(--anm-soft);
      font: 700 calc(var(--s) * .4)/1 var(--anm-font); font-style: normal; color: var(--anm-ink); }
    .app.has-icon .letter { display: none; }
    /* Open: a dot at the edge (not in Minimal). Where you are: a longer mark. */
    .app::after { content: ''; position: absolute; top: 50%; width: 3px; height: 3px; border-radius: 3px; background: var(--anm-muted);
      transform: translateY(-50%); opacity: 0; transition: height .2s ease, opacity .2s ease; }
    :host(.right) .app::after { right: calc(var(--pad) / -2 - 1.5px); }
    :host(.left) .app::after { left: calc(var(--pad) / -2 - 1.5px); }
    :host(:not(.no-dots)) .app.open:not(.here)::after { opacity: .75; }
    .app.here::after { opacity: 1; height: 46%; background: var(--anm-accent); }
    .gather { all: unset; box-sizing: border-box; width: var(--s); height: calc(var(--s) * .8); padding-top: calc(var(--gap) * .8); display: grid; place-items: center; cursor: pointer;
      color: var(--anm-muted); border-top: 1px solid color-mix(in srgb, var(--anm-ink) 12%, transparent); }
    .gather svg { width: calc(var(--s) * .48); height: calc(var(--s) * .48); transition: transform .15s ease; }
    .gather:hover { color: var(--anm-ink); }
    .gather:hover svg { transform: translate(1px, 1px) scale(1.08); }
    .gather:focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 1px; border-radius: 8px; }
    .badge { position: absolute; --b: calc(var(--s) * .3 + 6px); top: calc(var(--b) * -.24); right: calc(var(--b) * -.28); min-width: var(--b); height: var(--b); padding: 0 calc(var(--b) * .24); box-sizing: border-box; border-radius: 99px;
      background: #e5484d; color: #fff; font: 700 calc(var(--b) * .64)/var(--b) system-ui, sans-serif; text-align: center; box-shadow: 0 0 0 2px var(--anm-surface); }
    .badge.theme { background: var(--anm-accent); color: var(--anm-accent-ink); }
    .badge.quiet { background: var(--anm-muted); color: var(--anm-surface); }
    .badge.dot { top: 0; right: 0; min-width: calc(var(--b) * .58); width: calc(var(--b) * .58); height: calc(var(--b) * .58); padding: 0; }
    @media (prefers-reduced-motion: reduce) { .dock, .face { transition: none; } }
    @media print { :host { display: none !important; } }`
};

ANM.AppsDock.start();
