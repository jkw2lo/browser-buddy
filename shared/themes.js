// Themes: colors, mascot art and the little messages shown where ads used to be.
var ANM = globalThis.ANM || (globalThis.ANM = {});

// Browser Buddy's rabbit: a simple sitting rabbit, side-on (used by the Buddy theme and the icon).
const ANM_BUDDY_SVG = '<svg viewBox="0 0 40 40"><path d="M24.5 4.5c-2.2-.4-3.4 2.6-3.2 6.6.1 2.4.6 4.6 1.3 6.3l3.3-.9c.4-2 .7-4.6.5-7-.2-2.8-.9-4.8-1.9-5z" fill="currentColor" opacity=".75"/><path d="M29.4 6.2c-2-.9-4 1.8-4.6 5.7-.4 2.3-.3 4.6.1 6.4l3.2-.2c.8-1.9 1.6-4.3 2-6.6.5-2.8.3-4.8-.7-5.3z" fill="currentColor"/><path d="M27 16c4.3 0 7.3 3 7.3 6.6 0 2.4-1.3 4.3-3.3 5.4 1.4 1.4 2.2 3.3 2.2 5.4 0 .9-.7 1.6-1.6 1.6H15.3C10.7 35 7 31.5 7 27.1c0-4.5 3.8-7.8 8.6-7.8 1.6 0 3.1.3 4.4 1 .9-2.6 3.6-4.3 7-4.3z" fill="currentColor"/><circle cx="29.6" cy="21.6" r="1.25" fill="#fff"/><circle cx="7.6" cy="27.4" r="2.6" fill="currentColor"/></svg>';

ANM.THEMES = {
  minimal: {
    name: 'Minimal',
    tagline: 'Quiet, clean, gets out of the way',
    colors: {
      bg: '#f6f6f4', surface: '#ffffff', ink: '#2b2b2b', muted: '#8a8a86',
      accent: '#3d3d3d', accentInk: '#ffffff', soft: '#ececea', border: '#deded9'
    },
    font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    radius: '8px',
    mascot: {
      svg: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" stroke-width="3"/><path d="M10 30 30 10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'
    },
    dockName: 'Pop-up tray',
    dockEmpty: 'Nothing caught yet.',
    sponsoredName: 'Sponsored results',
    messages: ['Ad removed']
  },
  buddy: {
    name: 'Buddy',
    tagline: 'Soft pink, with a little rabbit friend',
    colors: {
      bg: '#fff4f8', surface: '#ffffff', ink: '#5b3a4a', muted: '#a5808f',
      accent: '#f27aa6', accentInk: '#ffffff', soft: '#ffe1ec', border: '#f7c9da'
    },
    font: 'ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", system-ui, sans-serif',
    radius: '18px',
    mascot: { svg: ANM_BUDDY_SVG },
    dockName: 'Pop-up pocket',
    dockEmpty: 'No pop-ups yet. All quiet.',
    sponsoredName: 'Sponsored, moved down',
    messages: [
      'Your buddy tidied this ad away.',
      'Nothing to see here. Hop along!',
      'Ad gone. Carry on.',
      'A little quiet, just for you.'
    ]
  },
  midnight: {
    name: 'Midnight',
    tagline: 'Dark, dreamy, starry',
    colors: {
      bg: '#11152b', surface: '#1b2142', ink: '#e7e5ff', muted: '#9a98c4',
      accent: '#a594ff', accentInk: '#11152b', soft: '#262d58', border: '#323a6e'
    },
    font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    radius: '14px',
    mascot: {
      svg: '<svg viewBox="0 0 40 40"><path d="M26 6a14 14 0 1 0 8 23A12 12 0 0 1 26 6z" fill="currentColor"/><path d="M9 7l1 2.4L12.4 10 10 11l-1 2.4L8 11 5.6 10 8 9.4z" fill="currentColor" opacity=".7"/><circle cx="33" cy="9" r="1.4" fill="currentColor" opacity=".6"/></svg>'
    },
    dockName: 'Night shelf',
    dockEmpty: 'All quiet under the stars.',
    sponsoredName: 'Sponsored, sent to sleep',
    messages: [
      'An ad is sleeping here ✦',
      'Lights out for this ad.',
      'Quiet skies, no ads.'
    ]
  },
  garden: {
    name: 'Garden',
    tagline: 'Leafy greens, nothing pushy',
    colors: {
      bg: '#f3f7ee', surface: '#ffffff', ink: '#2f4a2d', muted: '#7d9476',
      accent: '#5e9e5a', accentInk: '#ffffff', soft: '#e1eed9', border: '#cfe1c4'
    },
    font: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
    radius: '16px',
    mascot: {
      svg: '<svg viewBox="0 0 40 40"><path d="M20 36V20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M20 22C20 12 12 8 5 9c0 8 6 13 15 13z" fill="currentColor"/><path d="M20 18c0-8 6-12 14-11 0 7-5 11-14 11z" fill="currentColor" opacity=".75"/></svg>'
    },
    dockName: 'Greenhouse',
    dockEmpty: 'Nothing has sprouted yet.',
    sponsoredName: 'Sponsored, replanted below',
    messages: [
      'This ad was composted 🌱',
      'Something nicer grows here.',
      'Weeded out an ad.'
    ]
  },
  retro: {
    name: 'Retro',
    tagline: 'Green screen, blinking cursor',
    colors: {
      bg: '#0b0f0b', surface: '#111a11', ink: '#7dff8a', muted: '#4fa858',
      accent: '#7dff8a', accentInk: '#0b0f0b', soft: '#16261a', border: '#2c5a33'
    },
    font: '"SF Mono", ui-monospace, Menlo, Consolas, monospace',
    radius: '0px',
    mascot: {
      // a tiny pixel prompt: >_
      svg: '<svg viewBox="0 0 10 10" shape-rendering="crispEdges"><path fill="currentColor" d="M1 2h1v1H1zM2 3h1v1H2zM3 4h1v1H3zM2 5h1v1H2zM1 6h1v1H1zM5 7h4v1H5z"/></svg>'
    },
    dockName: 'POPUPS.LOG',
    dockEmpty: '> no pop-ups intercepted_',
    sponsoredName: 'SPONSORED.DAT',
    messages: [
      '[ AD REMOVED ]',
      '> ad.exe terminated',
      '404: ad not found'
    ]
  }
};

ANM.THEME_ORDER = ['buddy', 'minimal', 'midnight', 'garden', 'retro'];

ANM.getTheme = function (id) {
  return ANM.THEMES[id] || ANM.THEMES.buddy;
};

// Extra looks for YouTube Focus only (the Focus screen and the clean player), for when you'd like
// YouTube to look different from the rest of Browser Buddy, e.g. plainer, or for showing it to people.
ANM.FOCUS_THEMES = {
  clean: {
    name: 'Clean', tagline: 'White, black, nothing extra',
    colors: { bg: '#ffffff', surface: '#ffffff', ink: '#0f0f0f', muted: '#6f6f6f', accent: '#0f0f0f', accentInk: '#ffffff', soft: '#f2f2f2', border: '#e4e4e4' },
    font: '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif', radius: '12px', mascot: null
  },
  cleanDark: {
    name: 'Clean dark', tagline: 'Near-black, for evenings',
    colors: { bg: '#0f0f0f', surface: '#1b1b1b', ink: '#f1f1f1', muted: '#9c9c9c', accent: '#f1f1f1', accentInk: '#0f0f0f', soft: '#222222', border: '#323232' },
    font: '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif', radius: '12px', mascot: null
  },
  paper: {
    name: 'Paper', tagline: 'Warm paper and serif type',
    colors: { bg: '#f6f2ea', surface: '#fffdf8', ink: '#2b2620', muted: '#8a8074', accent: '#b0532f', accentInk: '#ffffff', soft: '#ece5d8', border: '#e0d6c4' },
    font: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif', radius: '10px', mascot: null
  }
};
ANM.FOCUS_THEME_ORDER = ['same', 'clean', 'cleanDark', 'paper', ...ANM.THEME_ORDER];

// A look picked for one part (YouTube Focus, the apps dock): its own, or Browser Buddy's theme ("same").
ANM.lookTheme = function (id, settings) {
  if (!id || id === 'same') return ANM.getTheme(settings.theme);
  return ANM.FOCUS_THEMES[id] || ANM.THEMES[id] || ANM.getTheme(settings.theme);
};

// The look YouTube Focus uses, on your own background colour if you've picked one.
ANM.focusTheme = function (settings) {
  const theme = ANM.lookTheme(settings.ytFocusTheme, settings);
  return ANM.isHex(settings.ytPageBg) ? ANM.themeOn(theme, settings.ytPageBg) : theme;
};

// Colours as '#rrggbb'.
ANM.isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
ANM.hexRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
ANM.mixHex = (a, b, share) => {
  const y = ANM.hexRGB(b);
  return '#' + ANM.hexRGB(a).map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('');
};
// How well one shows up on the other: 1 (not at all) to 21 (black on white). 4.5 is comfortable for text.
ANM.contrast = (a, b) => {
  const lum = (hex) => {
    const [r, g, bl] = ANM.hexRGB(hex).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// A theme moved onto another background: its own text and accent where they still show up, otherwise
// near-white or near-black.
ANM.themeOn = function (theme, bg) {
  const c = theme.colors;
  if (bg.toLowerCase() === c.bg.toLowerCase()) return theme;
  const plain = ANM.contrast('#f1f1f1', bg) >= ANM.contrast('#0f0f0f', bg) ? '#f1f1f1' : '#0f0f0f';
  const ink = ANM.contrast(c.ink, bg) >= 4.5 ? c.ink : plain;
  const keep = ANM.contrast(c.accent, bg) >= 2;
  return {
    ...theme,
    colors: {
      ...c, bg, ink,
      muted: ANM.contrast(c.muted, bg) >= 4.5 ? c.muted : ANM.mixHex(ink, bg, 0.3),
      surface: ANM.mixHex(bg, ink, 0.05), soft: ANM.mixHex(bg, ink, 0.1), border: ANM.mixHex(bg, ink, 0.2),
      accent: keep ? c.accent : ink, accentInk: keep ? c.accentInk : bg
    }
  };
};

ANM.isDarkTheme = function (theme) {
  const hex = theme.colors.bg.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.45;
};

// CSS custom properties for a theme, for use inside a style block.
ANM.themeVars = function (theme) {
  const c = theme.colors;
  return `--anm-bg:${c.bg};--anm-surface:${c.surface};--anm-ink:${c.ink};--anm-muted:${c.muted};` +
    `--anm-accent:${c.accent};--anm-accent-ink:${c.accentInk};--anm-soft:${c.soft};--anm-border:${c.border};` +
    `--anm-font:${theme.font};--anm-radius:${theme.radius};`;
};

// Mascot markup. `variant` is 'full' or 'head' (small spaces); themes here use one picture for both.
ANM.mascotHTML = function (theme, variant) {
  const m = theme.mascot;
  if (!m) return '';
  if (m.img) {
    const src = ANM.assetURL(variant === 'head' ? m.head : m.img);
    return `<img class="anm-mascot" src="${src}" alt="" draggable="false">`;
  }
  return `<span class="anm-mascot anm-mascot-svg">${m.svg}</span>`;
};
