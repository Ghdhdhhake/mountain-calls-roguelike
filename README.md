# mountain-calls-roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ghdhdhhake/mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ghdhdhhake/mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser. One `@` adventurer crosses a seeded mountain pass of **nine connected regions** (trailhead pines to the 5,100 m summit cairn), one keyboard turn at a time. Each seed sets exactly one quest — *recover the Sun Relic*, *break the Hollow Curse*, or *drive out the Hollow Beast* — and a true clue stone in region 2 tells you what the summit demands. Gear found in the pass gates the danger: a rope crosses crevasses, crampons grip the icefall, a lantern sees through storm and reads shrine runes, an ice axe chips relic ice, a cloak holds warmth at altitude. Every gate has a long way round, so gear is a route choice, not a locked door. Settle the quest and the pass **changes behind you** — permanent storm, rockfalls sealing two passes, meltwater flooding the low trail, fresh wolves on your scent — and you must walk back down to the trailhead. Death ends the run and reports its outcome.

The heart of the game is the ordinary encounter: every beast **telegraphs** its next move a turn ahead — wolves lunge along a line, ibex charge a lane, leopards pounce a ring, ravens steal — with the threatened tiles painted red. Your answer is a real choice each time: sidestep, brace for a counter, throw a stone to stun and cancel the move, shove the beast onto a ledge or into a crevasse, burn a flare, or just bump-attack and take the hit. Weather, altitude cold, ice slides, wind gusts and campfires tax every decision.

## Run it

```sh
node serve.ts
# open http://localhost:8080  (add ?seed=NAME for a chosen mountain)
```

Or open `game/index.html` through any static file server. No network, no build step, no external assets — original ASCII art and code, credited in-game.

## How to play

- **Move:** arrow keys / WASD / hjkl + yubn diagonals; bump a beast to attack; click a tile to step toward it.
- **Tactics:** `.` wait · `b` brace (blunt the next blow + counter) · `t` then a direction to throw a stone (2 dmg + stun) · **Shift+direction** to shove an adjacent beast · `f` burn a flare.
- **Pack:** `q` ember draught (+8 HP) · `e` ration (warmth + 3 HP) · walk over gear and supplies to pick them up.
- **Meta:** `?` help · `R` restart this seed · `N` new seed · Enter/Space interact (clue stone, summit cairn/shrine).
- Follow the trail (`,`) through regions 1–9; read the clue stone (`?`) in region 2; gear up before each gate; settle the quest at the summit; return to `>` alive.

## Layout

- `game/src/world.js` — seeded generation: nine regions, quest, clue, gear, beasts.
- `game/src/rules.js` — the turn engine: telegraphed intents, combat, weather, the changed pass.
- `game/src/render.js` — coloured ASCII rendering, quest/gear panel, pass map, log, outcome.
- `game/src/main.js` — boot and keyboard/mouse input. `game/src/shots.js` — staged screenshot moments driven through the real game state. `game/src/rng.js` — seeded RNG.
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
