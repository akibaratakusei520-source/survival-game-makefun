# Emberwild — a tiny survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/akibaratakusei520-source/survival-game-makefun/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/akibaratakusei520-source/survival-game-makefun/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original entry for the make.fun **best-survival-game-20261130-2200** competition
("Make the best survival game", $100). Competition page:
https://make.fun/bounty/best-survival-game-20261130-2200

Gather by day. Build before dark. Survive the night.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step, no libraries — plain Canvas 2D and ES modules.

- **WASD / arrow keys** — move. **Mouse** — click to walk, gather and build.
- **E** — gather wood from trees, stone from rocks, berries from bushes.
- **Space** — swing your axe at gloomlings.
- **C** — crafting: Stone Axe, Campfire, Wood Wall, Berry Meal.
- **B or 2 / 3** — place campfires and walls with the mouse.
- **1–5** — hotbar. Click berries or a meal to eat.
- Hunger drains over time; eat berries or cook a meal. At night, gloomlings crawl
  out of the treeline — they fear campfire light and cannot pass wood walls.
- Survive **3 nights** to win.

## Layout

- `game/index.html` — the page, nothing but a canvas.
- `game/js/config.js` — every tuning number in one place.
- `game/js/random.js` — seeded random helpers.
- `game/js/input.js` — keyboard and mouse input.
- `game/js/world.js` — terrain, ponds, resource nodes, structures.
- `game/js/player.js` — movement, gathering, hunger, health, fighting.
- `game/js/enemies.js` — gloomlings: night spawns, chasing, fire fear.
- `game/js/crafting.js` — recipes and the hotbar.
- `game/js/render.js` — all procedural Canvas 2D art and the HUD.
- `game/js/shots.js` — the `?shot=` scenes used for the screenshots.
- `game/js/main.js` — the loop: screens, clock, input routing, simulation.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes
  `dossier.json` (the kit's `vendor/makefun-game.ts`, unmodified).
- `screenshots/` — four real renders of the game, taken in headless Chrome.

## Screenshots

`shots.json` lists the four shots and the `?shot=` scene behind each one:
`1-cover-day` (morning panorama), `2-gather` (chopping a tree),
`3-build` (campfire and walls going up), `4-night` (gloomlings at the firelight).

## License

MIT — see `LICENSE`.
