// Spots an update that's on disk but not running yet. For an extension loaded from a folder, Chrome reads
// the menu and settings pages fresh each time, but keeps running the old code in web pages until the
// extension is reloaded. (An extension from the Chrome Web Store is replaced whole, so this stays quiet.)
globalThis.ANM = globalThis.ANM || {};

ANM.Update = {
  KEY: 'codeStamp',             // storage.session: the code as it was when Chrome loaded it (cleared by a reload)
  REFRESH_KEY: 'refreshTab',    // storage.local: the tab to refresh once the reload is done

  // A fingerprint of the files that only change with a reload.
  async stamp() {
    const read = async (path) => (await fetch(chrome.runtime.getURL(path), { cache: 'no-store' })).text();
    const manifest = await read('manifest.json'), m = JSON.parse(manifest), worker = m.background.service_worker;
    const code = await read(worker), imports = (code.match(/importScripts\(([^)]*)\)/) || ['', ''])[1];
    const files = [...new Set([...m.content_scripts.flatMap((c) => [...(c.js || []), ...(c.css || [])]), ...[...imports.matchAll(/'([^']+)'/g)].map((x) => x[1])])];
    const all = [manifest, code, ...await Promise.all(files.map(read))].join('\0');
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  },

  // In the background: remember the code this run started with, and finish off a reload asked for in the menu.
  async start() {
    try {
      if (!(await chrome.storage.session.get(this.KEY))[this.KEY]) await chrome.storage.session.set({ [this.KEY]: await this.stamp() });
      const { [this.REFRESH_KEY]: id } = await chrome.storage.local.get(this.REFRESH_KEY);
      if (id === undefined) return;
      await chrome.storage.local.remove(this.REFRESH_KEY);
      await chrome.tabs.reload(id);
    } catch (e) {} // (the tab may be gone)
  },

  // In the menu: is there newer code waiting?
  async waiting() {
    try {
      const was = (await chrome.storage.session.get(this.KEY))[this.KEY];
      return !!was && was !== await this.stamp();
    } catch (e) { return false; } // halfway through being copied, say
  },

  async apply(tabId) {
    if (tabId !== undefined) await chrome.storage.local.set({ [this.REFRESH_KEY]: tabId });
    chrome.runtime.reload();
  }
};
