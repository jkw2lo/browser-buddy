// Time reminders: the full-screen clock that takes over the page at a set time, the little
// heads-up toast before it, and the "make it a bit hard to dismiss" challenges.
// Used by content scripts (on web pages), reminder/reminder.html (fallback tab) and the settings preview.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.REMINDER_LOOKS = {
  night:   { name: 'Night sky',     bg: 'radial-gradient(ellipse at 50% 115%,#33397a 0%,#171a3d 55%,#0b0c22 100%)', ink: '#eef0ff', muted: '#a9addf', accent: '#c4b6ff', btn: 'rgba(255,255,255,.12)', deco: 'stars' },
  pastel:  { name: 'Pastel dreams', bg: 'linear-gradient(160deg,#fbe3ef 0%,#e8ddfa 55%,#d3e4f8 100%)', ink: '#5b3a4a', muted: '#9a7f8d', accent: '#f27aa6', btn: 'rgba(255,255,255,.65)', deco: 'clouds' },
  sakura:  { name: 'Sakura dusk',   bg: 'linear-gradient(180deg,#3d2a4f 0%,#8c4f7a 58%,#f2a7b9 100%)', ink: '#fff3f7', muted: '#f6cfe0', accent: '#ffc2d8', btn: 'rgba(255,255,255,.14)', deco: 'petals' },
  sunset:  { name: 'Sunset',        bg: 'linear-gradient(180deg,#2d1b46 0%,#a2456c 52%,#f5a25d 100%)', ink: '#fff6ec', muted: '#ffd9b8', accent: '#ffc46b', btn: 'rgba(255,255,255,.14)', deco: 'sun' },
  minimal: { name: 'Lights out',    bg: '#000', ink: '#ffffff', muted: '#8a8a8a', accent: '#ffffff', btn: 'rgba(255,255,255,.12)', deco: null },
  paper:   { name: 'Paper',         bg: '#f4efe6', ink: '#2b2620', muted: '#8b8173', accent: '#c0573e', btn: 'rgba(43,38,32,.07)', deco: null }
};
ANM.REMINDER_ORDER = ['night', 'pastel', 'sakura', 'sunset', 'minimal', 'paper'];

ANM.REMINDER_FONTS = {
  rounded: { name: 'Rounded', css: 'ui-rounded,"SF Pro Rounded","Nunito",system-ui,sans-serif', weight: 700 },
  thin:    { name: 'Thin',    css: '"Helvetica Neue","Segoe UI",system-ui,sans-serif', weight: 200 },
  serif:   { name: 'Serif',   css: '"New York","Iowan Old Style",Georgia,serif', weight: 500 },
  mono:    { name: 'Mono',    css: 'ui-monospace,"SF Mono",Menlo,Consolas,monospace', weight: 500 }
};

ANM.REMINDER_CHALLENGES = {
  hold: { name: 'Hold to dismiss', desc: 'Press and hold for 3 seconds while a ring fills up.' },
  type: { name: 'Type a phrase', desc: 'Type a sentence (no pasting) to dismiss.' },
  wait: { name: 'Wait it out', desc: 'The buttons unlock after 30 seconds. Look at the time.' },
  math: { name: 'Quick math', desc: 'Solve a small sum to dismiss.' }
};

const REMINDER_CSS = `
:host{all:initial}
*{box-sizing:border-box}
.screen{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;overflow:hidden;
  background:var(--bg);color:var(--ink);font-family:var(--font);container-type:size;
  animation:fadeIn .6s ease both;-webkit-font-smoothing:antialiased}
.screen.contained{position:absolute;border-radius:inherit}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
.center{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;padding:4cqmin;max-width:94cqw}
.label{font:700 clamp(10px,2.6cqmin,22px)/1.2 var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
.clock{font-size:clamp(28px,19cqmin,220px);font-weight:var(--weight);line-height:1;letter-spacing:-.02em;margin:1.2cqmin 0 .6cqmin;
  font-variant-numeric:tabular-nums;display:flex;align-items:baseline;gap:.12em}
.ampm{font-size:.3em;font-weight:600;letter-spacing:.04em;color:var(--muted)}
.date{font-size:clamp(10px,2.4cqmin,20px);color:var(--muted);font-weight:500}
.msg{margin-top:2.4cqmin;font-size:clamp(11px,3cqmin,26px);font-weight:600;max-width:40ch;line-height:1.35}
@keyframes sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
.z{position:absolute;right:-10%;top:5%;font:700 clamp(10px,2.4cqmin,20px)/1 var(--font);color:var(--muted);animation:z 2.6s ease-out infinite;opacity:0}
.z:nth-child(3){animation-delay:1.3s;right:-20%}
@keyframes z{0%{opacity:0;transform:translate(0,0) scale(.7)}25%{opacity:1}100%{opacity:0;transform:translate(60%,-120%) scale(1.2)}}

.actions{margin-top:3.4cqmin;display:flex;flex-direction:column;align-items:center;gap:1.4cqmin;width:min(420px,86cqw)}
.row{display:flex;gap:10px;width:100%;justify-content:center;flex-wrap:wrap}
button{all:unset;cursor:pointer;position:relative;overflow:hidden;border-radius:999px;padding:12px 22px;font:700 15px/1.2 var(--font);
  background:var(--btn);color:var(--ink);text-align:center;min-width:150px;-webkit-tap-highlight-color:transparent;user-select:none}
button.primary{background:var(--accent);color:var(--accent-ink)}
.screen:focus{outline:none}
button:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
button[disabled]{opacity:.4;cursor:not-allowed}
button .fill{position:absolute;inset:0;background:currentColor;opacity:.22;transform-origin:left;transform:scaleX(0)}
button.holding .fill{transform:scaleX(1);transition:transform var(--hold) linear}
button span{position:relative}
.hint{font-size:13px;color:var(--muted);min-height:1.2em}
input{all:unset;box-sizing:border-box;width:100%;padding:12px 16px;border-radius:14px;background:var(--btn);color:var(--ink);
  font:600 16px/1.2 var(--font);text-align:center;border:2px solid transparent}
input:focus{border-color:var(--accent)}
input::placeholder{color:var(--muted);opacity:.85}
.ok input{border-color:#7fd1a1}
.compact .actions{display:none}
.compact .msg{display:none}

/* decorations */
.deco{position:absolute;inset:0;z-index:1;pointer-events:none}
.star{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff;animation:twinkle 3s ease-in-out infinite}
@keyframes twinkle{0%,100%{opacity:.25}50%{opacity:1}}
.moon{position:absolute;right:12%;top:12%;width:9cqmin;height:9cqmin;border-radius:50%;box-shadow:-2.2cqmin 1.4cqmin 0 0 #f6efc9;transform:rotate(-15deg);filter:drop-shadow(0 0 12px rgba(246,239,201,.35))}
.cloud{position:absolute;height:9cqmin;border-radius:999px;background:rgba(255,255,255,.7);filter:blur(4px);animation:drift 40s linear infinite}
@keyframes drift{from{transform:translateX(-30cqw)}to{transform:translateX(130cqw)}}
.petal{position:absolute;top:-5%;width:1.6cqmin;height:1.2cqmin;border-radius:80% 0 80% 0;background:#ffd1e1;opacity:.85;animation:fall linear infinite}
@keyframes fall{from{transform:translate(0,0) rotate(0)}to{transform:translate(18cqw,110cqh) rotate(540deg)}}
.sun{position:absolute;left:50%;bottom:-22cqmin;width:60cqmin;height:60cqmin;margin-left:-30cqmin;border-radius:50%;
  background:radial-gradient(circle,#ffe2a6 0%,#ffb86b 45%,rgba(255,140,90,0) 70%);opacity:.8}

@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

function decoHTML(kind) {
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(1);
  if (kind === 'stars') {
    let s = '<div class="moon"></div>';
    for (let i = 0; i < 70; i++) s += `<i class="star" style="left:${r(0, 100)}%;top:${r(0, 75)}%;animation-delay:${r(0, 3)}s;transform:scale(${r(0.6, 1.6)})"></i>`;
    return s;
  }
  if (kind === 'clouds') {
    return [0, 1, 2, 3].map((i) => `<i class="cloud" style="top:${10 + i * 21}%;width:${r(18, 32)}cqw;animation-delay:${-i * 11}s;animation-duration:${r(36, 55)}s"></i>`).join('');
  }
  if (kind === 'petals') {
    let s = '';
    for (let i = 0; i < 22; i++) s += `<i class="petal" style="left:${r(-10, 95)}%;animation-duration:${r(9, 16)}s;animation-delay:${r(-16, 0)}s"></i>`;
    return s;
  }
  if (kind === 'sun') return '<div class="sun"></div>';
  return '';
}

ANM.reminderLookVars = function (look) {
  const L = ANM.REMINDER_LOOKS[look.preset] || ANM.REMINDER_LOOKS.night;
  const F = ANM.REMINDER_FONTS[look.font] || ANM.REMINDER_FONTS.rounded;
  const darkAccent = ['pastel', 'paper'].includes(look.preset);
  return `--bg:${L.bg};--ink:${L.ink};--muted:${L.muted};--accent:${L.accent};--accent-ink:${darkAccent ? '#fff' : '#1b1530'};` +
    `--btn:${L.btn};--font:${F.css};--weight:${F.weight};`;
};

// While the full-screen reminder is up, the page underneath gets no key presses at all. Otherwise
// typing the phrase also triggers the page's shortcuts (on YouTube: k / space pause, m mutes, f goes
// full screen…). Added as soon as this file loads, before the page's own listeners, so it runs first.
// Typing itself still works: only the page's listeners are skipped, not the browser's own behaviour.
ANM.reminderKeys = { screen: null, down: new Set() };
for (const type of ['keydown', 'keypress', 'keyup']) {
  globalThis.addEventListener(type, (e) => {
    const K = ANM.reminderKeys;
    if (K.screen) {
      e.stopImmediatePropagation();
      if (type === 'keydown') K.down.add(e.code);
      if (type === 'keyup') K.down.delete(e.code);
      K.screen.onKey(e);
    } else if (K.down.has(e.code)) {
      // The key that closed the reminder is still held: its repeats aren't meant for the page either.
      if (type === 'keydown' && !e.repeat) { K.down.delete(e.code); return; }
      e.stopImmediatePropagation();
      e.preventDefault();
      if (type === 'keyup') K.down.delete(e.code);
    }
  }, true);
}

// payload: { label, note, snoozesLeft, snoozeMin, challenge, phrase, look, end }
// end (ms, optional) = when the reminder stops being relevant; the screen then closes by itself.
ANM.ReminderScreen = class {
  constructor(payload, { container = null, compact = false, onSnooze = () => {}, onDismiss = () => {}, onExpire = () => {} } = {}) {
    this.p = payload;
    this.container = container;
    this.compact = compact;
    this.onSnooze = onSnooze;
    this.onDismiss = onDismiss;
    this.onExpire = onExpire;
    this.keyHandlers = new Map(); // element → { keydown, keyup }
    this.host = document.createElement('anm-reminder');
    this.root = this.host.attachShadow({ mode: 'open' });
    if (container) this.host.style.cssText = 'position:absolute;inset:0;display:block;border-radius:inherit;overflow:hidden';
    this.render();
  }

  render() {
    const p = this.p, look = p.look || ANM.DEFAULTS.reminderLook;
    const L = ANM.REMINDER_LOOKS[look.preset] || ANM.REMINDER_LOOKS.night;
    const msg = p.note || 'Time to wrap up what you\'re doing.';
    this.root.innerHTML = `<style>:host{${ANM.reminderLookVars(look)}}${REMINDER_CSS}</style>
      <div class="screen${this.container ? ' contained' : ''}${this.compact ? ' compact' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="clock" aria-describedby="msg" tabindex="-1">
        <div class="deco">${decoHTML(L.deco)}</div>
        <div class="center">
          <div class="label"></div>
          <div class="clock" id="clock"><span class="t"></span><span class="ampm"></span></div>
          ${look.date ? '<div class="date"></div>' : ''}
          <div class="msg" id="msg"></div>
          <div class="actions"></div>
        </div>
      </div>`;
    this.root.querySelector('.label').textContent = (p.label || 'Reminder') + (p.until ? ` · until ${p.until}` : '');
    this.root.querySelector('.msg').textContent = msg;
    this.tick();
    if (!this.compact) this.renderActions();
  }

  tick() {
    const now = new Date();
    const look = this.p.look || ANM.DEFAULTS.reminderLook;
    const { time, ampm } = ANM.formatTime(now, look.clock, look.seconds);
    this.root.querySelector('.t').textContent = time;
    this.root.querySelector('.ampm').textContent = ampm;
    const d = this.root.querySelector('.date');
    if (d) d.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  }

  // A button that only fires after being held down for `ms` (mouse, touch, or Space/Enter).
  holdButton(btn, ms, done) {
    btn.style.setProperty('--hold', ms + 'ms');
    btn.insertAdjacentHTML('afterbegin', '<i class="fill"></i>');
    let timer = null;
    const start = (e) => {
      if (btn.disabled || timer) return;
      if (e && e.type === 'keydown' && e.repeat) return;
      btn.classList.add('holding');
      timer = setTimeout(() => { timer = null; btn.classList.remove('holding'); done(); }, ms);
    };
    const stop = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
    btn.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => btn.addEventListener(ev, stop));
    this.handleKeys(btn, {
      keydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(e); } },
      keyup: (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }
    });
  }

  // Key handling for one of our controls. Full screen, onKey() calls these (the events themselves are
  // stopped before they get here); in the settings preview they're ordinary listeners.
  handleKeys(el, handlers) {
    this.keyHandlers.set(el, handlers);
    for (const [type, fn] of Object.entries(handlers)) el.addEventListener(type, fn);
  }

  onKey(e) {
    if (e.key === 'Escape') e.preventDefault();
    if (e.target !== this.host) {
      // The page took the focus: take it back, so what you type lands in the reminder.
      if (e.type !== 'keydown') return;
      if (e.key === 'Tab' || e.key === ' ' || e.key === 'Enter') e.preventDefault();
      this.focusFirst();
      return;
    }
    const handlers = this.keyHandlers.get(this.root.activeElement);
    if (handlers && handlers[e.type]) handlers[e.type](e);
  }

  renderActions() {
    const p = this.p;
    const box = this.root.querySelector('.actions');
    const challenge = p.challenge || 'hold';
    box.innerHTML = `<div class="gate"></div><div class="row">
        <button class="snooze"><span></span></button>
        <button class="dismiss primary"><span></span></button>
      </div><div class="hint" aria-live="polite"></div>`;
    const snooze = box.querySelector('.snooze'), dismiss = box.querySelector('.dismiss');
    const hint = box.querySelector('.hint'), gate = box.querySelector('.gate');
    const snoozeLabel = p.snoozesLeft > 0 ? `Snooze ${p.snoozeMin} min (${p.snoozesLeft} left)` : 'No snoozes left';
    snooze.querySelector('span').textContent = snoozeLabel;
    if (p.snoozesLeft <= 0) snooze.disabled = true;
    if (p.noSnooze) snooze.style.display = 'none'; // limit nudges: just dismiss (they come back in 10 min)

    const finish = (kind) => {
      this.hide();
      (kind === 'snooze' ? this.onSnooze : this.onDismiss)();
    };
    // Snoozing always takes a short hold, so it can't happen by reflex.
    this.holdButton(snooze, 1200, () => finish('snooze'));
    snooze.title = 'Hold to snooze';

    if (challenge === 'hold') {
      dismiss.querySelector('span').textContent = 'Hold to dismiss';
      this.holdButton(dismiss, 3000, () => finish('dismiss'));
      hint.textContent = p.every ? `Press and hold. I'll check in again in ${p.every} min.` : 'Press and hold';
    } else if (challenge === 'wait') {
      let left = 30;
      snooze.disabled = dismiss.disabled = true;
      dismiss.querySelector('span').textContent = 'Dismiss';
      const step = () => {
        if (left <= 0) {
          dismiss.disabled = false;
          snooze.disabled = p.snoozesLeft <= 0;
          hint.textContent = '';
          return;
        }
        hint.textContent = `Take a breath. You can choose in ${left}s.`;
        left--;
        this.waitTimer = setTimeout(step, 1000);
      };
      step();
      dismiss.addEventListener('click', () => !dismiss.disabled && finish('dismiss'));
    } else {
      // type a phrase / quick math: dismiss unlocks once the answer is right
      let check, placeholder;
      if (challenge === 'type') {
        const phrase = (p.phrase || "I'm wrapping up for tonight").trim();
        placeholder = `Type: ${phrase}`;
        const norm = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
        check = (v) => norm(v) === norm(phrase);
      } else {
        const a = 11 + Math.floor(Math.random() * 30), b = 6 + Math.floor(Math.random() * 20);
        placeholder = `What's ${a} + ${b}?`;
        check = (v) => parseInt(v, 10) === a + b;
      }
      gate.innerHTML = '<input type="text" autocomplete="off" spellcheck="false">';
      const input = gate.querySelector('input');
      input.placeholder = placeholder;
      input.setAttribute('aria-label', placeholder);
      input.addEventListener('paste', (e) => e.preventDefault());
      input.addEventListener('drop', (e) => e.preventDefault());
      dismiss.querySelector('span').textContent = 'Dismiss';
      dismiss.disabled = true;
      input.addEventListener('input', () => {
        const ok = check(input.value);
        dismiss.disabled = !ok;
        gate.classList.toggle('ok', ok);
      });
      this.handleKeys(input, { keydown: (e) => { if (e.key === 'Enter' && !dismiss.disabled) finish('dismiss'); } });
      dismiss.addEventListener('click', () => !dismiss.disabled && finish('dismiss'));
    }
  }

  show() {
    if (this.host.isConnected) return;
    if (!this.container && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    (this.container || document.documentElement).appendChild(this.host);
    this.clock = setInterval(() => { if (!this.expired()) this.tick(); }, 1000);
    // Coming back to a tab or waking the laptop: don't wait for the next tick to notice it's over.
    this.onVisible = () => this.expired();
    document.addEventListener('visibilitychange', this.onVisible);
    if (!this.container) {
      // Freeze the page underneath and keep keyboard focus inside the reminder.
      this.prevOverflow = document.documentElement.style.getPropertyValue('overflow');
      document.documentElement.style.setProperty('overflow', 'hidden', 'important');
      ANM.reminderKeys.screen = this;
      // If the page tries to remove us, come right back.
      this.guard = new MutationObserver(() => { if (!this.host.isConnected && !this.closed) document.documentElement.appendChild(this.host); });
      this.guard.observe(document.documentElement, { childList: true });
    }
    // Only the real full-screen reminder takes focus; a preview inside the settings page must not
    // (focusing an element scrolls the page to it).
    if (!this.container) setTimeout(() => this.focusFirst(), 50);
  }

  // Past its end time (the window is over): close quietly. True if it closed.
  expired() {
    if (this.closed || !this.p.end || Date.now() < this.p.end) return false;
    this.hide();
    this.onExpire();
    return true;
  }

  focusFirst() {
    // With every button still locked ("wait it out"), hold the focus on the screen itself.
    const el = this.root.querySelector('input, button:not([disabled])') || this.root.querySelector('.screen');
    if (el) el.focus({ preventScroll: true });
  }

  hide() {
    this.closed = true;
    clearInterval(this.clock);
    clearTimeout(this.waitTimer);
    if (this.guard) this.guard.disconnect();
    document.removeEventListener('visibilitychange', this.onVisible);
    if (ANM.reminderKeys.screen === this) ANM.reminderKeys.screen = null;
    if (!this.container) {
      if (this.prevOverflow) document.documentElement.style.setProperty('overflow', this.prevOverflow);
      else document.documentElement.style.removeProperty('overflow');
    }
    this.host.remove();
  }
};

// The small "coming up in 10 minutes" note.
ANM.reminderToast = function (text, look) {
  const host = document.createElement('anm-reminder-toast');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>:host{${ANM.reminderLookVars(look || ANM.DEFAULTS.reminderLook)}all:initial}
    .t{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);z-index:2147483646;opacity:0;
      background:var(--bg);color:var(--ink);font:700 15px/1.3 var(--font);padding:12px 20px;border-radius:999px;
      box-shadow:0 10px 30px rgba(0,0,0,.25);transition:opacity .4s,transform .4s;white-space:nowrap}
    .t.in{opacity:1;transform:translate(-50%,0)}</style><div class="t" role="status"></div>`;
  root.querySelector('.t').textContent = text;
  document.documentElement.appendChild(host);
  requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector('.t').classList.add('in')));
  setTimeout(() => { root.querySelector('.t').classList.remove('in'); setTimeout(() => host.remove(), 500); }, 9000);
};
