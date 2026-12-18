// One tab per site: the note in the tab you were switched to ("Messenger was already open, so you're
// back here") with a button to open a second tab of it after all. Sent by one-tab.js.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.TabNote = {
  start() {
    if (window.top !== window || typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'oneTabNote') this.show(msg);
    });
  },

  async show({ text, url, button }) {
    const settings = await ANM.loadSettings();
    const theme = ANM.isYouTubeHost(location.hostname.replace(/^www\./, '')) && ANM.focusTheme ? ANM.focusTheme(settings) : ANM.getTheme(settings.theme);
    if (!this.host) {
      this.host = document.createElement('anm-tab-note');
      const root = this.host.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host { all: initial; position: fixed; left: 0; right: 0; bottom: 28px; z-index: 2147483100; display: flex; justify-content: center; pointer-events: none; }
        .n { pointer-events: auto; display: flex; align-items: center; gap: 12px; max-width: calc(100vw - 32px); padding: 10px 10px 10px 18px;
          border-radius: 999px; background: var(--anm-ink); color: var(--anm-bg); font: 600 14px/1.3 var(--anm-font);
          box-shadow: 0 8px 28px rgba(0,0,0,.22); animation: in .25s ease both; }
        .n.plain { padding-right: 18px; }
        button { all: unset; cursor: pointer; flex: none; padding: 7px 14px; border-radius: 999px; background: var(--anm-accent); color: var(--anm-accent-ink); font: 700 13px/1 var(--anm-font); }
        button:focus-visible { outline: 3px solid var(--anm-bg); outline-offset: 1px; }
        .x { background: transparent; color: var(--anm-bg); opacity: .7; padding: 7px 8px; }
        @keyframes in { from { opacity: 0; transform: translateY(8px); } }
      </style><div class="n" role="status"><span class="t"></span><button type="button" class="go"></button><button type="button" class="x" aria-label="Close">×</button></div>`;
      root.querySelector('.go').addEventListener('click', () => {
        try { chrome.runtime.sendMessage({ type: 'oneTabOpen', url: this.url }).catch(() => {}); } catch (e) {}
        this.hide();
      });
      root.querySelector('.x').addEventListener('click', () => this.hide());
      document.documentElement.appendChild(this.host);
    }
    const root = this.host.shadowRoot;
    this.url = url;
    this.host.setAttribute('style', ANM.themeVars(theme));
    root.querySelector('.t').textContent = text;
    const go = root.querySelector('.go');
    go.hidden = !button;
    go.style.display = button ? '' : 'none';
    go.textContent = button || '';
    root.querySelector('.n').classList.toggle('plain', !button);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), button ? 9000 : 3500);
  },

  hide() {
    if (this.host) this.host.setAttribute('style', 'display:none');
  }
};

ANM.TabNote.start();
