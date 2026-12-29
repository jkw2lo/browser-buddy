// Background service worker: keeps the network block rules in sync with settings,
// opens tabs for pop-up windows you choose to open from the dock, and tallies lifetime stats.
importScripts('shared/settings.js', 'shared/update.js', 'shared/themes.js', 'tracking.js', 'apps.js', 'one-tab.js');
ANM.Update.start();
ANM.OneTab.start();
ANM.Apps.start();

const PAUSE_RULE_ID = 1;

async function syncRules() {
  const s = await ANM.loadSettings();
  const on = s.enabled && s.networkBlocking;
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    on ? { enableRulesetIds: ['ads'] } : { disableRulesetIds: ['ads'] }
  );
  // Paused sites: allow every request made from pages on those sites.
  const addRules = s.allowlist.length ? [{
    id: PAUSE_RULE_ID,
    priority: 100,
    action: { type: 'allowAllRequests' },
    condition: { requestDomains: s.allowlist, resourceTypes: ['main_frame', 'sub_frame'] }
  }] : [];
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [PAUSE_RULE_ID], addRules });
  await chrome.action.setBadgeBackgroundColor({ color: ANM.getTheme(s.theme).colors.accent });
}

async function setup() {
  try {
    // Show the number of blocked ad requests on the toolbar icon.
    await chrome.declarativeNetRequest.setExtensionActionOptions({ displayActionCountAsBadgeText: true });
  } catch (e) {}
  await syncRules();
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await chrome.storage.sync.set(await ANM.loadSettings()); // fill in defaults
  await setup();
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('setup/setup.html') });
});
chrome.runtime.onStartup.addListener(setup);
chrome.runtime.onStartup.addListener(scheduleReminders);
chrome.runtime.onInstalled.addListener(scheduleReminders);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  syncRules();
  if (changes.reminders || changes.reminderHeadsUp) scheduleReminders();
});

/* ---------- Time reminders ---------- */
// Reminders are time windows (e.g. 11 PM – 6 AM). A light check runs every minute; whenever you're
// inside a window it shows the full-screen clock when the window starts, then again every `every`
// minutes after you dismiss it. Because it's a check rather than one exact alarm, it also catches up
// right after the laptop wakes from sleep or Chrome starts, as long as you're still inside the window.

const TICK = 'reminder-tick';

// What happened in each window:
// { [id]: { win: windowStart, last: lastShownAt, rested: away long enough to have slept, headsUp: windowStart } }
async function getLog() { return (await chrome.storage.local.get({ reminderLog: {} })).reminderLog; }
const setLog = (reminderLog) => chrome.storage.local.set({ reminderLog });

async function scheduleReminders() {
  const s = await ANM.loadSettings();
  if (s.reminders.some((r) => r.on)) {
    const existing = await chrome.alarms.get(TICK);
    if (!existing) chrome.alarms.create(TICK, { delayInMinutes: 0.1, periodInMinutes: 1 });
    checkReminders();
  } else {
    chrome.alarms.clear(TICK);
    await checkReminders(); // takes down one that's still on screen
    await chrome.storage.local.remove('lastHere'); // not kept up to date while no reminder is on
  }
  // clean up alarms from the old one-time-reminder version
  for (const a of await chrome.alarms.getAll()) if (/^(rem:|pre:|snooze$)/.test(a.name)) chrome.alarms.clear(a.name);
}

// Each snooze is half as long as the one before (but at least 2 minutes).
const snoozeLength = (s, used) => Math.max(2, Math.round(s.reminderSnoozeMin / Math.pow(2, used)));

function reminderPayload(active, s) {
  return {
    ...active,
    snoozesLeft: Math.max(0, s.reminderMaxSnoozes - active.snoozes),
    snoozeMin: snoozeLength(s, active.snoozes),
    challenge: s.reminderChallenge,
    phrase: s.reminderPhrase,
    look: s.reminderLook
  };
}

// Tell every tab (content scripts) and every extension page.
async function broadcast(msg) {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) chrome.tabs.sendMessage(t.id, msg).catch(() => {});
  chrome.runtime.sendMessage(msg).catch(() => {});
}

// The reminder that's on screen, or null. One that has run past its end is taken down.
async function getActiveReminder() {
  const { activeReminder: a } = await chrome.storage.session.get('activeReminder');
  if (a && a.end && Date.now() >= a.end) { await clearActiveReminder(); return null; }
  return a || null;
}
async function clearActiveReminder() {
  await chrome.storage.session.remove('activeReminder');
  await broadcast({ type: 'reminderHide' });
}

// Away this long during a night window = you went to bed. The reminder did its job, so it's gone when
// you're back, and stays gone for the rest of that window.
const REST_MS = 4 * 3600e3;

// If you've just come back to the computer after a long time away (idle, locked, asleep or Chrome
// closed), when you left; otherwise null.
async function backSince(now) {
  if (await chrome.idle.queryState(60) !== 'active') return null;
  const { lastHere } = await chrome.storage.local.get('lastHere');
  await chrome.storage.local.set({ lastHere: now });
  return lastHere && now - lastHere >= REST_MS ? lastHere : null;
}

// Does this window cover 3 AM? (A long lunch shouldn't switch off a daytime break reminder.)
function isNightWindow(win) {
  const d = new Date(win.start);
  return [0, 1].some((add) => {
    const three = new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, 3).getTime();
    return three >= win.start && three < win.end;
  });
}

let checking = false;
async function checkReminders() {
  if (checking) return;
  checking = true;
  try {
    const s = await ANM.loadSettings();
    const now = Date.now();
    const log = await getLog();
    const left = await backSince(now);
    if (left) {
      for (const r of s.reminders) {
        const win = r.on && ANM.currentReminderWindow(r, now);
        if (win && isNightWindow(win) && now - Math.max(left, win.start) >= REST_MS) {
          log[r.id] = { ...log[r.id], win: win.start, rested: true };
        }
      }
      await setLog(log);
    }
    const active = await getActiveReminder();
    if (active && active.kind === 'limit') return; // already on screen
    if (active) {
      // Still on screen: leave it up only while its window is on and you haven't slept since.
      const r = s.reminders.find((x) => x.id === active.id);
      const win = r && r.on && ANM.currentReminderWindow(r, now);
      const entry = log[active.id] || {};
      if (win && win.start === active.win && !(entry.win === win.start && entry.rested)) return;
      await clearActiveReminder();
    }
    const { snoozed } = await chrome.storage.session.get('snoozed');
    for (const r of s.reminders) {
      if (!r.on) continue;
      const entry = log[r.id] || {};
      const win = ANM.currentReminderWindow(r, now);
      if (win) {
        if (entry.win !== win.start) { entry.win = win.start; entry.last = 0; entry.rested = false; } // a new window began
        const snoozedHere = snoozed && snoozed.id === r.id && snoozed.win === win.start;
        let due;
        if (entry.rested) due = false;
        else if (snoozedHere) due = now >= snoozed.until;
        else if (!entry.last) due = true; // first check-in of this window
        else due = r.every > 0 && now - entry.last >= r.every * 60e3;
        if (due) {
          log[r.id] = entry;
          await setLog(log);
          await fireReminder(r, win, snoozedHere ? snoozed.snoozes : 0, s);
          return; // one reminder at a time
        }
      } else if (s.reminderHeadsUp) {
        // Heads-up only in the 10 minutes before a window starts, so it can never show up late.
        const next = ANM.nextReminderWindow(r, now);
        if (next && next.start - now <= 10 * 60e3 && next.start > now && entry.headsUp !== next.start) {
          entry.headsUp = next.start;
          broadcast({ type: 'reminderHeadsUp', payload: { label: r.label, start: next.start, look: s.reminderLook } });
        }
      }
      log[r.id] = entry;
    }
    await setLog(log);
  } finally {
    checking = false;
  }
}

async function fireReminder(r, win, snoozes, s) {
  const active = {
    id: r.id, label: r.label, note: r.note || '', snoozes, win: win.start, end: win.end, at: Date.now(),
    until: ANM.clockLabel(win.end, s.reminderLook.clock), every: r.every || 0
  };
  await chrome.storage.session.set({ activeReminder: active });
  await chrome.storage.session.remove('snoozed');
  await broadcast({ type: 'reminderShow', payload: reminderPayload(active, s) });
  // If the tab you're looking at can't show it (new tab page, Chrome settings…), open the
  // reminder in its own tab so it can't be missed.
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let shown = false;
  if (tab) shown = await chrome.tabs.sendMessage(tab.id, { type: 'reminderPing' }).then((x) => x === 'pong', () => false);
  if (!shown) {
    const url = chrome.runtime.getURL('reminder/reminder.html');
    const open = await chrome.tabs.query({ url });
    if (open.length) chrome.tabs.update(open[0].id, { active: true });
    else if (tab) chrome.tabs.create({ url, active: true, windowId: tab.windowId });
    else chrome.windows.create({ url, state: 'maximized' });
  }
}

chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === TICK) checkReminders(); });
// Back at the computer: check right away instead of at the next tick.
chrome.idle.onStateChanged.addListener(async (state) => {
  if (state === 'active' && await chrome.alarms.get(TICK)) checkReminders();
});

async function endReminder(snooze) {
  const s = await ANM.loadSettings();
  const { activeReminder: active } = await chrome.storage.session.get('activeReminder');
  if (!active) return;
  await chrome.storage.session.remove('activeReminder');
  if (active.kind === 'limit') {
    const { limitLog = {} } = await chrome.storage.local.get('limitLog');
    limitLog[active.id] = { day: ANM.dayKey(), last: Date.now() };
    await chrome.storage.local.set({ limitLog });
    broadcast({ type: 'reminderHide' });
    return;
  }
  const log = await getLog();
  log[active.id] = { ...(log[active.id] || {}), win: active.win, last: Date.now() };
  await setLog(log);
  if (snooze && active.snoozes < s.reminderMaxSnoozes) {
    await chrome.storage.session.set({ snoozed: {
      id: active.id, win: active.win, snoozes: active.snoozes + 1,
      until: Date.now() + snoozeLength(s, active.snoozes) * 60e3
    } });
  }
  broadcast({ type: 'reminderHide' });
}

// Tell a tab when its page zoom changes (zoom is per site, so every tab of that site hears it).
chrome.tabs.onZoomChange.addListener(({ tabId, newZoomFactor }) => {
  chrome.tabs.sendMessage(tabId, { type: 'pageZoom', zoom: newZoomFactor }).catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;
  if (msg.type === 'getActiveReminder') {
    Promise.all([getActiveReminder(), ANM.loadSettings()]).then(([a, s]) => {
      // A limit nudge only covers that site's tabs; time reminders cover every tab.
      const host = sender.tab ? hostOf(sender.tab.url) : null;
      const applies = a && (a.kind !== 'limit' || (sender.tab && a.hosts.some((h) => ANM.hostMatches(host, h))));
      reply(applies ? reminderPayload(a, s) : null);
    }, () => reply(null));
    return true;
  }
  if (msg.type === 'ytState' && sender.tab) onYouTubeState(sender.tab.id, msg.mode, msg.playing);
  if (msg.type === 'reminderSnooze') endReminder(true);
  if (msg.type === 'reminderDismiss') endReminder(false);
  if (msg.type === 'openTab' && /^https?:/.test(msg.url)) {
    chrome.tabs.create({ url: msg.url, index: sender.tab ? sender.tab.index + 1 : undefined });
  }
  if (msg.type === 'openOptions') ANM.openSettings(msg.page);
  if (msg.type === 'oneTabOpen' && /^https?:/.test(msg.url)) ANM.OneTab.openAnyway(msg.url, sender.tab);
  // Pinned apps: the dock / popup asks what's open, and jumps.
  if (msg.type === 'appsState') {
    // From a page: that tab. From the toolbar popup: the tab it was opened over.
    (sender.tab ? Promise.resolve(sender.tab) : msg.tabId ? chrome.tabs.get(msg.tabId).catch(() => null) : Promise.resolve(null))
      .then((here) => ANM.Apps.stateFor(here)).then(reply, () => reply([]));
    return true;
  }
  // The tab's page zoom (⌘+ / ⌘−), so the dock can stay the same size at any zoom.
  if (msg.type === 'pageZoom') {
    if (!sender.tab) return;
    chrome.tabs.getZoom(sender.tab.id).then(reply, () => reply(1));
    return true;
  }
  if (msg.type === 'appOpen') ANM.Apps.jump(msg.id, sender.tab, msg.windowId);
  if (msg.type === 'appsGather') {
    (sender.tab ? Promise.resolve(sender.tab) : chrome.tabs.get(msg.tabId).catch(() => null))
      .then((here) => ANM.Apps.gather(here)).then((n) => reply(n), () => reply(0));
    return true;
  }
  if (msg.type === 'bump') {
    chrome.storage.local.get({ lifetime: { ads: 0, popups: 0, sponsored: 0 } }).then(({ lifetime }) => {
      for (const k of Object.keys(lifetime)) lifetime[k] += msg.counts[k] || 0;
      chrome.storage.local.set({ lifetime });
    });
  }
});
