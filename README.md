# Nusantara Sky Courier — Archipelago Air Mail

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Unceuh/makefun-flight-game-2/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Unceuh/makefun-flight-game-2/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A complete flight game in plain canvas JavaScript — no engine, no assets,
no network. You fly a high-wing mail plane over a volcanic island chain:
thread the glowing rings, drop the mail crate by parachute onto the marked
clearing, then bring her home and land on the strip.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` statically).
Add `?demo=1` to watch the autopilot fly a sortie.

- **Arrows / WASD** or mouse-drag — pitch and roll
- **Shift / Ctrl** — throttle up / down
- **SPACE** — drop the mail crate
- **G** — landing gear, **F** — flaps, **C** — chase/cockpit camera
- **P** — pause, **M** — mute, **R** — restart sortie

## The sorties

1. **Morning Mail Run** — 5 rings over the bay, a crate drop, a landing.
2. **Golden Hour Delivery** — 7 rings in a crosswind, fading light.
3. **Dusk Run Home** — 9 rings in gusting wind, then find the lit runway.

Speed is life: pitch trades speed for height, hard turns scrub speed and
raise the stall, fuel burns faster at full throttle, and arrivals are
judged — greased, firm, heavy, or a bent aeroplane. Score rewards centred
rings, an accurate crate, time under par, fuel remaining and an undamaged
aircraft, with a grade from D to S.

## How it is built

`game/src/` is split by job: `world.js` (island heightfield, runway,
scenery, ring routes), `flight.js` (energy/stall/turn/fuel/damage model and
the landing verdict), `missions.js` (sorties and scoring), `render.js`
(projected terrain, sea, clouds, rings, runway), `aircraftArt.js` (chase
aeroplane and lit cockpit gauges), `hud.js` (compass/speed/altitude tapes,
pitch ladder, minimap, mission card), `input.js`, `audio.js` (synthesised
engine, wind and chimes), `particles.js`, `random.js` (seeded world), and
`main.js` (game loop, autopilot, screenshot presets).

MIT licensed. Original idea, art, names and sounds.
