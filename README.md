# Browser Buddy 🐇

A Chrome extension for a calmer, tidier web. It hides ads and pop-ups, keeps YouTube from turning into an endless scroll, keeps your everyday sites to one tab each, puts your favourite "apps" one click away on every page, and gently keeps track of your time. Everything stays on your computer.

## What it does

- **Ads, hidden.** Known ad networks are blocked before they load; leftover ad slots become a quiet note, a soft blank, or vanish. Optional **Seasons** style: each hidden ad sends a few petals, leaves or snowflakes drifting down.
- **Pop-ups, tucked away.** Newsletter boxes, cookie banners and ad-blocker nags slide into a small side dock instead of covering the page (or are blocked outright).
- **Google, real results first.** Sponsored results move below the real ones, folded away.
- **YouTube Focus.** youtube.com's home page becomes one calm screen: a plain search bar (a few results at a time, with your own category shortcuts), a "video roulette" with a limited number of spins an hour, or your saved videos. Videos play in a clean, distraction-free player; channels you never want to see can be excluded; Shorts and Mixes can be hidden; YouTube ads are fast-forwarded.
- **Pinned apps.** A small stack of site icons on the edge of every page (Messenger, WhatsApp, YouTube, anything you like). Click to jump to that tab in whatever window it's in; unread counts show as a badge; ⌥1–⌥4 jump from the keyboard; one click brings them all into your current window.
- **One tab per site.** Open a site you already have open and you're taken to that tab instead, with an easy "open a new tab anyway" when you mean it.
- **Your time.** See where your browsing time goes (with YouTube split into Shorts, watching and browsing), set gentle daily limits, and add time reminders (e.g. bedtime) that show a full-screen clock.
- **Your look.** Themes: Minimal, Buddy, Midnight, Garden and Retro, with separate looks for YouTube Focus and the app dock if you want them different.

## Install (developer mode)

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose this folder
4. The settings page opens. Pin the rabbit from the puzzle-piece menu for quick access.

After editing code, click ↻ on the extension card, then reload the tab you're testing.

## Privacy

Nothing leaves your computer except the requests a feature needs to do its job:
- Settings sync through your Chrome account (`chrome.storage.sync`), like any extension's settings.
- Time tracking, saved videos, app icons and the like stay in `chrome.storage.local` on this computer.
- YouTube Focus search asks YouTube's own search (the same one youtube.com uses), signed out.
- App icons are read once from each site's standard icon and kept locally, so pages never fetch them.

No analytics, no accounts, no servers of its own.

## Features in detail

### YouTube Focus

Settings → **Your time & YouTube** → **YouTube Focus** (or the switch in the toolbar popup). For when you open YouTube to find something to put on and end up scrolling. With it on, youtube.com's home page and search results page are covered by one calm screen.

- **Just a search bar**: no recommendations, no search suggestions. Category chips under the bar run a search in one click; in settings they're a list you can reorder, each with a name, the words it searches for and an optional "this week only". Results come 4 at a time (2–8), with **← Previous / Next →** between sets, up to 5 sets per search (adjustable). The search box clears with × or Esc.
- **Video roulette**: 1–6 random picks from your YouTube home feed and a big **Hit me** button, with a set number of spins per hour. Picks stay put when you reload, so only Hit me changes them. Signed out (or with watch history off), picks come from your topics instead.
- **⭐ Saved**: star any video; **Play all** and **Shuffle** play them as a temporary YouTube playlist.
- **Clean player**: video pages show only the video, framed in your look, under a slim bar (← Focus, title, channel, ☆, ⊘, "Full page"). It's YouTube's own player with everything else hidden, so every video works, including ones that block embedding. The bar tucks away after a while (adjustable) and comes back when you point at the top; the video re-centres.
- **When a video ends**: a 10-second ring, then back to Focus search (playlists finish first). "Stay here" or Esc calls it off.
- **⊘ on any card**: never suggest that channel again (with Undo). Excluded channels are also hidden from regular YouTube.
- **Hide Mixes** (on by default): no auto-made Mix playlists, and videos open on their own instead of rolling into a mix.
- **One YouTube tab**: opening YouTube again switches to your YouTube tab; a link to a video opens there.
- **Look**: its own look if you like (Clean, Clean dark, Paper, or any theme).

### Pinned apps

Settings → **Pinned apps** (starts with YouTube, Messenger, WhatsApp). Circles on the right (or left) edge of every page: click to jump to that tab, or open it if it isn't open. Faded means not open; a red badge shows unread counts the site puts in its tab title; a ring marks the one you're on.

- **Drag** the circles to move them along the edge or to the other side.
- **⌘/Ctrl-click** or **middle-click** a circle opens an extra tab of that app.
- **Bring here**: when app tabs are spread across windows, a small button under the circles moves them all into the window you're in (no reload, still pinned).
- **⌥1–⌥4** (Alt+1–4) jump to your first four apps (change at `chrome://extensions/shortcuts`).
- The toolbar popup shows the same circles (useful on Chrome's own pages, where extensions can't draw) and can add the site you're on.
- Optional: pin app tabs in Chrome's tab strip, open your apps when Chrome starts, slide the dock to the edge until you point at it, give it its own look.

### One tab per site

Settings → **One tab per site** (starts with Messenger, WhatsApp Web and the big social sites). Typing in or following a link to a site you already have open takes you to that tab and closes the extra one (or sends it back to the page you came from). An entry can be a whole site (`reddit.com`) or a site and path (`yourname.github.io/my-app`), so each of your projects can be its own tab. Sign-in pages, pop-up windows and tabs Chrome restores at startup are left alone.

### Time reminders

Settings → **Time reminders**. Each reminder is a time window (e.g. Bedtime, 11 PM – 6 AM, check in every 30 min). While you're inside it, every tab shows a full-screen clock when it starts and again after each dismiss. Snoozes get shorter each time; dismissing takes the small challenge you pick (hold, type a phrase, wait, or a quick sum).

### Your time

Settings → **Your time & YouTube**. Counts active time on the tab in front of you (a playing video counts even with hands off), with YouTube split into Shorts, watching, browsing and background. Five weeks kept, locally. Daily limits (Shorts, all of YouTube, any site) show the full-screen clock on that site.

## What's where

| File | Does |
| --- | --- |
| `manifest.json` | Extension manifest (name, permissions, scripts, keyboard shortcuts) |
| `background.js` | Service worker: network rules, messages, lifetime stats |
| `rules/ad-domains.json` | Blocks requests to known ad networks |
| `content/ads.js` | Hides ad slots; leaves a themed spot (or nothing) behind |
| `content/popups.js` | Detects overlays, tucks them into the dock, unlocks scrolling |
| `content/page-guard.js` | Cancels `window.open` calls that weren't triggered by a click |
| `content/google.js` | Moves sponsored Google results below the real ones |
| `content/yt-prune.js` | Strips the ad list from YouTube's player data before it plays |
| `content/video.js` | Fast-forwards YouTube ads that still play; hides feed ads |
| `content/youtube.js` | YouTube calm mode: Shorts, Mixes, category filter, excluded channels; reports watch state |
| `content/yt-focus.js` | YouTube Focus: search, roulette, saved, clean player, end-of-video ring |
| `content/apps-dock.js` | The pinned-apps circles on each page |
| `content/tab-note.js` | The "already open, so you're back here" note |
| `content/reminders.js` | Shows reminders on each page |
| `apps.js` | Pinned apps (background): open/unread state, jumping, pinning, icons, shortcuts |
| `one-tab.js` | One tab per site (your list, your apps, YouTube under Focus) |
| `tracking.js` | Time tracking and daily limits |
| `shared/settings.js` | Settings and their defaults |
| `shared/themes.js` | Themes (colours, mascots, messages) and the extra looks |
| `shared/ambient.js` | The Seasons ad style |
| `shared/reminder-screen.js` | The full-screen reminder clock and its looks |
| `shared/youtube-cats.js` | YouTube categories, Focus search categories, excluded-channel matching |
| `shared/ui.js` | The ad spot and the pop-up dock |
| `popup/` | Toolbar popup |
| `options/` | Settings page with a live preview |
| `focus/` | "Your time" dashboard |
| `reminder/` | Fallback reminder tab for pages extensions can't draw on |
| `dev/` | Test pages that run the scripts without installing (`yt-focus-test.html` for YouTube Focus) |

## Known limits

- Pop-up detection is a best guess. If a site's own dialog gets tucked away, click **Show** in the dock, or pause the site.
- Google and YouTube change their pages often. Sponsored results are found by their "Sponsored" label (English works best). If YouTube ads slip through, check `content/yt-prune.js`, then `content/video.js`.
- Ads stitched into a video stream (some YouTube tests, Hulu, Twitch) can't be removed, only fast-forwarded where possible.
- Chrome doesn't let extensions draw on its own pages (new tab, settings, Web Store, PDFs); the toolbar popup covers those.
