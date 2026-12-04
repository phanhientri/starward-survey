# starward-survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/phanhientri/starward-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/phanhientri/starward-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starward Survey** is an original celestial cartography and space exploration game built for desktop browsers with zero external runtime dependencies. Pilot the twin-boom survey vessel *S.V. Astrolabe* across the uncharted **Helios-Vesper** system, manage Newtonian thrust and drift fuel budgets, sweep planets with orbital sonar scans, deploy the *Compass-4* surface rover across six hazard-sculpted worlds, and assemble the complete 18-entry Ship's Survey Log before your fuel tanks run dry.

## Gameplay & Controls

- **Orbital Flight:** `W` / `Up` main thruster · `A` / `D` or `Left` / `Right` rotate · `S` / `Down` retro-brake · `F` Nose-Align Assist toward locked world · Click any planet, press `1–6`, or click a Ship's Survey Log card to lock course. Skim a planet's rim at speed for a **Gravity Slingshot** boost, enter orbit for automatic **Capture Stabilization**, scoop plasma inside the **Solar Corona**, harvest **Comet Halcyon**, or recover **3 Belt Salvage Buoys** and resupply (`+35 Fuel / +35 Hull`) at **Orrery Dock**.
- **Orbital Scan & Surface Rover:** `Space` fires an orbital sonar sweep (or triggers a ground-penetrating ping on surface). `E` / `Enter` lands on a scanned world and lifts off back to orbit (or click **Lander Pad** when parked beside it). Drive the *Compass-4* rover with `WASD`, Arrow keys, or click-to-steer across magma vents, spore mists, dust squalls, aurora crevasses, ion storms, and relic shear eddies.
- **Astrolabe Star Map & Controls:** `M` / `Tab` toggles the Astrolabe route chart (press `Esc` or click the locked world again to close). `P` pauses, `V` toggles Web Audio synthesis, and `R` restarts after expedition debrief.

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
