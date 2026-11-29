[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xxstealz/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/xxstealz/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Crumbleworks — Wreck Yard Sandbox

A 2D canvas physics sandbox with a small custom verlet engine written from scratch
(particles + distance constraints: ropes, planks, blocks, wheels, balls, bombs).
Build towers, bridges and machines from the toolbar, then knock them down.

**Modes:** three demolition jobs — drag back from the slingshot to launch wrecking
balls, bring enough of the structure to the ground to earn stars — plus a free
sandbox with unlimited parts, bombs, a gravity toggle and a grab tool.

**Engine:** verlet points with breakable distance constraints (wood, stone, metal,
rope), circle collisions via a uniform grid, stacking and collapse, constraint
snapping under strain, dust and debris particles, screen shake, and WebAudio
synthesized sounds (thuds, snaps, booms, a win fanfare). No libraries, no
network, no build step — plain static files under `game/`.

**Files:** `game/main.js` (loop + state), `game/physics.js` (verlet engine),
`game/parts.js` (part factories), `game/tools.js` (toolbar + slingshot),
`game/levels.js` (jobs + scoring), `game/audio.js` (synth sounds),
`game/input.js` (keyboard + mouse), `game/hud.js` (HUD + screens).

Play it: serve `game/` with any static server and open `index.html`, or run
`node serve.ts` in the kit. Keys 1–8 select tools, R restart, G gravity,
M mute, P pause.
