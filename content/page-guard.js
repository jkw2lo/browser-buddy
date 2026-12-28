// Runs in the page's own JavaScript world so it can wrap window.open.
// A window.open() that wasn't triggered by a click or key press is almost always a pop-up ad,
// so it's cancelled and reported to the content script (which puts it in the dock).
// The pop-up mode comes from an attribute the content script sets on <html>.
(() => {
  const realOpen = window.open;
  window.open = function (url, target, features) {
    const mode = document.documentElement && document.documentElement.getAttribute('data-anm-popups');
    const userTriggered = navigator.userActivation ? navigator.userActivation.isActive : true;
    if ((mode === 'dock' || mode === 'block') && !userTriggered) {
      let href = '';
      try { href = new URL(String(url || ''), location.href).href; } catch (e) {}
      window.postMessage({ __anm: 'blocked-open', url: href }, '*');
      return null;
    }
    return realOpen.apply(this, arguments);
  };
})();

// Reddit: "Sign in to reddit.com with Google". Chrome draws this one itself, outside the page, so it
// can't be hidden like other pop-ups; turn down the request for it instead. Only the kind that opens by
// itself ("passive"): the "Continue with Google" button, and Reddit's log-in page, work as usual.
(() => {
  if (!/(^|\.)reddit\.com$/.test(location.hostname) || !navigator.credentials) return;
  const realGet = navigator.credentials.get;
  const on = () => {
    const mode = document.documentElement && document.documentElement.getAttribute('data-anm-popups');
    if (mode) return mode !== 'allow';
    try { return localStorage.getItem('anm-admiral') !== 'off'; } catch (e) { return true; }
  };
  navigator.credentials.get = function (options) {
    const id = options && options.identity;
    const asked = id && (id.mode === 'active' || id.mode === 'button');
    if (id && !asked && on() && !/^\/(login|register|account|password)\b/.test(location.pathname)) {
      return Promise.reject(new DOMException('The request was not allowed.', 'NotAllowedError'));
    }
    return realGet.apply(this, arguments);
  };
})();

// Admiral, a service many sites use to show "you're using an ad blocker" boxes. A small script in the
// page sets up window.admiral and then loads the rest, so stop that script when it sets the name.
// The site's own code gets a stand-in that does nothing, so calls to it don't break the page.
(() => {
  if (window !== window.top || 'admiral' in window) return;
  // Off while the extension is paused here or pop-ups are allowed. main.js says so on <html>, and
  // remembers it in localStorage for the next load, since this runs before settings are read.
  const on = () => {
    const mode = document.documentElement && document.documentElement.getAttribute('data-anm-popups');
    if (mode) return mode !== 'allow';
    try { return localStorage.getItem('anm-admiral') !== 'off'; } catch (e) { return true; }
  };
  // The starter script: written into the page, or loaded from another site. Not the site's own files,
  // and not the page data that frameworks like Next.js write out as scripts.
  const isStarter = (script) => {
    if (!script) return false;
    if (!script.src) return !/__next_f|__NEXT_DATA__|webpackChunk/.test(script.textContent);
    try { return new URL(script.src).origin !== location.origin; } catch (e) { return false; }
  };
  const standIn = function () {};
  let real, blocked = false;
  try {
    Object.defineProperty(window, 'admiral', {
      configurable: false,
      enumerable: false,
      get() { return blocked ? standIn : real; },
      set(value) {
        if (!blocked && !on()) { real = value; return; }
        blocked = true;
        if (isStarter(document.currentScript)) throw new ReferenceError('admiral is not defined');
      }
    });
  } catch (e) {}
})();
