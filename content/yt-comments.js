// Comments beside a video (part of YouTube Focus): a compact list drawn in the page's margin, so the video
// never moves. YouTube's own comments section does the loading, out of sight; this reads each comment's
// name, age, text, likes and replies from it. They can also roll by themselves, up the side or along a line
// under the video (Settings → Look → YouTube Focus → Customize it yourself → Watching a video → Comments).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YTComments = {
  THUMB: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.2 9 9.4 2.9c1.2 0 2 .9 1.8 2.1L10.700 8h4.500c1.100 0 1.900 1 1.600 2.100l-1.300 5.200c-.2.900-1 1.500-1.900 1.500H6.200zM3 9h3.200v7.800H3z" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg>',
  ROLL_MAX: 30,

  // 'list' (scroll it yourself), 'roll' (up the side) or 'ticker' (a line under the video).
  chatStyle() {
    const s = this.settings.ytCommentStyle;
    if (s === 'roll' && matchMedia('(prefers-reduced-motion: reduce)').matches) return 'list';
    return ['roll', 'ticker'].includes(s) ? s : 'list';
  },

  startChat() {
    const talk = this.talk = this.barRoot.querySelector('.talk'), style = this.chatStyle();
    if (this.talkFor === this.chatEl && this.talkStyle === style && !talk.hidden) { this.placeChat(); return; }
    this.stopChat();
    this.talkFor = this.chatEl;
    this.talkStyle = style;
    this.talkSince = Date.now();
    talk.className = 'talk ' + style;
    talk.innerHTML = '<div class="reel"></div><p class="tk-note">Loading comments…</p>';
    talk.hidden = false;
    if (!talk.wired) {
      talk.wired = true;
      talk.addEventListener('scroll', () => { if (talk.scrollTop + talk.clientHeight > talk.scrollHeight - 500) this.moreChat(); }, { passive: true });
      const hold = (on) => { this.talkHeld = on; if (this.reelRun) on ? this.reelRun.pause() : this.reelRun.play(); };
      talk.addEventListener('pointerenter', () => hold(true));
      talk.addEventListener('pointerleave', () => hold(false));
    }
    this.placeChat();
    this.drawChat();
    this.talkTimer = setInterval(() => { this.placeChat(); this.drawChat(); }, 700);
  },

  stopChat() {
    clearInterval(this.talkTimer);
    if (this.reelRun) this.reelRun.cancel();
    this.reelRun = null;
    this.reelSig = '';
    this.talkRows = new Map();
    this.talkFor = null;
    this.talkHeld = false;
    if (this.talk) { this.talk.hidden = true; this.talk.innerHTML = ''; }
  },

  // YouTube loads the next comments when the end of its own (unseen) list comes into view.
  moreChat() {
    if (this.chatEl) this.chatEl.scrollTop = this.chatEl.scrollHeight;
  },

  /* ---------- where it goes ---------- */

  // In the margin right of the video, clear of apps pinned there. In a narrow window there's no margin, so the
  // list goes under the video. The ticker always goes under it.
  placeChat() {
    const talk = this.talk, p = document.querySelector('ytd-watch-flexy #movie_player');
    if (!talk || talk.hidden || !p) return;
    const v = p.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight;
    let box;
    if (this.talkStyle === 'ticker') {
      const room = Math.max(44, H - v.bottom);
      box = { left: v.left, top: Math.min(H - 42, v.bottom + (room - 40) / 2), width: v.width, height: 40 };
    } else if (document.documentElement.hasAttribute('data-anm-fp-low')) {
      box = { left: 32, top: v.bottom + 16, width: W - 64, height: H - v.bottom - 32 };
    } else {
      const left = v.right + 12;
      let width = Math.min(340, W - left - 10), top = Math.max(64, v.top), bottom = H - 52;
      const dock = document.querySelector('anm-apps-dock.right:not(.tuck)'), d = dock && dock.getBoundingClientRect();
      if (d && d.width && d.left < left + width) {
        if (d.left - 10 - left >= 130) width = d.left - 10 - left;
        else if (d.top - top >= bottom - d.bottom) bottom = Math.min(bottom, d.top - 14);
        else top = Math.max(top, d.bottom + 14);
      }
      box = { left, top, width, height: bottom - top };
    }
    for (const k in box) talk.style[k] = Math.max(0, Math.round(box[k])) + 'px';
  },

  /* ---------- reading YouTube's comments ---------- */

  readComment(el) {
    const text = (sel) => { const n = el.querySelector(sel); return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const body = el.querySelector('#content-text');
    const words = (n) => (n.nodeType === 3 ? n.data : n.nodeName === 'IMG' ? n.alt || '' : n.nodeName === 'BR' ? '\n' : [...n.childNodes].map(words).join(''));
    return {
      name: (text('#author-text') || text('#author-comment-badge')).replace(/^@/, ''),
      when: text('#published-time-text').replace(/\s*\(.*\)$/, ''),
      text: body ? words(body).trim() : '',
      likes: text('#vote-count-middle')
    };
  },

  // The comments loaded so far, without replies: [[YouTube's element, comment]].
  readChat() {
    if (!this.chatEl) return [];
    return [...this.chatEl.querySelectorAll('ytd-comment-thread-renderer')]
      .filter((t) => !t.parentElement.closest('ytd-comment-thread-renderer'))
      .map((t) => {
        const c = this.readComment(t.querySelector('#comment') || t);
        const more = t.querySelector('#more-replies, #more-replies-sub-thread');
        c.replies = more ? more.textContent.replace(/\s+/g, ' ').trim() : '';
        return [t, c];
      }).filter(([, c]) => c.name && c.text);
  },

  /* ---------- drawing ---------- */

  chatRow(c, thread) {
    const add = (parent, tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; parent.appendChild(n); return n; };
    const row = document.createElement('article');
    row.className = 'tk';
    const meta = add(row, 'div', 'tk-meta');
    if (c.likes && c.likes !== '0') { const up = add(meta, 'span', 'tk-up'); up.innerHTML = this.THUMB; add(up, 'span', '', c.likes); up.title = c.likes + ' likes'; }
    const who = add(row, 'div', 'tk-who');
    add(who, 'b', '', c.name);
    add(who, 'span', '', ' ' + c.when);
    add(row, 'p', 'tk-text', c.text);
    if (thread && c.replies) {
      const b = add(meta, 'button', 'tk-more', '+'), subs = add(row, 'div', 'tk-subs');
      b.type = 'button';
      b.title = c.replies;
      b.setAttribute('aria-label', 'Show ' + c.replies);
      b.setAttribute('aria-expanded', 'false');
      subs.hidden = true;
      b.addEventListener('click', () => {
        subs.hidden = !subs.hidden;
        b.textContent = subs.hidden ? '+' : '−';
        b.setAttribute('aria-expanded', String(!subs.hidden));
        if (!subs.hidden && !subs.children.length) this.loadReplies(thread, subs);
      });
    }
    return row;
  },

  // Presses YouTube's own "N replies" button, then copies the replies it loads.
  async loadReplies(thread, subs) {
    subs.innerHTML = '<p class="tk-note">Loading…</p>';
    const btn = [...thread.querySelectorAll('#more-replies button, #more-replies-sub-thread button')].find((b) => b.getClientRects().length) || thread.querySelector('#more-replies button');
    thread.scrollIntoView({ block: 'start' }); // (only YouTube's unseen list scrolls)
    if (btn) btn.click();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 200));
      if (!subs.isConnected) return;
      const found = [...thread.querySelectorAll('#replies ytd-comment-view-model')].map((el) => this.readComment(el)).filter((c) => c.name && c.text);
      if (found.length) { subs.replaceChildren(...found.map((c) => this.chatRow(c))); return; }
    }
    subs.innerHTML = '<p class="tk-note">Couldn\'t load the replies.</p>';
  },

  drawChat() {
    const talk = this.talk, all = this.readChat(), note = talk.querySelector('.tk-note:last-child'), reel = talk.querySelector('.reel');
    if (!reel) return;
    if (!all.length) {
      if (note && Date.now() - this.talkSince > 12000) note.textContent = 'No comments to show.';
      return;
    }
    if (note && note.parentElement === talk) note.remove();
    if (this.talkStyle === 'list') {
      for (const [t, c] of all) {
        if (this.talkRows.has(t)) continue;
        const row = this.chatRow(c, t);
        this.talkRows.set(t, row);
        reel.appendChild(row);
      }
      if (talk.scrollHeight <= talk.clientHeight + 200) this.moreChat();
      return;
    }
    this.rollChat(reel, all.slice(0, this.ROLL_MAX).map(([, c]) => c));
  },

  // The top comments, moving by themselves and starting over at the end. The pointer holds them still.
  rollChat(reel, list) {
    const across = this.talkStyle === 'ticker', talk = this.talk;
    const sig = list.length + ':' + (across ? '' : talk.clientWidth);
    if (sig === this.reelSig) return;
    this.reelSig = sig;
    const was = this.reelRun ? (this.reelRun.currentTime || 0) : 0;
    if (this.reelRun) this.reelRun.cancel();
    this.reelRun = null;
    const rows = () => list.map((c) => this.chatRow(across ? { ...c, text: c.text.replace(/\s+/g, ' ').slice(0, 280) + (c.text.length > 280 ? '…' : '') } : c));
    const size = () => (across ? reel.scrollWidth : reel.scrollHeight);
    const view = across ? talk.clientWidth : talk.clientHeight;
    reel.replaceChildren(...rows());
    if (across && matchMedia('(prefers-reduced-motion: reduce)').matches) return; // it can be scrolled sideways
    for (let i = 0; i < 20 && size() < view; i++) reel.append(...rows());
    const half = [...reel.children].map((n) => n.cloneNode(true));
    for (const n of half) n.setAttribute('aria-hidden', 'true');
    reel.append(...half);
    const step = across ? half[0].offsetLeft - reel.children[0].offsetLeft : half[0].offsetTop - reel.children[0].offsetTop;
    const speed = across ? 60 : 24; // px a second
    this.reelRun = reel.animate([{ transform: 'none' }, { transform: across ? `translateX(-${step}px)` : `translateY(-${step}px)` }], { duration: step / speed * 1000, iterations: Infinity });
    this.reelRun.currentTime = was;
    if (this.talkHeld) this.reelRun.pause();
  },

  CHAT_CSS: `
    .talk { position: fixed; box-sizing: border-box; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; color: var(--tk-ink, var(--anm-ink)); font: 400 12px/1.42 var(--anm-font); text-shadow: none; }
    .talk[hidden], :host(.collapsed) .talk { display: none; }
    .tk { display: flow-root; margin: 0 0 16px; overflow-wrap: anywhere; }
    .tk-who { color: var(--tk-muted, var(--anm-muted)); font-size: 11px; }
    .tk-who b { font-weight: 650; margin-right: 4px; } .tk-who span { display: inline-block; }
    .tk-text { margin: 2px 0 0; white-space: pre-wrap; }
    .tk-meta { float: right; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; margin: 0 0 2px 8px; color: var(--tk-muted, var(--anm-muted)); font-size: 11px; }
    .tk-up { display: flex; align-items: center; gap: 3px; white-space: nowrap; }
    .tk-up svg { width: 12px; height: 12px; flex: none; }
    .tk-more { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font: 600 14px/1 system-ui, sans-serif; color: var(--tk-ink, var(--anm-ink)); background: var(--anm-soft); text-shadow: none; }
    .tk-more:hover { background: var(--anm-border); }
    .tk-subs { clear: both; margin: 8px 0 0; padding-left: 8px; border-left: 2px solid var(--anm-border); }
    .tk-subs[hidden] { display: none; }
    .tk-subs .tk { margin-bottom: 10px; }
    .tk-note { margin: 0; color: var(--tk-muted, var(--anm-muted)); }
    .talk.roll { overflow: hidden; -webkit-mask-image: linear-gradient(transparent, #000 28px, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(transparent, #000 28px, #000 calc(100% - 28px), transparent); }
    .talk.ticker { overflow: auto hidden; display: flex; align-items: center; font-size: 13.5px; -webkit-mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(90deg, transparent, #000 36px, #000 calc(100% - 36px), transparent); }
    .talk.ticker[hidden] { display: none; }
    .ticker .reel { display: flex; flex: none; width: max-content; }
    .ticker .tk { display: flex; align-items: center; gap: 8px; flex: none; margin: 0 44px 0 0; white-space: nowrap; }
    .ticker .tk-who { font-size: 12.5px; } .ticker .tk-text { margin: 0; white-space: nowrap; }
    .ticker .tk-meta { float: none; order: 3; margin: 0; font-size: 12.5px; }`
};
