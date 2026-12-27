// Pop-ups and stuck-on bars that particular sites build into their own pages, hidden by name before
// they show. Anything that isn't listed here is left to popups.js, which goes by how a box looks.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Sites = {
  LIST: [
    {
      // The Kitchn and its sister sites: promo ribbon, bars stuck to the top and bottom, cookie bar,
      // and the video that follows you down the side.
      host: /(^|\.)(thekitchn|apartmenttherapy|cubbyathome|dormtherapy)\.com$/,
      hide: ['.PromotionalRibbon', '.StickyBanner', '.DesktopStickyBanner', '.StickyFooter', '.PostDesktopStickyFooter',
        '[data-testid="PostDesktopStickyFooter"]', '.GdprBanner', '.Video--right_rail']
    }
  ],

  injectStyle() {
    const site = this.LIST.find((s) => s.host.test(location.hostname));
    if (!site || document.getElementById('anm-site-style')) return;
    const style = document.createElement('style');
    style.id = 'anm-site-style';
    style.textContent = `${site.hide.join(',\n')} { display: none !important; }`;
    (document.head || document.documentElement).appendChild(style);
  }
};
