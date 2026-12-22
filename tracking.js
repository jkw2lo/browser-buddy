// Time tracking (runs in the background worker; everything stays in chrome.storage.local).
//
// Every time something relevant changes (you switch tabs or windows, a page navigates, you go idle,
// a YouTube video starts or stops) and once a minute, the time since the last check is added to
// today's totals for whatever was going on:
//   - active time per site: the tab in front, in the focused Chrome window, while you're at the computer
//   - YouTube: Shorts / watching (a video playing) / browsing for something to watch / background
//     (a YouTube video playing while you're looking at something else)
// Gaps longer than 3 minutes (laptop asleep, browser closed) are not counted.

const TRACK_TICK = 'track-tick';
const NONE = -1; // chrome.windows.WINDOW_ID_NONE

// Live state, mirrored to session storage because the worker can be stopped between events.
let rt = { focusedWin: NONE, idle: 'active', yt: {} }; // yt: { [tabId]: { mode: 'shorts'|'watch'|'browse', playing } }
const rtReady = (async () => {
  const { trackRT } = await chrome.storage.session.get('trackRT');
  if (trackRT) rt = trackRT;
  else {
    try {
      const w = await chrome.windows.getLastFocused();
      if (w && w.focused) rt.focusedWin = w.id;
    } catch (e) {}
  }
})();
const saveRT = () => chrome.storage.session.set({ trackRT: rt });

const hostOf = (url) => {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : null;
  } catch (e) { return null; }
};

async function trackSnapshot() {
  let tab = null;
  if (rt.focusedWin !== NONE) [tab] = await chrome.tabs.query({ active: true, windowId: rt.focusedWin });
  const host = tab ? hostOf(tab.url) : null;
  const ytTab = tab && rt.yt[tab.id];
  // Watching a video with your hands off the keyboard still counts.
  const present = rt.idle === 'active' || (ytTab && ytTab.playing) || (tab && tab.audible);
  const state = { host: host && present ? host : null, yt: null, ytBackground: false };
  if (state.host && ANM.isYouTubeHost(state.host)) {
    const mode = ytTab ? ytTab.mode : 'browse';
    state.yt = mode === 'shorts' ? 'shorts' : mode === 'watch' && ytTab && ytTab.playing ? 'watching' : 'browsing';
  }
  for (const [id, st] of Object.entries(rt.yt)) {
    if (st.playing && !(state.yt && tab && +id === tab.id)) { state.ytBackground = true; break; }
  }
  return state;
}

const emptyDay = () => ({ active: 0, sites: {}, yt: { shorts: 0, watching: 0, browsing: 0, background: 0 } });

// Calls are queued so two events arriving together can't double-count.
let trackQueue = Promise.resolve();
function trackNow() {
  trackQueue = trackQueue.then(trackStep, trackStep);
  return trackQueue;
}

async function trackStep() {
  await rtReady;
  const s = await ANM.loadSettings();
  const now = Date.now();
  if (!s.trackingOn) { await chrome.storage.session.remove('trackCur'); return; }
  const { trackCur } = await chrome.storage.session.get('trackCur');
  const { track = { days: {} } } = await chrome.storage.local.get('track');
  const day = track.days[ANM.dayKey(now)] || (track.days[ANM.dayKey(now)] = emptyDay());
  if (trackCur) {
    const dt = (now - trackCur.at) / 1000;
    const st = trackCur.state;
    if (dt > 0 && dt <= 180) {
      if (st.host) {
        day.active += dt;
        day.sites[st.host] = (day.sites[st.host] || 0) + dt;
      }
      if (st.yt) day.yt[st.yt] += dt;
      if (st.ytBackground) day.yt.background += dt;
    }
  }
  // Keep five weeks.
  const keys = Object.keys(track.days).sort();
  while (keys.length > 35) delete track.days[keys.shift()];
  await chrome.storage.local.set({ track });
  const state = await trackSnapshot();
  await chrome.storage.session.set({ trackCur: { at: now, state } });
  checkLimits(state, day, s);
}

/* ---------- daily limits ---------- */

async function checkLimits(state, day, s) {
  const ytForeground = day.yt.shorts + day.yt.watching + day.yt.browsing;
  const limits = [];
  if (s.shortsLimit) limits.push({ id: 'limit:shorts', name: 'Shorts', minutes: s.shortsLimit, used: day.yt.shorts, now: state.yt === 'shorts', hosts: ['youtube.com'] });
  if (s.youtubeLimit) limits.push({ id: 'limit:youtube', name: 'YouTube', minutes: s.youtubeLimit, used: ytForeground, now: !!state.yt, hosts: ['youtube.com'] });
  for (const l of s.siteLimits || []) {
    const used = Object.entries(day.sites).filter(([h]) => ANM.hostMatches(h, l.host)).reduce((a, [, v]) => a + v, 0);
    limits.push({ id: 'limit:' + l.host, name: l.host, minutes: l.minutes, used, now: ANM.hostMatches(state.host, l.host), hosts: [l.host] });
  }
  const over = limits.find((l) => l.now && l.minutes && l.used >= l.minutes * 60);
  if (!over) return;
  if (await getActiveReminder()) return;
  const { limitLog = {} } = await chrome.storage.local.get('limitLog');
  const log = limitLog[over.id];
  // After a nudge, the next one comes after 10 more minutes there.
  if (log && log.day === ANM.dayKey() && Date.now() - log.last < 10 * 60e3) return;
  const today = new Date();
  const active = {
    // It's about today's total, so it's over at midnight.
    end: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime(),
    id: over.id, kind: 'limit', hosts: over.hosts, label: `${over.name} limit`, snoozes: 0, at: Date.now(), every: 10, noSnooze: true,
    note: `You've spent ${ANM.formatDuration(over.used)} on ${over.name} today. Your limit is ${over.minutes} min.`
  };
  await chrome.storage.session.set({ activeReminder: active });
  // Only cover the tabs for that site (a Shorts nudge shouldn't block your email).
  const tabs = await chrome.tabs.query({});
  const payload = reminderPayload(active, s);
  for (const t of tabs) {
    if (over.hosts.some((h) => ANM.hostMatches(hostOf(t.url), h))) chrome.tabs.sendMessage(t.id, { type: 'reminderShow', payload }).catch(() => {});
  }
}

/* ---------- events ---------- */

chrome.idle.setDetectionInterval(60);
chrome.idle.onStateChanged.addListener(async (state) => { await rtReady; rt.idle = state; saveRT(); trackNow(); });
chrome.windows.onFocusChanged.addListener(async (id) => { await rtReady; rt.focusedWin = id; saveRT(); trackNow(); });
chrome.tabs.onActivated.addListener(() => trackNow());
chrome.tabs.onUpdated.addListener((id, info) => { if (info.url || info.audible !== undefined || info.status === 'complete') trackNow(); });
chrome.tabs.onRemoved.addListener(async (id) => { await rtReady; delete rt.yt[id]; saveRT(); trackNow(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === TRACK_TICK) trackNow(); });

async function setupTracking() {
  if (!(await chrome.alarms.get(TRACK_TICK))) chrome.alarms.create(TRACK_TICK, { periodInMinutes: 1 });
  trackNow();
}
chrome.runtime.onStartup.addListener(setupTracking);
chrome.runtime.onInstalled.addListener(setupTracking);

// YouTube pages report what they're doing (content/youtube.js).
async function onYouTubeState(tabId, mode, playing) {
  await rtReady;
  const prev = rt.yt[tabId];
  if (prev && prev.mode === mode && prev.playing === playing) return;
  rt.yt[tabId] = { mode, playing };
  saveRT();
  trackNow();
}
