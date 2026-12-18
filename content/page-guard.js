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
