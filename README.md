# When the Mountain Calls — The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/pumagin/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/pumagin/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike, built for [make.fun](https://make.fun/competitions/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890). One `@` adventurer climbs a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets exactly one quest — recover a relic, break a curse, or drive out a beast. A true clue points the way, the gear you find gets you past the danger, and the pass changes behind you on the way home. Death ends the run.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server — the game makes no network request).

- **Move:** arrow keys, WASD, or vi keys (hjkl + yubn for diagonals). Bump into a creature to attack it.
- **`.`** wait a turn · **`g`** pick up gear / take the quest at the shrine · **`e`** eat rations (+4 HP) · **`t`** throw a stone (1 damage, lures wolves and goats toward the noise) · **`f`** wave the torch (wolves and the Pale Beast flee, 3 uses) · **`r`** rest (+1 HP, 5-turn cooldown) · **`x`** examine · **`q`** give up.
- **Goal:** settle the seed's one quest at the summit shrine, then walk home to Base Camp. Win by standing on Base Camp with the quest settled; die and the run reports its outcome.
- **The mountain answers:** the moment the quest is settled, rockfall seals the old pass, a goat-track shortcut opens, and a snowstorm closes in — the way back is never the way up.
- **Gear opens the way:** rope crosses the chasm (`=`), crampons hold the ice (`~`, or you slide onward), the lantern lights the dark and reveals hidden stone piles, the climbing pick hits harder and breaks rockfall, rations heal, the torch scares beasts, and the mountain charm wakes the shrine.
- **The choice in every ordinary encounter:** a wolf in a narrow pass can be fought head-on, lured away with a thrown stone, scared off with the torch, or slipped past in the dark — and a troll will not step into lantern light.

## Screenshots

Four real renders of the game's own code (seed 8), staged through the same rules by an autopilot (`?shot=start|play|return|end&seed=8`):

1. `1-start.png` — the title: seed, quest, and clue.
2. `2-play.png` — an ordinary encounter: a mountain goat blocks the narrow pass, rations in hand, clue found.
3. `3-return.png` — the changed pass: quest settled, snowstorm, old way sealed.
4. `4-end.png` — the run's end: the summit answers, with turns, kills, gear, and regions.

## Structure

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output and writes `dossier.json` with make.fun's game library.
- `vendor/makefun-game.ts` — make.fun's game library, unchanged.
- `game/index.html` — the page; `game/src/main.js` boots it.
- `game/src/world.js` — seeded generation: nine regions, corridors, chasm, quest, clue, gear, and the changed pass.
- `game/src/entities.js` — creatures, gear, combat, and the lantern/torch rules.
- `game/src/game.js` — turn rules: move, attack, pick up, eat, throw, rest, win, death.
- `game/src/render.js` — ASCII canvas rendering and the seed/region/quest/clue/gear panel.
- `game/src/input.js` — keyboard mapping.
- `game/src/rng.js` — the seeded random generator.
- `game/src/shots.js` — the screenshot autopilot: real rules, breadth-first pathing, one frame per shot.

Art is original ASCII — no external assets, nothing to credit.

---

Built with make.fun — referral code `z9221bm1`.
