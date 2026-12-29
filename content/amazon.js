// Amazon focus: search, find the thing, done. The home page becomes a search box; search results lose their
// sponsored items, banners and suggestion rows; product pages and the cart keep the item and lose "you might
// also like". Checkout, orders and account pages are never touched. Nothing is removed from the page, only
// hidden, so "Show everything" (bottom left) brings it all back for this tab.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Amazon = {
  HOSTS: /^(www\.|smile\.)?amazon\.(com|ca|co\.uk|de|fr|it|es|nl|se|pl|ie|com\.be|com\.tr|com\.au|com\.mx|com\.br|co\.jp|in|sg|ae|sa|eg|co\.za)$/,
  HINT_KEY: 'anm-amazon',       // localStorage: on or not, so the next page starts calm before settings are read
  ALL_KEY: 'anm-amazon-all',    // sessionStorage: "Show everything" was picked in this tab
  SPONSORED: /^(sponsored|sponsored ad|gesponsert|sponsorisé|sponsorizzato|patrocinado|gesponsord|sponsrad|sponsorowane|sponsorlu|スポンサー|プロモーション|إعلان مُموَّل)$/i,

  isAmazon() { return this.HOSTS.test(location.hostname); },

  // home | search | product | cart | '' (everything else, left alone)
  page() {
    const p = location.pathname.replace(/^\/-\/[a-z]{2}(_[A-Z]{2})?(?=\/|$)/, '') || '/';
    if (/^\/(ref=[^/]*|gp\/homepage\.html.*|index\.html)?$/.test(p)) return 'home';
    if (/^\/s(\/|$)/.test(p)) return 'search';
    if (/\/(dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}(\/|$)/i.test(p)) return 'product';
    if (/^\/(gp\/cart|cart)(\/|$)/.test(p)) return 'cart';
    return '';
  },

  // Runs before settings are read: hide things from the first moment if it was on last time.
  early() {
    if (window.top !== window || !this.isAmazon()) return;
    this.addStyle();
    try { if (localStorage.getItem(this.HINT_KEY) === 'on' && !this.showingAll()) this.mark(this.page()); } catch (e) {}
  },

  start(settings, paused) {
    if (window.top !== window || !this.isAmazon()) return;
    this.settings = settings;
    this.paused = paused;
    this.addStyle();
    this.apply();
    ANM.onSettingsChanged((next) => { this.settings = next; this.apply(); });
    // Amazon adds rows as you scroll, and swaps results without a new page when you filter or sort.
    let timer = null;
    new MutationObserver(() => {
      if (timer || !this.on()) return;
      timer = setTimeout(() => { timer = null; ANM.whenIdle(() => this.apply()); }, 250);
    }).observe(document, { childList: true, subtree: true });
    window.addEventListener('popstate', () => this.apply());
  },

  on() { return !!(this.settings.amazonFocus && this.settings.enabled && !this.paused); },
  showingAll() { try { return sessionStorage.getItem(this.ALL_KEY) === '1'; } catch (e) { return false; } },

  apply() {
    const on = this.on(), page = on ? this.page() : '';
    try { if (on) localStorage.setItem(this.HINT_KEY, 'on'); else localStorage.removeItem(this.HINT_KEY); } catch (e) {}
    const calm = page && !this.showingAll() ? page : '';
    this.mark(calm);
    if (calm === 'search') this.tidyResults();
    if (calm === 'product' || calm === 'cart') this.tidyRows();
    this.draw(page, calm);
  },

  mark(page) {
    const html = document.documentElement;
    if ((html.getAttribute('data-anm-amazon') || '') === page) return;
    if (page) html.setAttribute('data-anm-amazon', page); else html.removeAttribute('data-anm-amazon');
  },

  hide(el) { if (el && !el.hasAttribute('data-anm-amz')) el.setAttribute('data-anm-amz', ''); },

  /* ---------- search results ---------- */

  isSponsored(el) {
    if (el.matches('.AdHolder') || el.querySelector('.AdHolder, .puis-sponsored-label-text, .s-sponsored-label-text, .s-sponsored-label-info-icon, [data-component-type="sp-sponsored-result"], a[href*="/sspa/click"]')) return true;
    return [...el.querySelectorAll('span, a')].some((n) => !n.children.length && n.textContent.length < 24 && this.SPONSORED.test(n.textContent.trim()));
  },

  tidyResults() {
    const PRODUCT = 'a[href*="/dp/"], a[href*="/gp/product/"], a[href*="/sspa/click"], a[href*="/stores/"]';
    for (const el of document.querySelectorAll('.s-main-slot > *')) {
      if (el.hasAttribute('data-anm-amz')) continue;
      const result = el.matches('[data-component-type="s-search-result"], [data-asin]:not([data-asin=""])');
      // Real results stay. Of the rest, page numbers and messages ("No results for…") stay; rows of products and ads go.
      if (result ? this.isSponsored(el) : !el.querySelector('.s-pagination-container') && (el.querySelector(PRODUCT + ', iframe, video, .a-carousel-container') || this.isSponsored(el))) this.hide(el);
    }
  },

  /* ---------- product pages and the cart ---------- */

  // The parts of a page you came for. Nothing that holds one of these is ever hidden.
  KEEP: '#productTitle, #title, #imageBlock, #twister, #twister_feature_div, #inline-twister-expander-content-size_name, #buybox, #desktop_buybox, #add-to-cart-button, #buy-now-button, #corePrice_feature_div, ' +
    '#availability, #feature-bullets, #productDescription, #aplus, #prodDetails, #detailBullets_feature_div, #customerReviews, #reviewsMedley, #cm_cr_dp_d_rating_histogram, ' +
    '#sc-active-cart, #sc-saved-cart, #sc-buy-box, #activeCartViewForm, #nav-belt',

  // Rows of other products, found by what they are (a carousel full of links to other items) since their names change.
  tidyRows() {
    const here = (location.pathname.match(/\/([A-Z0-9]{10})(?=\/|$)/i) || [])[1] || '';
    const rows = '.a-carousel-container, [data-a-carousel-options], [data-component-type="sp-carousel"], [id^="sp_detail"], [id^="sims-"]';
    for (const row of document.querySelectorAll(rows)) {
      if (row.closest('[data-anm-amz]') || row.closest(this.KEEP)) continue;
      const others = new Set([...row.querySelectorAll('a[href*="/dp/"], a[href*="/gp/product/"], a[href*="/sspa/click"]')]
        .map((a) => (decodeURIComponent(a.getAttribute('href')).match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i) || [])[1]).filter((id) => id && id !== here));
      if (others.size < 2) continue;
      // Take its heading along: go up while the block holds nothing you came for.
      let block = row;
      for (let n = row.parentElement, i = 0; n && i < 8 && n !== document.body; n = n.parentElement, i++) {
        if (n.matches(this.KEEP) || n.querySelector(this.KEEP) || /^(dp|dp-container|ppd|centerCol|leftCol|rightCol|sc-page|a-page|pageContent)$/.test(n.id) || n.matches('main, [role="main"]')) break;
        block = n;
        if (n.matches('.celwidget, [data-cel-widget], [id$="_feature_div"]')) break;
      }
      this.hide(block);
    }
  },

  /* ---------- our own bits: the search box and the button ---------- */

  draw(page, calm) {
    if (!page) { if (this.host) this.host.remove(); return; }
    if (!this.host) {
      this.host = document.createElement('anm-amazon');
      const root = this.root = this.host.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${this.CSS}</style>
        <main class="home"><form role="search"><label for="q">What are you looking for?</label>
          <div class="box"><input id="q" type="search" autocomplete="off" spellcheck="false"><button type="submit">Search</button></div></form>
          <nav><a href="/gp/css/order-history">Orders</a><a href="/gp/cart/view.html">Cart</a><a href="/hz/wishlist/ls">Lists</a></nav></main>
        <button type="button" class="all"></button>`;
      root.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const q = root.querySelector('#q').value.trim();
        if (q) location.assign('/s?k=' + encodeURIComponent(q).replace(/%20/g, '+'));
      });
      // Typing here isn't for Amazon's own keyboard shortcuts.
      for (const type of ['keydown', 'keypress', 'keyup']) root.addEventListener(type, (e) => e.stopPropagation());
      root.querySelector('.all').addEventListener('click', () => {
        try { if (this.showingAll()) sessionStorage.removeItem(this.ALL_KEY); else sessionStorage.setItem(this.ALL_KEY, '1'); } catch (e) {}
        this.apply();
      });
    }
    const style = ANM.themeVars(ANM.getTheme(this.settings.theme));
    if (this.host.getAttribute('style') !== style) this.host.setAttribute('style', style);
    const home = this.root.querySelector('.home'), all = this.root.querySelector('.all'), was = home.hidden;
    home.hidden = calm !== 'home';
    const words = calm ? 'Show everything' : 'Back to focus';
    if (all.textContent !== words) all.textContent = words;
    if (!this.host.isConnected) { document.documentElement.appendChild(this.host); this.focused = false; }
    if (!home.hidden && (was || !this.focused)) { this.focused = true; this.root.querySelector('#q').focus({ preventScroll: true }); }
  },

  addStyle() {
    if (document.getElementById('anm-amazon-style')) return;
    const style = document.createElement('style');
    style.id = 'anm-amazon-style';
    const at = (pages, list) => list.map((sel) => `html:is(${pages.map((p) => `[data-anm-amazon="${p}"]`).join(', ')}) ${sel}`).join(',\n') + ' { display: none !important; }\n';
    style.textContent = `html[data-anm-amazon="home"] { overflow: hidden !important; }
      html[data-anm-amazon="home"] body { visibility: hidden !important; }
      html[data-anm-amazon] [data-anm-amz] { display: none !important; }\n` +
      // Everywhere: the strip of deals and departments, holiday banners, and "Related to items you've viewed".
      at(['search', 'product', 'cart'], ['#nav-main', '#nav-swmslot', '#nav-progressive-subnav', '#rhf', '#rhf-container', '[id^="ape_"]', '[data-ad-details]']) +
      at(['search'], ['.s-main-slot > .AdHolder', '[data-component-type="sp-sponsored-result"]', '[data-component-type="s-deal-badge"]', '[cel_widget_id*="TOP_BANNER"]:not([cel_widget_id*="MESSAGE"])', '[cel_widget_id*="VIDEO_SINGLE_PRODUCT"]']) +
      at(['product'], ['[id^="sp_detail"]', '[id^="sponsoredProducts"]', '#similarities_feature_div', '[id^="sims-consolidated"]', '#sims-fbt', '#purchase-sims-feature', '#session-sims-feature',
        '#percolate-ui-ilm_div', '#dp-ads-center-promo_feature_div', '#amsDetailRight_feature_div', '#valuePick_feature_div', '#HLCXComparisonWidget_feature_div']);
    (document.head || document.documentElement).appendChild(style);
  },

  CSS: `
    :host { all: initial; position: static; font-family: var(--anm-font); }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .home { position: fixed; inset: 0; z-index: 2147482000; display: grid; align-content: center; justify-items: center; gap: 26px; padding: 24px; background: var(--anm-bg); color: var(--anm-ink); }
    form { width: min(620px, 100%); text-align: center; }
    label { display: block; margin-bottom: 20px; font: 750 28px/1.25 var(--anm-font); }
    .box { display: flex; gap: 6px; padding: 6px; background: var(--anm-surface); border: 1.5px solid var(--anm-border); border-radius: 999px; }
    .box:focus-within { border-color: var(--anm-accent); }
    input { all: unset; flex: 1; min-width: 0; padding: 12px 18px; font: 500 17px/1.3 var(--anm-font); color: var(--anm-ink); }
    input::-webkit-search-cancel-button { cursor: pointer; }
    button { all: unset; cursor: pointer; }
    .box button { flex: none; display: grid; place-items: center; padding: 0 24px; border-radius: 999px; background: var(--anm-accent); color: var(--anm-accent-ink); font: 700 15px/1 var(--anm-font); }
    nav { display: flex; gap: 24px; }
    a { color: var(--anm-muted); font: 600 14px/1.3 var(--anm-font); text-decoration: none; }
    a:hover { color: var(--anm-ink); text-decoration: underline; text-underline-offset: 3px; }
    .all { position: fixed; left: 16px; bottom: 16px; z-index: 2147482001; padding: 8px 14px; border-radius: 999px; background: var(--anm-surface); color: var(--anm-ink); border: 1px solid var(--anm-border); font: 600 12.5px/1.2 var(--anm-font); }
    .all:hover { background: var(--anm-soft); }
    :is(button, a):focus-visible { outline: 3px solid var(--anm-accent); outline-offset: 2px; }`
};

ANM.Amazon.early();
