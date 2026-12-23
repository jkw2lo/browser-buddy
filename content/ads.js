// Cosmetic ad hiding: finds ad slots on the page, hides them, and (depending on the chosen style)
// leaves a themed "spot" in their place. Network blocking happens separately in rules/ad-domains.json.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.AD_SELECTORS = [
  'ins.adsbygoogle',
  'div[id^="div-gpt-ad"]',
  'div[id^="google_ads_iframe"]',
  'iframe[id^="google_ads_iframe"]',
  'iframe[src*="googlesyndication.com"]',
  'iframe[src*="doubleclick.net"]',
  'iframe[src*="amazon-adsystem.com"]',
  'iframe[src*="adnxs.com"]',
  'iframe[src*="taboola.com"]',
  'iframe[src*="outbrain.com"]',
  '[data-google-query-id]',
  'div[data-ad-slot]',
  'amp-ad',
  'amp-embed[type="taboola"]',
  '[id^="taboola-"]',
  '.trc_related_container',
  '.OUTBRAIN',
  '[data-testid="ad-slot"]',
  '[data-testid="StandardAd"]',
  '[aria-label="Advertisement"]',
  '[aria-label="advertisement"]',
  '.ad-slot',
  '.ad-container',
  '.ad-wrapper',
  '.ad-banner',
  '.advertisement',
  '.adsbox',
  '.ad-unit',
  // outstream video ad players
  'div[class*="cnx-main"]',
  '[id^="primis_"]', '.primis-player',
  'div[class*="anyclip-widget"]',
  '[id^="aniBox"]',
  '.vdo_ai_cls', '[id^="vdo_ai"]',
  // food-blog ad networks: Raptive (AdThrive), Mediavine, Ezoic
  'div.adthrive', '.adthrive_header_ad', '[id^="cls-video-container"]',
  'div[class*="adthrive-ad"]', 'div[class*="adthrive-player"]', 'div[class*="adthrive-video"]',
  'div[class*="adthrive-collapse"]', 'div[class*="adthrive-sticky"]', 'div[class*="raptive-ad"]',
  '.mv-ad-box', '.mv-sticky-slot', 'div[class*="mediavine-video"]', '[id^="mediavine-video"]',
  '[id^="ezoic-pub-ad"]', '.ezoic-ad',
  // Google Ad Manager / Prebid slots under other names
  '[id^="google_ads_"]', 'iframe[name^="google_ads_iframe"]', 'iframe[id*="_ads_iframe"]',
  'div[id^="gpt-ad"]', 'div[id^="gpt_ad"]', 'div[id^="dfp-ad"]', 'div[id^="div-ad-"]',
  'div[id^="ad-slot"]', 'div[id^="adslot"]', 'div[id^="ad_unit"]', 'div[id^="ad-unit"]',
  'div[data-ad-unit]', 'div[data-adunit]', 'div[data-ad-placement]', 'div[data-ad-unit-path]',
  'div[data-freestar-ad]', '[id^="freestar-"]', 'div[data-pw-desk]', 'div[data-pw-mobi]',
  '.dfp-ad', '.gpt-ad', '.google-ad', '.googleAd', '.adSlot', '.ad_slot', '.ad__slot', '.ad-placement',
  '.ad-leaderboard', '.leaderboard-ad', '.sidebar-ad', '.ad-sidebar', '.ad-rail', '.rail-ad',
  '.sticky-ad', '.ad-sticky', '.adhesion-ad', '.ad-adhesion', '.footer-ad', '.in-article-ad', '.inline-ad', '.native-ad',
  '[aria-label="advertisement" i]', '[aria-label="advertising" i]', '[aria-label="sponsored ad" i]',
  // more native / recommendation-widget networks
  '[id^="rc-widget"]', '.rc-widget', '[id^="mgid_"]', '.mgbox', '.ntv-ad', '[class*="nativo-"]',
  '.zergnet-widget', '[id^="zergnet"]', '[id^="taboola"]', '.taboola',
  'iframe[src*="adsafeprotected.com"]', 'iframe[src*="2mdn.net"]', 'iframe[src*="adform.net"]',
  'iframe[src*="criteo"]', 'iframe[src*="rubiconproject.com"]', 'iframe[src*="pubmatic.com"]'
].join(',');

// Standard ad sizes (width x height). An iframe at one of these sizes with no real page behind
// it (blank, or from an ad server) is almost always an ad, even when nothing labels it as one.
ANM.AD_SIZES = ['300x250', '728x90', '320x50', '320x100', '160x600', '300x600', '970x250', '970x90',
  '336x280', '468x60', '120x600', '250x250', '300x50', '300x100', '970x66', '980x120', '300x1050', '234x60'];
ANM.SAFE_FRAME = /youtube|youtu\.be|vimeo|dailymotion|spotify|soundcloud|twitter|x\.com|instagram|facebook\.com\/plugins|tiktok|google\.com\/maps|maps\.google|recaptcha|hcaptcha|challenges\.cloudflare|stripe|paypal|disqus|giphy|codepen|jsfiddle|docs\.google|player\.|embed/i;
ANM.AD_FRAME_SRC = /doubleclick|googlesyndication|adservice|amazon-adsystem|adnxs|adsrvr|criteo|rubicon|pubmatic|openx|casalemedia|teads|taboola|outbrain|adform|smartadserver|yieldmo|triplelift|sharethrough|gumgum|media\.net|safeframe|\/ads?\/|[?&]ad(unit|slot|_?size)=/i;
// Labels sites put above an ad box. A box left holding only one of these (and hidden ads) is collapsed.
ANM.AD_LABEL = /^\s*(advertisement|advertisements|advertising|ad|ads|sponsored|sponsored content|story continues below advertisement|article continues below advertisement|continue reading below|scroll to continue( with content)?|anzeige|publicité|publicidad|pubblicità|reklama|広告|广告)\s*$/i;

// Hidden things get several "invisible" properties at once from our own stylesheet, so a site
// that rewrites an ad's inline style (Raptive's sticky footer does) can't bring it back.
ANM.HIDE_CSS = 'display:none!important;visibility:hidden!important;opacity:0!important;' +
  'max-height:0!important;overflow:hidden!important;pointer-events:none!important;';

// Page checks wait while you're scrolling: measuring the page mid-scroll makes scrolling stutter.
ANM.lastScroll = 0;
addEventListener('scroll', () => { ANM.lastScroll = Date.now(); }, { capture: true, passive: true });
ANM.scrolling = () => Date.now() - ANM.lastScroll < 250;
// Run fn now, or shortly after scrolling stops.
ANM.whenIdle = function (fn) {
  if (!ANM.scrolling()) return fn();
  setTimeout(() => ANM.whenIdle(fn), 300);
};

ANM.Ads = {
  spots: [],

  // Called as early as possible (document_start) on every page.
  injectStyle(settings) {
    const style = document.createElement('style');
    style.id = 'anm-hide-style';
    // In the vanish styles ads are hidden by CSS straight away, before they can flash on screen.
    const early = ANM.leavesSpot(settings.adStyle) ? '' : `${ANM.AD_SELECTORS}{${ANM.HIDE_CSS}}`;
    style.textContent = `[data-anm-ad],[data-anm-docked]{${ANM.HIDE_CSS}}${early}`;
    (document.head || document.documentElement).appendChild(style);
  },

  start(ctx) {
    this.ctx = ctx;
    const run = () => ANM.whenIdle(() => this.scan());
    run();
    let timer = null;
    // Busy pages (video players, carousels) change styles many times a second. Style changes only
    // matter on ads we've hidden, so handle those directly and only rescan when elements are added.
    new MutationObserver((records) => {
      let added = false;
      for (const r of records) {
        if (r.type === 'attributes') {
          if (r.target.hasAttribute('data-anm-ad') && r.target.style.display !== 'none') {
            r.target.style.setProperty('display', 'none', 'important');
          }
        } else if (r.addedNodes.length) {
          added = true;
        }
      }
      if (!added || timer) return;
      timer = setTimeout(() => { timer = null; run(); }, 400);
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] }); // (document: <html> can be replaced)
  },

  scan() {
    const { settings } = this.ctx;
    // Re-hide anything a site has tried to show again.
    document.querySelectorAll('[data-anm-ad]').forEach((el) => {
      if (el.style.getPropertyPriority('display') !== 'important' || el.style.display !== 'none') {
        el.style.setProperty('display', 'none', 'important');
      }
    });
    const matches = Array.from(document.querySelectorAll(ANM.AD_SELECTORS)).concat(this.findSizedAdFrames());
    const vanish = !ANM.leavesSpot(settings.adStyle);
    matches.forEach((el) => {
      // Skip ads already handled, anything inside one, and our own elements.
      if (el === document.body || el === document.documentElement) return;
      if (el.closest('[data-anm-ad], anm-spot, anm-dock, #anm-sponsored')) return;
      const rect = el.getBoundingClientRect();
      const pinned = /fixed|sticky/.test(getComputedStyle(el).position);
      el.setAttribute('data-anm-ad', '');
      el.style.setProperty('display', 'none', 'important');
      el.querySelectorAll('video').forEach((v) => v.pause());
      this.ctx.bump('ads');
      if (vanish) this.collapseWrapper(el);

      // Only leave a spot where a visible ad actually was; empty slots just disappear.
      // (Vanish and Seasons leave nothing behind.)
      // Pinned ads (sticky footers, side rails) just disappear too.
      if (!ANM.leavesSpot(settings.adStyle) || pinned || rect.width < 60 || rect.height < 30) return;
      const w = Math.round(rect.width);
      const h = Math.round(Math.min(Math.max(rect.height, 60), 280));
      const spot = ANM.createSpot(this.ctx.theme, settings.adStyle, w, h);
      el.parentNode && el.parentNode.insertBefore(spot, el);
      this.spots.push(spot);
    });
  },

  // Unlabeled ad iframes: standard ad size + blank page or ad-server address.
  findSizedAdFrames() {
    const found = [];
    document.querySelectorAll('iframe:not([data-anm-ad])').forEach((f) => {
      const src = f.getAttribute('src') || '';
      if (ANM.SAFE_FRAME.test(src) || f.closest('[data-anm-ad], anm-spot, anm-dock')) return;
      const w = f.offsetWidth, h = f.offsetHeight;
      if (!w || !h) return;
      const sized = ANM.AD_SIZES.some((sz) => {
        const [aw, ah] = sz.split('x');
        return Math.abs(w - aw) <= 2 && Math.abs(h - ah) <= 2;
      });
      if (!sized) return;
      const blank = !src || src === 'about:blank' || src.startsWith('javascript:');
      const named = /ad|banner|google_|sf_|safeframe|prebid/i.test((f.id || '') + ' ' + (f.name || '') + ' ' + (f.className || ''));
      if ((blank && named) || ANM.AD_FRAME_SRC.test(src) || (blank && f.title && /\b(ad|advertisement|3rd party ad)\b/i.test(f.title))) found.push(f);
    });
    return found;
  },

  // After hiding ads, also hide their now-empty wrappers ("Advertisement" label + blank space).
  collapseWrapper(el) {
    let node = el.parentElement;
    for (let i = 0; i < 3 && node; i++, node = node.parentElement) {
      if (node === document.body || node === document.documentElement || /^(MAIN|ARTICLE|HEADER|NAV|FOOTER|FORM)$/.test(node.tagName)) return;
      if (node.hasAttribute('data-anm-ad') || node.closest('anm-spot, anm-dock')) return;
      if (node.querySelector('anm-spot, video:not([data-anm-ad] video), img:not([data-anm-ad] img), a[href]:not([data-anm-ad] a), input, button')) return;
      // What's left showing once the hidden ads are taken out?
      let text = '';
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) text += c.textContent;
          else if (c.nodeType === 1 && !c.hasAttribute('data-anm-ad') && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(c.tagName)) walk(c);
        }
      };
      walk(node);
      if (text.trim() && !ANM.AD_LABEL.test(text)) return;
      if (node.offsetHeight > 700) return;
      node.setAttribute('data-anm-ad', '');
      node.style.setProperty('display', 'none', 'important');
    }
  },

  retheme() {
    this.spots.forEach((s) => s.isConnected && ANM.renderSpot(s, this.ctx.theme, this.ctx.settings.adStyle));
  }
};
