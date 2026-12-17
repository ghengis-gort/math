# Gort Arcade

A home page for my browser games. Pick a game on the shelf and press Play. Everything is free and needs no account.

**Site:** https://ghengis-gort.github.io/math/

| Game | Plays at |
| --- | --- |
| Bridge Builder | https://ghengis-gort.github.io/math/bridge-builder/ (a copy of `index.html` from the bridge-builder repo) |
| Boost Arena | https://ghengis-gort.github.io/boost-arena/ (its own repo) |
| Corner Speed | https://ghengis-gort.github.io/math/corner-speed/ (lives in this repo) |
| Storm Chaser | https://ghengis-gort.github.io/storm-chaser/ (its own repo) |
| Putt Party | https://ghengis-gort.github.io/math/putt-party/ (lives in this repo) |
| Nova Strike | https://ghengis-gort.github.io/math/nova-strike/ (lives in this repo) |
| Fort Gort | https://ghengis-gort.github.io/math/fort-gort/ (lives in this repo) |
| Ricochet Tanks | https://ghengis-gort.github.io/math/ricochet-tanks/ (lives in this repo; online rooms use `rooms.js`, a copy of Storm Chaser's with its own room prefix) |
| Westward Wagons | https://ghengis-gort.github.io/math/westward-wagons/ (lives in this repo; the Simple 2D version is at westward-wagons/simple/) |
| Mud Miles | https://ghengis-gort.github.io/math/mud-miles/ (lives in this repo) |
| Dungeon Dive | https://ghengis-gort.github.io/math/dungeon-dive/ (lives in this repo) |
| Tire Smoke | https://ghengis-gort.github.io/math/tire-smoke/ (lives in this repo) |

## How the page works

- **The shelf.** One tile per game. Click a tile (or use the left and right arrow keys) to show that game: its screenshot fills the top of the page and the whole page takes on the game's color. Click the picked tile again, or press Play, to start the game.
- **Your progress.** Every game saves on the same site (`ghengis-gort.github.io`), so the arcade can read it and show it under the Play button: stars in Bridge Builder, your rank in Boost Arena, missions in Corner Speed, your rank and today's challenges in Storm Chaser, your best round in Putt Party, your high score in Nova Strike, stars in Fort Gort, wins in Ricochet Tanks, best laps in Tire Smoke, the deepest floor in Dungeon Dive and your season in Mud Miles. Nothing is sent anywhere.
- **Daily challenges.** Every game has one, the same for everyone on the same day (Bridge Builder's daily bridge, Boost Arena's daily drill, Fort Gort's daily siege and so on). The Daily challenges section lists them, ticks off the ones you've done today with your result, and counts your streak of days. Most of them have a Share button that copies a line about your result to paste to friends.
- **Achievements.** Every game has its own list. They show up in a banner as you earn them, under each game's Play button ("5 of 13 achievements") and in the Achievements section, game by game.
- **The browser tab.** On the real site every page's tab says Calculator and has a calculator icon. The Browser tab switch at the bottom of the arcade shows the real names again.
- **Last played.** The arcade opens on the game you played last. A link like `…/math/#storm-chaser` opens on that game instead.
- **Update dots.** A pink dot on a tile means the game changed since you last looked at it.
- **Install.** In Chrome and Edge an "Install app" button shows up in the top bar. The app opens in its own window, and right-clicking its icon lists the games.

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | The arcade page |
| `manifest.webmanifest` | Lets browsers install the arcade as an app |
| `shots/` | Screenshots: `<game>-960.webp` and `<game>-1600.webp` for the page, `<game>.jpg` for link previews, `og.jpg` for the arcade's own link preview |
| `logos/` | Each game's logo, used on the shelf |
| `icons/` | The arcade's tab icon, app icons and the small game icons the installed app uses |
| `fonts/` | Saira, the arcade's typeface (free to use under the SIL Open Font License in `fonts/OFL.txt`) |
| `bridge-builder/` | Bridge Builder, copied from the bridge-builder repo. Copy it again after changing the game there. |
| `corner-speed/` | Corner Speed itself, since it doesn't have a repo of its own |
| `putt-party/`, `nova-strike/`, `fort-gort/`, `ricochet-tanks/`, `tire-smoke/`, `dungeon-dive/`, `mud-miles/` | The newer games. Each is one `index.html` plus its icon and link preview (and `rooms.js` for the ones with online play). |
| `kit/kit.js` | Shared bits for the games: sound effects, saving, keys, the game loop, the link back to the arcade, achievements (`Kit.ach`) and daily challenges (`Kit.daily`). The older games load it from `/math/kit/kit.js` and keep working without it. |
| `.nojekyll` | Tells GitHub Pages to serve the files exactly as they are |

The site is served from the `gh-pages` branch, so changes go live about a minute after they're pushed there.

## After updating a game

1. In `index.html`, change that game's `data-updated="…"` date (and `data-daily="…"`, the line its daily challenge card shows) and the "Updated …" tag in its section. The update dot shows up for anyone who saw the old date.
2. Add a line at the top of **What's new** (the `<ol class="log">` list).
3. If you added Bridge Builder levels or Corner Speed missions, add their ids to `BB_LEVELS` or `CS_MISSIONS` in the script at the bottom of `index.html` so the progress counts them.

## Adding a game

1. Put the game online somewhere: its own repo with GitHub Pages, or a folder in this repo.
2. Add its logo to `logos/` (square, SVG or PNG) and two screenshots to `shots/` (960×540 and 1600×900).
3. In `index.html`, copy a tile in `<nav class="shelf">`, a screenshot in `<div class="stage">` and a game's `<article class="pane">`, then change the id, link, color (`data-accent`), text and tags. The id has to match in all three.
4. To show progress for it, add a function for its id to `PROGRESS` in the script.
