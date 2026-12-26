// UI pieces drawn on web pages: the "spot" that replaces an ad, and the side dock for pop-ups.
// Both live in shadow roots so the page's CSS can't touch them (and ours can't leak out).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.escapeHTML = function (s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
};

/* ---------- Ad spot ---------- */

// Only these styles leave something where the ad was; the rest make it vanish.
ANM.leavesSpot = (style) => style === 'placeholder' || style === 'calm';

const SPOT_CSS = `
:host{all:initial;display:block}
.spot{box-sizing:border-box;width:100%;height:100%;display:flex;align-items:center;justify-content:center;gap:12px;
  padding:8px 14px;overflow:hidden;background:var(--anm-soft);border:1.5px dashed var(--anm-border);
  border-radius:var(--anm-radius);color:var(--anm-ink);font:600 14px/1.35 var(--anm-font);text-align:left}
.anm-mascot{flex:none;height:min(80%,120px);width:auto;user-select:none}
.anm-mascot-svg{display:inline-flex;aspect-ratio:1;height:min(55%,56px);color:var(--anm-accent)}
.anm-mascot-svg svg{width:100%;height:100%}
.msg{max-width:28ch}
.small{gap:8px;font-size:12px}
.small .anm-mascot{height:min(85%,40px)}
.small .msg{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.narrow{flex-direction:column;text-align:center;font-size:12px;gap:6px}
.narrow .anm-mascot{height:min(55%,120px)}
.calm{border:none;opacity:.6}
.calm .anm-mascot{opacity:.35;height:min(45%,44px)}
`;

// Draws (or redraws) an ad spot. `host` is an <anm-spot> element with w/h stored on it.
ANM.renderSpot = function (host, theme, style) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const w = host._anmW, h = host._anmH;
  const msgs = theme.messages;
  const msg = msgs[(host._anmMsg || 0) % msgs.length];
  const classes = ['spot'];
  if (style === 'calm') classes.push('calm');
  if (h < 80) classes.push('small');
  else if (w < 220) classes.push('narrow');
  const art = ANM.mascotHTML(theme, h < 80 || style === 'calm' ? 'head' : 'full');
  const text = style === 'calm' ? '' : `<span class="msg">${ANM.escapeHTML(msg)}</span>`;
  root.innerHTML = `<style>:host{${ANM.themeVars(theme)}}${SPOT_CSS}</style>` +
    `<div class="${classes.join(' ')}" title="Ad hidden by Browser Buddy">${art}${text}</div>`;
};

ANM.createSpot = function (theme, style, w, h) {
  const host = document.createElement('anm-spot');
  host._anmW = w;
  host._anmH = h;
  host._anmMsg = Math.floor(Math.random() * 100);
  host.style.cssText = `display:block!important;width:${w}px!important;max-width:100%!important;` +
    `height:${h}px!important;margin:8px auto!important;box-sizing:border-box!important;`;
  ANM.renderSpot(host, theme, style);
  return host;
};

/* ---------- Side dock ---------- */

const DOCK_CSS = `
:host{all:initial}
*{box-sizing:border-box}
.dock{position:fixed;top:50%;transform:translateY(-50%);z-index:2147483647;display:flex;align-items:center;
  font:14px/1.4 var(--anm-font);color:var(--anm-ink)}
.dock.contained{position:absolute}
.right{right:0;flex-direction:row}
.left{left:0;flex-direction:row-reverse}
.tab{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 6px;
  background:var(--anm-surface);border:1.5px solid var(--anm-border);box-shadow:0 4px 18px rgba(0,0,0,.14);
  color:var(--anm-ink);font:700 12px/1 var(--anm-font)}
.right .tab{border-right:none;border-radius:var(--anm-radius) 0 0 var(--anm-radius)}
.left .tab{border-left:none;border-radius:0 var(--anm-radius) var(--anm-radius) 0}
.tab:focus-visible{outline:2px solid var(--anm-accent);outline-offset:2px}
.tab .anm-mascot{height:30px;width:auto}
.tab .anm-mascot-svg{height:22px}
.anm-mascot-svg{display:inline-flex;aspect-ratio:1;color:var(--anm-accent)}
.anm-mascot-svg svg{width:100%;height:100%}
.count{min-width:20px;padding:3px 6px;border-radius:999px;background:var(--anm-accent);color:var(--anm-accent-ink);text-align:center}
.bounce{animation:bounce .6s ease}
@keyframes bounce{0%,100%{transform:translateY(0)}30%{transform:translateY(-6px)}60%{transform:translateY(2px)}}
.panel{display:none;width:300px;max-height:70vh;overflow:auto;background:var(--anm-bg);border:1.5px solid var(--anm-border);
  box-shadow:0 10px 40px rgba(0,0,0,.18);border-radius:var(--anm-radius)}
.right .panel{margin-right:8px}
.left .panel{margin-left:8px}
.open .panel{display:block}
header{display:flex;align-items:center;gap:8px;padding:12px 12px 8px;position:sticky;top:0;background:var(--anm-bg)}
header .anm-mascot{height:28px;width:auto}
header .anm-mascot-svg{height:22px}
.title{font-weight:800;font-size:15px;flex:1}
.x{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:50%;color:var(--anm-muted);font-size:18px}
.x:hover{background:var(--anm-soft);color:var(--anm-ink)}
ul{list-style:none;margin:0;padding:0 10px 4px;display:flex;flex-direction:column;gap:8px}
li{background:var(--anm-surface);border:1px solid var(--anm-border);border-radius:calc(var(--anm-radius) * .7);padding:10px 12px}
.kind{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--anm-accent)}
.item-title{font-weight:650;margin:2px 0 8px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
.actions{display:flex;gap:6px}
.btn{all:unset;cursor:pointer;padding:5px 10px;border-radius:999px;font:600 12px/1.2 var(--anm-font);border:1px solid var(--anm-border);color:var(--anm-ink)}
.btn.primary{background:var(--anm-accent);border-color:var(--anm-accent);color:var(--anm-accent-ink)}
.btn:hover{filter:brightness(.96)}
.btn:focus-visible{outline:2px solid var(--anm-accent);outline-offset:2px}
.empty{margin:4px 14px 10px;color:var(--anm-muted);font-size:13px}
footer{padding:6px 14px 12px;color:var(--anm-muted);font-size:12px}
.toast{position:absolute;top:50%;transform:translateY(-50%);white-space:nowrap;padding:8px 12px;border-radius:999px;
  background:var(--anm-surface);border:1.5px solid var(--anm-border);box-shadow:0 4px 18px rgba(0,0,0,.14);
  font-weight:650;font-size:13px;opacity:0;pointer-events:none;transition:opacity .25s}
.right .toast{right:calc(100% + 8px)}
.left .toast{left:calc(100% + 8px)}
.toast.show{opacity:1}
.open .toast{display:none}
`;

ANM.Dock = class {
  constructor({ theme, side = 'right', container = null, startOpen = false }) {
    this.theme = theme;
    this.side = side;
    this.container = container;
    this.items = [];
    this.host = document.createElement('anm-dock');
    this.root = this.host.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style class="vars"></style><style>${DOCK_CSS}</style>
      <div class="dock">
        <span class="toast" role="status"></span>
        <button class="tab"><span class="art"></span><span class="count">0</span></button>
        <section class="panel" aria-label="Docked pop-ups">
          <header><span class="art"></span><span class="title"></span><button class="x" aria-label="Close">×</button></header>
          <p class="empty"></p>
          <ul></ul>
          <footer>Pop-ups land here instead of covering the page.</footer>
        </section>
      </div>`;
    this.dock = this.root.querySelector('.dock');
    this.dock.classList.toggle('contained', !!container);
    this.root.querySelector('.tab').addEventListener('click', () => this.toggle());
    this.root.querySelector('.x').addEventListener('click', () => this.toggle(false));
    this.setTheme(theme);
    this.setSide(side);
    if (startOpen) this.toggle(true);
    this._render();
  }

  mount() {
    if (this.host.isConnected) return;
    (this.container || document.documentElement).appendChild(this.host);
    if (!this.container && !this.kept) { this.kept = true; ANM.keepOnPage(this.host); }
  }

  toggle(force) {
    const open = force === undefined ? !this.dock.classList.contains('open') : force;
    this.dock.classList.toggle('open', open);
    this.root.querySelector('.tab').setAttribute('aria-expanded', String(open));
  }

  setTheme(theme) {
    this.theme = theme;
    this.root.querySelector('style.vars').textContent = `:host{${ANM.themeVars(theme)}}`;
    this.root.querySelectorAll('.art').forEach((el) => { el.innerHTML = ANM.mascotHTML(theme, 'head'); });
    this.root.querySelector('.title').textContent = theme.dockName;
    this.root.querySelector('.tab').setAttribute('aria-label', 'Open ' + theme.dockName);
    this.root.querySelector('.empty').textContent = theme.dockEmpty;
  }

  setSide(side) {
    this.side = side === 'left' ? 'left' : 'right';
    this.dock.classList.toggle('left', this.side === 'left');
    this.dock.classList.toggle('right', this.side === 'right');
  }

  // item: { kind, title, actions: [{ label, primary, run }] }. Returns a function that removes it.
  add(item) {
    this.mount();
    const li = document.createElement('li');
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = item.kind;
    const title = document.createElement('div');
    title.className = 'item-title';
    title.textContent = item.title || 'Untitled pop-up';
    const actions = document.createElement('div');
    actions.className = 'actions';
    const remove = () => {
      li.remove();
      this.items = this.items.filter((x) => x !== li);
      this._render();
    };
    (item.actions || []).forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn' + (a.primary ? ' primary' : '');
      b.textContent = a.label;
      b.addEventListener('click', () => { if (a.run() !== false) remove(); });
      actions.appendChild(b);
    });
    const dismiss = document.createElement('button');
    dismiss.className = 'btn';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', remove);
    actions.appendChild(dismiss);
    li.append(kind, title, actions);
    this.root.querySelector('ul').prepend(li);
    this.items.push(li);
    this._render();
    this._celebrate(item.kind);
    return remove;
  }

  _render() {
    this.root.querySelector('.count').textContent = String(this.items.length);
    this.root.querySelector('.empty').style.display = this.items.length ? 'none' : '';
    // On real pages the dock only shows up once something has been caught.
    if (!this.container) this.host.style.display = this.items.length ? '' : 'none';
  }

  _celebrate(kind) {
    const tab = this.root.querySelector('.tab');
    tab.classList.remove('bounce');
    void tab.offsetWidth;
    tab.classList.add('bounce');
    const toast = this.root.querySelector('.toast');
    toast.textContent = `Caught ${/^[aeiou]/i.test(kind) ? 'an' : 'a'} ${kind.toLowerCase()}`;
    toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }
};
