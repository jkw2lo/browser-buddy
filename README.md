# Browser Buddy 🐇

A Chrome extension for a calmer, tidier web. It hides ads and pop-ups, keeps YouTube from turning into an endless scroll, keeps your everyday sites to one tab each, puts your favourite "apps" one click away on every page, and gently keeps track of your time. Everything stays on your computer.

## What it does

- **Ads, hidden.** Known ad networks are blocked before they load; leftover ad slots become a quiet note, a soft blank, or vanish. Optional **Seasons** style: each hidden ad sends a few petals, leaves or snowflakes drifting down.
- **Pop-ups, tucked away.** Newsletter boxes, cookie banners, log-in walls, ad-blocker nags and Reddit's app and sign-up prompts slide into a small side dock instead of covering the page (or are blocked outright).
- **Google, real results first.** Sponsored results move below the real ones, folded away.
- **Amazon focus.** Just a search box, then results without sponsored items, banners or "you might also like". Checkout is left alone. Off until you turn it on.
- **YouTube Focus.** youtube.com's home page becomes one calm screen: a plain search bar (a few results at a time, with your own category shortcuts), a "video roulette" with a limited number of spins an hour, your saved videos, or a Watch later list (Browser Buddy's own, with the one on your YouTube account beside it). Videos play in a clean, distraction-free player; channels you never want to see can be excluded; Shorts and Mixes can be hidden; YouTube ads are fast-forwarded.
- **Quick setups.** Four ready-made ways to have YouTube Focus (*Minimal*, *Movie night*, *One and done*, *Classic*), picked in one click from the settings or the toolbar menu. If you'd made your own mix, it's kept as *Yours*.
- **Extra focus.** Three stricter kinds of YouTube Focus, off unless you pick one: *One thing* (one video, then YouTube rests), *My list only* (just Watch later and Saved, picked to fit the time you have) and *Timed session* (choose a length first).
- **Pinned apps.** A small stack of site icons on the edge of every page (Messenger, WhatsApp, YouTube, anything you like). Click to jump to that tab in whatever window it's in; unread counts show as a badge; ⌥1–⌥4 jump from the keyboard; one click brings them all into your current window.
- **One tab per site.** Open a site you already have open and you're taken to that tab instead, with an easy "open a new tab anyway" when you mean it. Links to Reddit posts open in the Reddit tab you have.
- **Your time.** See where your browsing time goes (with YouTube split into Shorts, watching and browsing), set gentle daily limits, and add time reminders (e.g. bedtime) that show a full-screen clock.
- **Your look.** Themes: Buddy (the default), Minimal, Midnight, Garden and Retro, with separate looks for YouTube Focus and the app dock if you want them different, and eight ready-made YouTube looks (or make your own by clicking parts of a sample page).

## How to install

Browser Buddy isn't in the Chrome Web Store, so you add it to Chrome yourself. It takes about two minutes and works in Chrome, Edge, Brave, Arc and other Chrome-based browsers.

### 1. Download it

- On this page, click the green **Code** button, then **Download ZIP**.
- Open your Downloads folder and double-click `browser-buddy-main.zip` to unzip it. You'll get a folder called **browser-buddy-main**.
- Move that folder somewhere it can stay, such as your Documents folder. Chrome loads the extension from this folder every time it starts, so don't delete it or leave it in Downloads where it might get cleaned up.

### 2. Add it to Chrome

1. In Chrome's address bar, type `chrome://extensions` and press Enter.
2. Turn on **Developer mode** with the switch in the top-right corner.
3. Click **Load unpacked** (top left).
4. Choose the **browser-buddy-main** folder (the one that has `manifest.json` inside it) and click **Select**.

Browser Buddy now appears in your list of extensions, and a short walkthrough opens in a new tab: pick a look, how you want YouTube, and the sites you use all day. (It's also linked from the settings, any time.)

### 3. Pin it to the toolbar

Click the puzzle-piece icon to the right of the address bar, then click the pin next to **Browser Buddy**. The teal rabbit button stays in your toolbar from then on: click it to turn things on or off, pause a site, or open the settings.

### 4. Check it's working

- Visit any news or recipe site. Where an ad used to be, you'll see a small card with the rabbit and a note like *"Your buddy tidied this ad away."* The number on the rabbit button counts blocked ad requests on that page.
- Go to youtube.com. Instead of the usual home page you'll see a calm screen that asks *"What do you want to put on?"*. That's YouTube Focus. Click **Regular YouTube** at the top if you need the normal page for a moment. **🎯 Back to Focus**, beside the YouTube logo, brings it back.
- Look at the right edge of any page for the small round icons (YouTube, Messenger, WhatsApp). Those are your pinned apps.
- To change any of it, click the rabbit button, then **Customize everything**.

### Updating to a newer version

Download the ZIP again, unzip it, and replace your old **browser-buddy-main** folder with the new one, keeping the same name and place. Then go to `chrome://extensions` and click the ↻ (reload) arrow on the Browser Buddy card. Your settings are kept.

Or, instead of the reload, open the toolbar menu: after an update it shows **There's an update** until the new code is running: press **Reload to finish**.

If you used git instead (`git clone https://github.com/jkw2lo/browser-buddy.git`), run `git pull` in that folder, then click ↻.

### Removing it

Go to `chrome://extensions` and click **Remove** on the Browser Buddy card. You can then delete the folder.

### If something's not right

- **"Manifest file is missing or unreadable"**: you picked the wrong folder. Choose the one that has `manifest.json` directly inside it. Unzipping sometimes creates a folder inside a folder.
- **Nothing changes on a page that was already open**: reload the page. Tabs opened before you installed Browser Buddy don't have it yet.
- **Chrome warns about developer-mode extensions when it starts**: that's normal for anything installed this way. Click away or **Keep** and it carries on working.
- **A site looks broken**: click the rabbit button and switch off **This site** to pause Browser Buddy there.

### For developers

After editing the code, click ↻ on the extension card in `chrome://extensions`, then reload the tab you're testing. The `dev/` folder has test pages that run the scripts without installing.

## Privacy

Nothing leaves your computer except the requests a feature needs to do its job:
- Settings sync through your Chrome account (`chrome.storage.sync`), like any extension's settings.
- Time tracking, saved videos, app icons and the like stay in `chrome.storage.local` on this computer.
- YouTube Focus search asks YouTube's own search (the same one youtube.com uses), signed out.
- App icons are read once from each site's standard icon and kept locally, so pages never fetch them.

No analytics, no accounts, no servers of its own.

## Features in detail

### YouTube Focus

Settings → **YouTube** → **YouTube Focus** (on by default; also in the toolbar menu, under YouTube). For when you open YouTube to find something to put on and end up scrolling. With it on, youtube.com's home page and search results page are covered by one calm screen.

- **Just a search bar**: no recommendations, no search suggestions. Category chips under the bar run a search in one click; in settings they're a list you can reorder, each with a name, the words it searches for and an optional "this week only". An **Uploaded** row under the chips (Any time, Today, This week, This month, This year) reruns the search on screen straight away and is the same setting as Settings → YouTube → Search → Uploaded. Results come 4 at a time (2–8), with **← Previous / Next →** between sets, up to 5 sets per search (adjustable). The search box clears with × or Esc.
- **Video roulette**: 1–6 random picks from your YouTube home feed and a big **Hit me** button, with a set number of spins per hour. Picks stay put when you reload, so only Hit me changes them. It never shows you the same video twice: when your feed has nothing new it tops up from your topics, and if there's still nothing new you get fewer picks (that spin isn't counted). **No repeats**: videos you've watched (30 seconds or more, or marked with YouTube's red line in your feed) or skipped with Next stay out of roulette and the category chips; a roulette pick you've watched is replaced for free. Searches you type still show everything. **Start fresh** in settings forgets all of it. Signed out (or with watch history off), picks come from your topics instead.
- **Never show**: pick categories (Sports, Gaming, News…) or words to keep out of roulette and off YouTube's home page and "Up next". Searches you type yourself are left alone.
- **⭐ Saved**: star any video; **Play all** and **Shuffle** play them as a temporary YouTube playlist.
- **👀 Watched**: the last 4 videos you watched (30 seconds or to the end) while Focus is on. Older ones are dropped, and **Clear** empties it.
- **What rolls**: the top 15 comments, or fewer once they add up to about 350 words. If they all fit they just sit there, and fewer than 5 never loop.
- **Rolling speed**: Very slow to Very fast, for comments that roll. Shown under "Show comments as" once a rolling style is picked.
- **Dark mode**: with YouTube in dark mode, a light look turns dark on every Focus page. Your own background colour is left as it is.
- **Text size**: Normal, Large, Extra large or Huge for all of Focus, and separately for comments. **Minimal comments** drops names and dates: a little person, the comment, its likes. In the toolbar menu under YouTube, or Customize it yourself.
- **Clean player**: video pages show only the video, in your look. The space to its left goes **Back** to Focus and the space to its right opens **Comments** (or the space under it, if you pick the moving line); each word shows only while the pointer is there. The title, channel, 🕒, ☆, ⊘ and "Full page" sit just above the video and fade in when you rest the pointer there. Comments opens a compact list in the margin (name, age, text, likes, and + for replies), so the video stays put; a click beside it closes it. The comments can also roll up the side or run along a line under the video. Videos on the Focus pages come in four sizes; it closes again for each new video. Turn off **Allow comments** (toolbar menu, or Settings → YouTube → Watching a video) to have no comments anywhere on YouTube while Focus is on. It's YouTube's own player with everything else hidden, so every video works, including ones that block embedding. Settings → Look → YouTube Focus has eight ready-made looks, and a sample page with a dot on each part to make your own.
- **When a video ends**: a 10-second ring, then back to Focus search (playlists finish first). "Stay here" or Esc calls it off.
- **⊘ on any card**: never suggest that channel again (with Undo). Excluded channels are also hidden from regular YouTube.
- **Hide Mixes** (on by default): no auto-made Mix playlists, and videos open on their own instead of rolling into a mix.
- **One YouTube tab**: opening YouTube again switches to your YouTube tab; a link to a video opens there.
- **Look**: its own look if you like (Clean, Clean dark, Paper, or any theme).

### Pinned apps

Settings → **Pinned apps** (starts with YouTube, Messenger, WhatsApp). Circles on the right (or left) edge of every page: click to jump to that tab, or open it if it isn't open. A dot at the edge means it's open (left out in Minimal); a longer mark is the one you're on; a red badge shows unread counts the site puts in its tab title.

- **Drag** the circles to move them along the edge or to the other side.
- **⌘/Ctrl-click** or **middle-click** a circle opens an extra tab of that app.
- **Bring here**: when app tabs are spread across windows, a small button under the circles moves them all into the window you're in (no reload, still pinned).
- **⌥1–⌥4** (Alt+1–4) jump to your first four apps (change at `chrome://extensions/shortcuts`).
- The toolbar popup shows the same circles (useful on Chrome's own pages, where extensions can't draw) and can add the site you're on.
- **Unread badges** can be a number, a dot or nothing, for each app, in red, your look's colour or a quiet grey. They stay steady while a site flashes its tab title (Messenger does), and clear when you look at the tab.
- **Icons** come in three designs: the site's own logo, **Flat** (the same solid circle for every app, no gradients) or **Minimal** (thin line symbols). Each works in the app's own colours, black & white, pink, your look's colour or one you pick. The bar comes in three sizes. Well-known sites have a built-in symbol; any other site's logo is flattened to match.
- Optional: pin app tabs in Chrome's tab strip, open your apps when Chrome starts, slide the dock to the edge until you point at it, give it its own look.

### One tab per site

Settings → **Pinned apps** → **One tab per site** (starts with Messenger, WhatsApp Web and the big social sites). Typing in or following a link to a site you already have open takes you to that tab and closes the extra one (or sends it back to the page you came from). An entry can be a whole site (`reddit.com`) or a site and path (`yourname.github.io/my-app`), so each of your projects can be its own tab. Sign-in pages, pop-up windows and tabs Chrome restores at startup are left alone.

### Time reminders

Settings → **Time**. Each reminder is a time window (e.g. Bedtime, 11 PM – 6 AM, check in every 30 min). While you're inside it, every tab shows a full-screen clock when it starts and again after each dismiss. Snoozes get shorter each time; dismissing takes the small challenge you pick (hold, type a phrase, wait, or a quick sum).

While a reminder is up, the page underneath gets no key presses, so typing the phrase can't pause or mute a video. A reminder left on screen goes away by itself when its window ends (daily limit nudges: at midnight). Being away for 4 hours or more during a night window (one that covers 3 AM) counts as having gone to bed: the reminder is gone when you're back, and there are no more check-ins until the next window.

### Your time

Settings → **Time**. Counts active time on the tab in front of you (a playing video counts even with hands off), with YouTube split into Shorts, watching, browsing and background. Five weeks kept, locally. Daily limits (Shorts, all of YouTube, any site) show the full-screen clock on that site.

## What's where

| File | Does |
| --- | --- |
| `manifest.json` | Extension manifest (name, permissions, scripts, keyboard shortcuts) |
| `background.js` | Service worker: network rules, messages, lifetime stats |
| `rules/ad-domains.json` | Blocks requests to known ad networks |
| `content/ads.js` | Hides ad slots; leaves a themed spot (or nothing) behind |
| `content/popups.js` | Detects overlays, tucks them into the dock, unlocks scrolling |
| `content/reddit.js` | Reddit's log-in, sign-up and "get the app" prompts |
| `content/sites.js` | Pop-ups and sticky bars hidden by name on particular sites (The Kitchn and its sister sites) |
| `content/yt-start.js` | Starts a YouTube video Chrome held back (without sound until your first click or key) |
| `content/page-guard.js` | Cancels `window.open` calls that weren't triggered by a click, and stops Admiral's ad-blocker messages from starting |
| `content/google.js` | Moves sponsored Google results below the real ones |
| `content/amazon.js` | Amazon focus: hides ads, banners and suggestions |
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
| `shared/app-logos.js` | Pinned apps' icons: designs, colours, sizes and the built-in symbols |
| `shared/ambient.js` | The Seasons ad style |
| `shared/reminder-screen.js` | The full-screen reminder clock and its looks |
| `shared/youtube-cats.js` | YouTube categories, Focus search categories, excluded-channel matching |
| `shared/ui.js` | The ad spot and the pop-up dock |
| `shared/choices.js` | The choices both the toolbar menu and the settings page offer, so they always match |
| `popup/` | Toolbar menu: on/off, pause this site, pinned apps, and the everyday settings in five tabs (Ads, YouTube, Apps, Time, Look) |
| `options/` | Settings page: one topic at a time from a sidebar, with a live preview for looks and ads. `options.html#youtube` opens at a topic |
| `focus/` | "Your time" dashboard |
| `reminder/` | Fallback reminder tab for pages extensions can't draw on |
| `dev/` | Test pages that run the scripts without installing (`yt-focus-test.html` for YouTube Focus) |

## Known limits

- Boxes a site needs an answer to (country or currency, your age, its terms) are left on the page. If a hidden pop-up leaves its dark layer or a frozen page behind, that's cleared too.
- Pop-up detection is a best guess. If a site's own dialog gets tucked away, click **Show** in the dock, or pause the site.
- Log-in walls over a page you're reading are tucked away unless you clicked something like "Log in" or "Join"; pages that are only a log-in form are left alone. If a site doesn't send the rest of a page until you log in, hiding the box can't bring it back.
- Google and YouTube change their pages often. Sponsored results are found by their "Sponsored" label (English works best). If YouTube ads slip through, check `content/yt-prune.js`, then `content/video.js`.
- Ads stitched into a video stream (some YouTube tests, Hulu, Twitch) can't be removed, only fast-forwarded where possible.
- Chrome doesn't let extensions draw on its own pages (new tab, settings, Web Store, PDFs); the toolbar popup covers those.
