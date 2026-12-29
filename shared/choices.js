// The choices offered in both the toolbar menu (popup) and the settings page, so the two always match.
// `short` is the label used where there's less room (the toolbar menu).
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.AD_STYLES = [
  { id: 'placeholder', name: 'Cute note', desc: 'A themed card with your mascot and a little message.' },
  { id: 'calm', name: 'Soft blank', desc: 'A faint, quiet tile. The layout stays put, no words.' },
  { id: 'collapse', name: 'Vanish', desc: 'The ad disappears and the page closes the gap.' },
  { id: 'seasons', name: 'Seasons', desc: 'Ads vanish, and each one adds petals, leaves or snow that drift down once and settle along the bottom. Click to jump in.' }
];

ANM.POPUP_MODES = [
  { id: 'dock', name: 'Tuck into a side dock', short: 'Side dock', desc: 'Pop-ups slide into a tab at the edge. Open it to bring one back.' },
  { id: 'block', name: 'Block quietly', short: 'Block', desc: 'Pop-ups are hidden with no trace. Nothing to manage.' },
  { id: 'allow', name: 'Let them through', short: 'Allow', desc: 'Pop-ups behave normally. Ads are still hidden.' }
];

ANM.GOOGLE_MODES = [
  { id: 'collapse', name: 'Fold away at the bottom', short: 'Fold', desc: 'Moved below the real results and folded shut until you click.' },
  { id: 'bottom', name: 'Move to the bottom', short: 'Bottom', desc: 'Moved below the real results, still open.' },
  { id: 'hide', name: 'Hide completely', short: 'Hide', desc: "You won't see sponsored results at all." },
  { id: 'off', name: 'Leave as Google has it', short: 'Leave', desc: 'Sponsored results stay at the top.' }
];

ANM.FOCUS_MODES = [
  { id: 'search', icon: '🔎', name: 'Just a search bar', short: 'Search', desc: 'No recommendations, a few results at a time.' },
  { id: 'roulette', icon: '🎲', name: 'Video roulette', short: 'Roulette', desc: 'Random picks and a "Hit me" button, limited spins.' },
  { id: 'saved', icon: '⭐', name: 'Saved videos', short: 'Saved', desc: 'Your starred videos, with Play all and Shuffle.' },
  { id: 'later', icon: '🕒', name: 'Watch later', short: 'Later', desc: "A list of its own, and the one on your YouTube account beside it." }
];

// Stricter formats of YouTube Focus (content/yt-strict.js).
ANM.STRICT_MODES = [
  { id: 'off', icon: '🌿', name: 'Off', short: 'Off', desc: 'Focus as usual.' },
  { id: 'one', icon: '☝️', name: 'One thing', short: 'One thing', desc: 'Search, three results, one video. Then YouTube rests for a while.' },
  { id: 'list', icon: '📋', name: 'My list only', short: 'My list', desc: 'Only Watch later and Saved, picked to fit the time you have.' },
  { id: 'timed', icon: '⏳', name: 'Timed session', short: 'Timed', desc: 'Pick a length first. Videos stop when the time is up.' }
];

// Minutes a day.
ANM.LIMIT_CHOICES = [[0, 'No limit'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min'],
  [45, '45 min'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']];

// The looks a part of Browser Buddy can have: the same as the rest, or its own. [[id, name]]
ANM.lookChoices = (settings) => ANM.FOCUS_THEME_ORDER.map((id) => [id, id === 'same'
  ? `Same as Browser Buddy (${ANM.getTheme(settings.theme).name})` : (ANM.FOCUS_THEMES[id] || ANM.THEMES[id]).name]);

// A new time reminder: bedtime first, screen breaks after that.
ANM.newReminder = (count) => ({
  id: Math.random().toString(36).slice(2, 9), days: [], on: true,
  ...(count ? { start: '14:00', end: '18:00', every: 60, label: 'Screen break', note: 'Stand up, stretch, get some water.' }
    : { start: '23:00', end: '06:00', every: 30, label: 'Bedtime', note: 'Time to wrap up and get some sleep.' })
});

// When the title and buttons show above a video, in seconds (0 = only when pointed at, -1 = always).
ANM.BAR_STAY = [[0, 'Only when I point above the video'], [10, 'For 10 seconds'], [60, 'For 1 minute'], [600, 'For 10 minutes'], [-1, 'Always']];

// How comments show beside a video.
ANM.COMMENT_STYLES = [['list', 'A list I scroll'], ['roll', 'Rolling up the side'], ['ticker', 'A moving line under the video']];
