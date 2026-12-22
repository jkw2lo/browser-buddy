// Categories for filtering YouTube recommendations. YouTube doesn't expose a video's category on
// the page, so a video counts as a category when its title or channel name contains one of these
// words. It's a best guess: add your own keywords in settings to catch what it misses.
var ANM = globalThis.ANM || (globalThis.ANM = {});

ANM.YT_CATEGORIES = {
  music: { name: 'Music', emoji: '🎵', words: ['music', 'song', 'songs', 'cover', 'concert', 'album', 'lyrics', 'piano', 'guitar', 'violin', 'cello', 'orchestra', 'symphony', 'jazz', 'k-pop', 'kpop', 'j-pop', 'cantopop', 'playlist', 'remix', 'acoustic', 'singer', 'vocal', 'choir', 'opera', 'lofi', 'lo-fi', 'mv', 'official video', 'live performance', 'tiny desk', 'band'] },
  cooking: { name: 'Cooking', emoji: '🍳', words: ['recipe', 'recipes', 'cook', 'cooking', 'kitchen', 'chef', 'bake', 'baking', 'food', 'meal', 'dinner', 'lunch', 'breakfast', 'dessert', 'cake', 'bread', 'noodle', 'noodles', 'dumpling', 'dumplings', 'ramen', 'pasta', 'sushi', 'cuisine', 'restaurant', 'street food', 'dim sum', 'wok', 'stir fry', 'cafe', 'coffee', 'tea', 'pastry', 'snack'] },
  ballet: { name: 'Ballet & dance', emoji: '🩰', words: ['ballet', 'ballerina', 'pointe', 'dance', 'dancer', 'dancing', 'choreography', 'pas de', 'barre', 'pirouette', 'swan lake', 'nutcracker', 'giselle', 'royal ballet', 'bolshoi', 'variation', 'contemporary'] },
  painting: { name: 'Painting & art', emoji: '🎨', words: ['paint', 'painting', 'watercolor', 'watercolour', 'gouache', 'acrylic', 'oil painting', 'sketch', 'sketchbook', 'drawing', 'draw', 'art', 'artist', 'illustration', 'canvas', 'procreate', 'ink', 'calligraphy', 'museum', 'gallery'] },
  informative: { name: 'Informative', emoji: '💡', words: ['explained', 'explainer', 'history', 'science', 'documentary', 'learn', 'lesson', 'guide', 'tutorial', 'analysis', 'facts', 'education', 'lecture', 'ted', 'tedx', 'deep dive', 'video essay', 'research', 'economics', 'psychology', 'physics', 'biology', 'how it works', 'why do', 'what is'] },
  popculture: { name: 'Pop culture', emoji: '🍿', words: ['celebrity', 'movie', 'film', 'trailer', 'series', 'episode', 'netflix', 'marvel', 'disney', 'anime', 'k-drama', 'kdrama', 'drama', 'oscars', 'red carpet', 'interview', 'reaction', 'award', 'awards', 'meme', 'trend', 'viral', 'behind the scenes', 'snl', 'late show', 'tonight show'] },
  crafts: { name: 'Crafts & DIY', emoji: '🧶', words: ['diy', 'craft', 'crafts', 'knitting', 'crochet', 'sewing', 'embroidery', 'pottery', 'ceramics', 'leather', 'leathercraft', 'woodworking', 'handmade', 'origami', 'quilting'] },
  language: { name: 'Languages', emoji: '🗣️', words: ['learn japanese', 'japanese', 'cantonese', 'mandarin', 'chinese', 'korean', 'language', 'vocabulary', 'grammar', 'jlpt', 'hsk', 'kanji', 'hanzi', 'pronunciation'] },
  fitness: { name: 'Fitness', emoji: '🧘', words: ['workout', 'yoga', 'pilates', 'stretch', 'stretching', 'exercise', 'fitness', 'gym', 'running', 'cardio', 'strength', 'mobility'] },
  travel: { name: 'Travel', emoji: '✈️', words: ['travel', 'trip', 'vlog', 'tour', 'walking tour', 'city', 'tokyo', 'kyoto', 'hong kong', 'seoul', 'paris', 'explore', 'hotel', 'itinerary'] },
  nature: { name: 'Nature & animals', emoji: '🐰', words: ['cat', 'cats', 'dog', 'dogs', 'bunny', 'rabbit', 'animal', 'animals', 'nature', 'wildlife', 'bird', 'birds', 'pet', 'pets', 'garden', 'gardening', 'plants'] },
  tech: { name: 'Tech', emoji: '💻', words: ['tech', 'iphone', 'apple', 'android', 'coding', 'programming', 'developer', 'ai', 'computer', 'gadget', 'laptop', 'software'] },
  comedy: { name: 'Comedy', emoji: '😂', words: ['comedy', 'funny', 'stand-up', 'standup', 'sketch comedy', 'prank', 'parody', 'improv'] },
  fashion: { name: 'Fashion & beauty', emoji: '👗', words: ['fashion', 'outfit', 'outfits', 'makeup', 'skincare', 'beauty', 'haul', 'style', 'nails', 'hair'] },
  gaming: { name: 'Gaming', emoji: '🎮', words: ['game', 'gaming', 'playthrough', 'minecraft', 'nintendo', 'zelda', 'pokemon', 'speedrun', 'stardew'] },
  news: { name: 'News', emoji: '📰', words: ['news', 'breaking', 'politics', 'election', 'report', 'update'] },
  sports: { name: 'Sports', emoji: '🏀', words: ['sports', 'sport', 'nba', 'wnba', 'nfl', 'mlb', 'nhl', 'mls', 'ncaa', 'espn', 'sportscenter', 'soccer', 'football',
    'basketball', 'baseball', 'hockey', 'tennis', 'golf', 'pga', 'formula 1', 'f1', 'nascar', 'ufc', 'mma', 'boxing', 'wrestling', 'wwe',
    'premier league', 'champions league', 'la liga', 'serie a', 'bundesliga', 'fifa', 'world cup', 'olympics', 'olympic', 'cricket', 'rugby',
    'super bowl', 'playoffs', 'touchdown', 'slam dunk', 'game highlights', 'match highlights', 'extended highlights', 'full highlights', 'bleacher report', 'house of highlights', 'fantasy football'] }
};

ANM.YT_CATEGORY_ORDER = Object.keys(ANM.YT_CATEGORIES);

// One regex per chosen category (plus the user's own keywords as a "Mine" category).
ANM.ytMatchers = function (chosen, customWords) {
  const esc = (w) => w.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const make = (words) => new RegExp('(^|[^a-z0-9])(' + words.filter((w) => w.trim()).map(esc).join('|') + ')(?![a-z0-9])', 'i');
  const list = chosen.filter((id) => ANM.YT_CATEGORIES[id]).map((id) => ({ id, ...ANM.YT_CATEGORIES[id], re: make(ANM.YT_CATEGORIES[id].words) }));
  const mine = String(customWords || '').split(',').map((w) => w.trim()).filter(Boolean);
  if (mine.length) list.push({ id: 'mine', name: 'Your keywords', emoji: '⭐', words: mine, re: make(mine) });
  return list;
};

// Excluded channels. A channel is known by its name, its @handle and/or its UC… id, depending on
// where on YouTube it was seen (sidebar tiles only show the name), so an entry matches on any of them.
// Compared without case, spaces, dots, dashes or a leading @ ("MKBHD" = "@mkbhd").
ANM.ytChannelKey = (s) => String(s || '').toLowerCase().replace(/^@/, '').replace(/[\s._-]+/g, '');

ANM.ytChannelKeys = (ch) => (ch ? [ch.id, ch.handle, ch.name] : []).map(ANM.ytChannelKey).filter(Boolean);

ANM.ytIsExcluded = function (list, ch) {
  if (!list || !list.length || !ch) return false;
  const keys = ANM.ytChannelKeys(ch);
  return !!keys.length && list.some((e) => ANM.ytChannelKeys(e).some((k) => keys.includes(k)));
};

// Typed in settings: "@mkbhd", "Marques Brownlee", or a channel link.
ANM.ytChannelFromInput = function (input) {
  let s = String(input || '').trim();
  if (!s) return null;
  const m = s.match(/youtube\.com\/(@[\w.-]+|channel\/(UC[\w-]{20,}))/i);
  if (m) return m[2] ? { name: m[2], id: m[2] } : { name: m[1], handle: m[1] };
  if (/^UC[\w-]{20,}$/.test(s)) return { name: s, id: s };
  if (s.startsWith('@')) return { name: s, handle: s };
  return { name: s };
};

// Category chips under the YouTube Focus search bar: one click runs that search.
// `params` is YouTube's own search filter (EgQIAxAB = videos from this week), for topics that go stale.
ANM.FOCUS_CHIPS = {
  focusmusic: { label: 'Focus music', emoji: '🎧', q: 'focus music for deep work' },
  lofi: { label: 'Lofi', emoji: '☕', q: 'lofi hip hop mix' },
  ambience: { label: 'Ambience', emoji: '🌧️', q: 'rain sounds ambience' },
  classical: { label: 'Classical', emoji: '🎻', q: 'classical music for studying' },
  educational: { label: 'Educational', emoji: '🎓', q: 'educational documentary explained' },
  news: { label: 'News', emoji: '📰', q: 'news', params: 'EgQIAxAB' },
  popculture: { label: 'Pop culture', emoji: '🍿', q: 'pop culture news', params: 'EgQIAxAB' },
  podcasts: { label: 'Podcasts', emoji: '🎙️', q: 'podcast full episode' },
  cooking: { label: 'Cooking', emoji: '🍳', q: 'cooking recipes' },
  nature: { label: 'Nature', emoji: '🌿', q: 'nature documentary' },
  comedy: { label: 'Comedy', emoji: '😂', q: 'stand up comedy' },
  workout: { label: 'Workout', emoji: '🏃', q: 'workout follow along' }
};
ANM.FOCUS_CHIP_ORDER = Object.keys(ANM.FOCUS_CHIPS);

// Your search categories, in order: { id, emoji, label, q, recent }. Until you first edit them in
// settings they come from the older settings (built-in chips picked + your own words).
ANM.focusCategories = function (settings) {
  if (Array.isArray(settings.ytFocusCategories)) return settings.ytFocusCategories;
  const list = (settings.ytFocusChips || []).filter((id) => ANM.FOCUS_CHIPS[id]).map((id) => {
    const c = ANM.FOCUS_CHIPS[id];
    return { id, emoji: c.emoji, label: c.label, q: c.q, recent: !!c.params };
  });
  for (const w of String(settings.ytFocusCustomChips || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    list.push({ id: 'mine:' + w.toLowerCase(), emoji: '⭐', label: w, q: w, recent: false });
  }
  return list;
};

// The chips to show under the search bar. "This week only" (recent) caps how far back the search goes.
ANM.focusChips = function (settings) {
  return ANM.focusCategories(settings).filter((c) => c && (c.q || c.label)).map((c) => ({
    id: c.id, emoji: c.emoji || '', label: c.label || c.q, q: c.q || c.label, recent: !!c.recent
  }));
};

// When a Focus search's videos were uploaded: YouTube's own "Upload date" filter (plus "Videos"),
// as the search `params` it would put in the address bar (&sp=…). "Any time" sends no filter.
ANM.FOCUS_UPLOADED = [
  { id: 'any', label: 'Any time', params: '' },
  { id: 'today', label: 'Today', params: 'EgQIAhAB' },
  { id: 'week', label: 'This week', params: 'EgQIAxAB' },
  { id: 'month', label: 'This month', params: 'EgQIBBAB' },
  { id: 'year', label: 'This year', params: 'EgQIBRAB' }
];
ANM.focusUploaded = (id) => ANM.FOCUS_UPLOADED.find((u) => u.id === id) || ANM.FOCUS_UPLOADED[0];

// The timeframe a new search starts with: your "Uploaded" setting, except that a category set to
// "This week only" never reaches further back than this week.
ANM.focusSearchWhen = function (settings, chip) {
  const when = ANM.focusUploaded(settings.ytFocusUploaded).id;
  if (!chip || !chip.recent) return when;
  return when === 'today' ? 'today' : 'week';
};

// YouTube Mixes are endless auto-made playlists (list=RD…). Ordinary videos are often linked as
// "this video, then a radio mix of it" (list = "RD" + the video's own id); those aren't mixes,
// just a mix tacked on, which ANM.ytWithoutRadio strips off.
ANM.ytIsMix = function (v) {
  const list = (v && v.list) || '';
  return !!(v && v.mix) || (list.startsWith('RD') && list !== 'RD' + v.id);
};

ANM.ytWithoutRadio = function (href, id) {
  try {
    const u = new URL(href, 'https://www.youtube.com');
    const list = u.searchParams.get('list') || '';
    if (list.startsWith('RD') && list === 'RD' + id) ['list', 'start_radio', 'index', 'pp'].forEach((k) => u.searchParams.delete(k));
    return u.pathname + u.search;
  } catch (e) {
    return href;
  }
};
