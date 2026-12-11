# Gort Arcade

A home page for my browser games. Click a game to play it. Everything is free and needs no account.

**Site:** https://ghengis-gort.github.io/math/

| Game | Plays at |
| --- | --- |
| Bridge Builder | https://ghengis-gort.github.io/math/bridge-builder/ (a copy of `index.html` from the bridge-builder repo) |
| Boost Arena | https://ghengis-gort.github.io/boost-arena/ (its own repo) |
| Corner Speed | https://ghengis-gort.github.io/math/corner-speed/ (lives in this repo) |
| Storm Chaser | https://ghengis-gort.github.io/storm-chaser/ (its own repo) |

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | The arcade page with a card for every game |
| `logos/` | Each game's logo, shown on its card |
| `bridge-builder/` | Bridge Builder, copied from the bridge-builder repo. Copy it again after changing the game there. |
| `corner-speed/` | Corner Speed itself, since it doesn't have a repo of its own |
| `.nojekyll` | Tells GitHub Pages to serve the files exactly as they are |

The site is served from the `gh-pages` branch, so changes go live about a minute after they're pushed there.

## Adding a game

1. Put the game online somewhere: its own repo with GitHub Pages, or a folder in this repo.
2. Add its logo to `logos/`. A square SVG or PNG works best.
3. Copy one of the `<a class="game">` cards in `index.html`, then change the link, logo, name, description, tags and colors.
