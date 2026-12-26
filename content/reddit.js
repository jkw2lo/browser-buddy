// Reddit: the prompts to log in, sign up or get the app that keep coming back while you're reading.
// Known ones are hidden by name, before they show. Log-in boxes that open by themselves are left to
// popups.js, which asks isLogin() because Reddit's can be hard to read from outside. Clicking
// "Log in" yourself still works, and Reddit's 18+ checks are left alone.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Reddit = {
  HIDE: [
    // Google's "Sign in to reddit.com with Google" card (not the button on Reddit's log-in page).
    '#credential_picker_container', '#credential_picker_iframe', 'iframe[src*="accounts.google.com/gsi/iframe/select"]',
    // "Get the app" / "Continue in the app" sheets, bars and blockers.
    'shreddit-experience-tree:not(:has([bundlename*="nsfw"], [id*="nsfw"]))',
    'shreddit-async-loader[bundlename="bottom_bar_xpromo"]', 'shreddit-async-loader[bundlename="app_selector"]',
    '[id^="xpromo-"]:not([id*="nsfw"])', '.configured-xpromo', '#app-upsell-blocking-bottom-sheet-direct',
    '.XPromoPopup', '.XPromoPopupRpl', '.XPromoBottomBar', '.mobile-web-redirect-bar',
    // Premium and sign-up bars (the last one is old Reddit's).
    '.premium-banner', '.premium-banner-outer', '.listingsignupbar'
  ],
  // What Reddit's log-in box is made of, wherever it's drawn.
  LOGIN_PARTS: 'auth-flow-manager, auth-flow-modal, shreddit-signup-drawer, iframe[src*="reddit.com/login"], iframe[src*="reddit.com/account/"], iframe[src^="/login"], iframe[src^="/account/"]',

  // Any Reddit page except the ones that are there for logging in.
  here() {
    return /(^|\.)reddit\.com$/.test(location.hostname) && !/^\/(login|register|account|password)\b/.test(location.pathname);
  },

  injectStyle() {
    if (!this.here() || document.getElementById('anm-reddit-style')) return;
    const style = document.createElement('style');
    style.id = 'anm-reddit-style';
    // The prompts also freeze the page behind them.
    style.textContent = `${this.HIDE.join(',\n')} { display: none !important; }
      body:is(.scroll-is-blocked, .scroll-disabled, .rpl-scroll-lock) { overflow: auto !important; touch-action: auto !important; }`;
    (document.head || document.documentElement).appendChild(style);
  },

  isLogin(el, nodes) {
    return this.here() && [el, ...nodes].some((n) => n.matches(this.LOGIN_PARTS));
  }
};
