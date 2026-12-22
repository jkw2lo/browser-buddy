// Fallback reminder tab: opened when the tab you're on can't show the reminder itself
// (new tab page, Chrome's own pages). Closes itself once you snooze or dismiss,
// or when the reminder's time window is over.
let screen = null;

function show(payload) {
  if (screen) return;
  document.title = `${payload.label || 'Reminder'} · Browser Buddy`;
  screen = new ANM.ReminderScreen(payload, {
    onSnooze: () => { chrome.runtime.sendMessage({ type: 'reminderSnooze' }); window.close(); },
    onDismiss: () => { chrome.runtime.sendMessage({ type: 'reminderDismiss' }); window.close(); },
    onExpire: () => window.close()
  });
  screen.show();
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'reminderShow') show(msg.payload);
  if (msg && msg.type === 'reminderHide') window.close();
});

chrome.runtime.sendMessage({ type: 'getActiveReminder' }).then((p) => (p ? show(p) : window.close()));
