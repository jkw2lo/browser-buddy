// Shows the full-screen time reminder on this page when the background worker says so.
// Runs on every page, including ones where ad blocking is paused.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.Reminders = {
  screen: null,

  start() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg) return;
      if (msg.type === 'reminderPing') reply('pong');
      if (msg.type === 'reminderShow') this.show(msg.payload);
      if (msg.type === 'reminderHide') this.hide();
      if (msg.type === 'reminderHeadsUp') this.headsUp(msg.payload);
    });
    // A reminder might already be on screen in other tabs (e.g. this tab was opened after it went off).
    try {
      chrome.runtime.sendMessage({ type: 'getActiveReminder' }).then((p) => { if (p) this.show(p); }).catch(() => {});
    } catch (e) {}
  },

  send(type) {
    try { chrome.runtime.sendMessage({ type }).catch(() => {}); } catch (e) {}
  },

  show(payload) {
    if (this.screen) return;
    this.screen = new ANM.ReminderScreen(payload, {
      onSnooze: () => { this.screen = null; this.send('reminderSnooze'); },
      onDismiss: () => { this.screen = null; this.send('reminderDismiss'); },
      onExpire: () => { this.screen = null; } // its time window is over
    });
    this.screen.show();
  },

  hide() {
    if (!this.screen) return;
    this.screen.hide();
    this.screen = null;
  },

  headsUp({ label, start, look }) {
    const mins = Math.max(1, Math.round((start - Date.now()) / 60e3));
    ANM.reminderToast(`${label || 'Reminder'} starts in ${mins} minute${mins === 1 ? '' : 's'} · ${ANM.clockLabel(start, look && look.clock)}`, look);
  }
};
