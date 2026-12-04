# starward-survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/phanhientri/starward-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/phanhientri/starward-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starward Survey** is an original celestial cartography and space exploration game built for desktop browsers with zero external runtime dependencies. Pilot the twin-boom survey vessel *S.V. Astrolabe* across the uncharted **Helios-Vesper** system, manage Newtonian thrust and drift fuel budgets, sweep planets with orbital sonar scans, deploy the *Compass-4* surface rover across six hazard-sculpted worlds, and assemble the complete 18-entry Ship's Survey Log before your fuel tanks run dry.

## Gameplay & Controls

- **Orbital Flight:** `W` / `Up` main thruster · `A` / `D` or `Left` / `Right` rotate · `S` / `Down` retro-brake · Click any planet to lock navigation telemetry.
- **Orbital Scan:** `Space` fires an expanding verdigris sonar sweep that pings and reveals surface landing sites around nearby worlds.
- **Planetary Landing & Rover:** `E` / `Enter` descends to a scanned world's surface. Drive the *Compass-4* rover with `WASD`, Arrow keys, or mouse click-steering across magma vents, spore mists, canyon dust, aurora ice cracks, and ion storms to extract glowing anomalies into the Ship's Survey Log.
- **Astrolabe Star Map:** `M` or `Tab` toggles the full orbital route planner showing visited paths, AU distances, and color-coded fuel projections from your ship's live position.
- **Audio & Debrief:** `V` toggles Web Audio synthesis; `R` restarts after expedition debrief.

## Run it

```sh
node serve.ts
```

Open `http://127.0.0.1:8080/` in desktop Chrome or Brave.

To build the competition output dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
